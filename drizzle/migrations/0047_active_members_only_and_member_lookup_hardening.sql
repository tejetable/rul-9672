CREATE OR REPLACE FUNCTION public.cuenta_club_activa() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT (auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true' AND EXISTS(
  SELECT 1 FROM public.usuario_roles r
  LEFT JOIN public.socios s ON s.id=r.socio_id
  LEFT JOIN public.patrocinadores p ON p.id=r.patrocinador_id
  WHERE r.user_id=auth.uid() AND r.activo AND (
   (r.rol='socia' AND s.estado='activa') OR
   (r.rol='negocio' AND p.activo) OR
   r.rol IN ('directiva','super_admin')))
$$;
REVOKE ALL ON FUNCTION public.cuenta_club_activa() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cuenta_club_activa() TO authenticated;

ALTER POLICY jugadores_leer ON public.jugadores USING (club_id=public.club_principal() AND public.cuenta_club_activa());
ALTER POLICY liga_sanciones_read ON public.liga_sanciones USING (club_id=public.club_principal() AND public.cuenta_club_activa());
ALTER POLICY estadisticas_leer ON public.estadisticas_partido USING (club_id=public.club_principal() AND public.cuenta_club_activa());

CREATE OR REPLACE FUNCTION public.identificar_socio(p_numero bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$ DECLARE s public.socios; n uuid:=coalesce(public.negocio_prueba_actual(),public.mi_patrocinador()); prueba boolean:=public.negocio_prueba_actual() IS NOT NULL; admin boolean:=public.has_club_role('directiva'); nom text; BEGIN IF n IS NULL AND NOT admin THEN RAISE EXCEPTION 'No autorizado'; END IF; IF n IS NOT NULL AND NOT prueba AND NOT EXISTS(SELECT 1 FROM public.patrocinadores WHERE id=n AND activo) THEN RAISE EXCEPTION 'No autorizado'; END IF; SELECT * INTO s FROM public.socios WHERE numero_socio=p_numero AND estado='activa' AND (NOT es_prueba OR (public.is_super_admin() AND EXISTS(SELECT 1 FROM public.patrocinadores WHERE id=n AND es_prueba))); IF NOT FOUND THEN RETURN NULL; END IF;
 nom:=CASE WHEN admin THEN s.nombre ELSE split_part(trim(s.nombre),' ',1)||CASE WHEN position(' ' IN trim(s.nombre))>0 THEN ' '||left(split_part(trim(s.nombre),' ',2),1)||'.' ELSE '' END END;
 RETURN jsonb_build_object('id',s.id,'nombre',nom,'numeroSocio',s.numero_socio,'repite',EXISTS(SELECT 1 FROM public.visitas WHERE socio_id=s.id AND patrocinador_id=n AND es_prueba=prueba AND NOT anulada),'yaHoy',EXISTS(SELECT 1 FROM public.visitas WHERE socio_id=s.id AND patrocinador_id=n AND es_prueba=prueba AND fecha=(now() AT TIME ZONE 'Europe/Madrid')::date AND NOT anulada)); END $function$;

CREATE OR REPLACE FUNCTION public.editar_socio_datos(p_id uuid, p_nombre text, p_email text, p_telefono text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$ DECLARE e text:=lower(trim(p_email)); old_e text; BEGIN IF NOT public.has_club_role('directiva') THEN RAISE EXCEPTION 'No autorizado'; END IF; IF e IS NULL OR e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Email obligatorio'; END IF; IF e=lower(coalesce(auth.jwt()->>'email','')) OR EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND lower(email)=e) THEN RAISE EXCEPTION 'No puedes asignar tu propio email a una ficha de soci@'; END IF; IF EXISTS(SELECT 1 FROM public.socios WHERE lower(email)=e AND id<>p_id) THEN RAISE EXCEPTION 'Este email ya tiene socio'; END IF; SELECT email INTO old_e FROM public.socios WHERE id=p_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Socio no disponible'; END IF; UPDATE public.socios SET nombre=trim(p_nombre),email=e,telefono=p_telefono WHERE id=p_id; UPDATE public.usuario_roles SET email=e,nombre=trim(p_nombre),user_id=CASE WHEN lower(coalesce(old_e,''))=e THEN user_id ELSE (SELECT id FROM auth.users WHERE lower(email)=e AND email_confirmed_at IS NOT NULL LIMIT 1) END WHERE socio_id=p_id AND rol='socia'; END $function$;