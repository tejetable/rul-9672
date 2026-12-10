CREATE OR REPLACE FUNCTION public.alta_socio_con_pago(p_datos jsonb, p_pago jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
IF NOT public.has_club_role('directiva') OR p_pago->>'metodo'='stripe' THEN RAISE EXCEPTION 'No autorizado'; END IF;
IF EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND debe_cambiar_password) THEN RAISE EXCEPTION 'Cambia tu contraseña antes de continuar'; END IF;
IF lower(trim(coalesce(p_datos->>'email',''))) = lower(coalesce(auth.jwt()->>'email','')) THEN RAISE EXCEPTION 'No puedes darte de alta a ti mism@; pide a otra persona de la directiva'; END IF;
RETURN public.crear_socio_desde_pago(p_datos,p_pago); END $function$;

CREATE OR REPLACE FUNCTION public.registrar_pago_socio(p_socio uuid, p_pago jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE n uuid; d date; a numeric; t text; m text:=p_pago->>'metodo'; BEGIN
IF NOT public.has_club_role('directiva') THEN RAISE EXCEPTION 'No autorizado'; END IF;
IF EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND debe_cambiar_password) THEN RAISE EXCEPTION 'Cambia tu contraseña antes de continuar'; END IF;
IF EXISTS (SELECT 1 FROM public.socios s WHERE s.id=p_socio AND (s.id IN (SELECT socio_id FROM public.usuario_roles WHERE user_id=auth.uid() AND socio_id IS NOT NULL) OR s.id IN (SELECT socio_id FROM public.profiles WHERE id=auth.uid() AND socio_id IS NOT NULL) OR lower(coalesce(s.email,''))=lower(coalesce(auth.jwt()->>'email','')))) THEN RAISE EXCEPTION 'No puedes registrar tu propio pago; pide a otra persona de la directiva'; END IF;
d:=(p_pago->>'fecha')::date; a:=(p_pago->>'importe')::numeric;
IF m IS NULL OR m NOT IN ('efectivo','transferencia','bizum') OR a IS NULL OR a<=0 OR a='NaN'::numeric OR d IS NULL OR d>(now() AT TIME ZONE 'Europe/Madrid')::date THEN RAISE EXCEPTION 'Pago no válido'; END IF;
SELECT temporada_actual INTO t FROM public.ajustes_club WHERE id=true;
INSERT INTO public.pagos(socio_id,temporada,metodo,importe,fecha_pago,referencia,registrado_por) VALUES(p_socio,t,m,a,d,nullif(trim(p_pago->>'referencia'),''),auth.uid()) RETURNING id INTO n; RETURN n; END $function$;

ALTER POLICY estadisticas_leer ON public.estadisticas_partido
USING (
 club_id = public.club_principal()
 AND (auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true'
 AND EXISTS (SELECT 1 FROM public.usuario_roles r WHERE r.user_id = (SELECT auth.uid()) AND r.activo)
);

DO $$ DECLARE t record; BEGIN
FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity LOOP
  EXECUTE format('DROP POLICY IF EXISTS sin_invitados ON public.%I', t.relname);
  EXECUTE format('CREATE POLICY sin_invitados ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((auth.jwt()->>''is_anonymous'')::boolean IS NOT TRUE) WITH CHECK ((auth.jwt()->>''is_anonymous'')::boolean IS NOT TRUE)', t.relname);
END LOOP; END $$;