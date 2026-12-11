CREATE OR REPLACE FUNCTION public.directiva_verificada() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.has_club_role('directiva') AND (public.sesion_google() OR NOT EXISTS (SELECT 1 FROM public.password_cambios WHERE user_id = auth.uid()))
$$;
REVOKE ALL ON FUNCTION public.directiva_verificada() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.directiva_verificada() TO authenticated;

DROP POLICY IF EXISTS socios_lectura ON public.socios;
CREATE POLICY socios_lectura ON public.socios FOR SELECT TO authenticated USING (id = public.mi_socio() OR public.directiva_verificada());
DROP POLICY IF EXISTS socios_directiva_lectura ON public.socios;
CREATE POLICY socios_directiva_lectura ON public.socios FOR SELECT TO authenticated USING (public.directiva_verificada());
DROP POLICY IF EXISTS socios_directiva_editar ON public.socios;
CREATE POLICY socios_directiva_editar ON public.socios FOR UPDATE TO authenticated USING (public.directiva_verificada()) WITH CHECK (public.directiva_verificada());

CREATE OR REPLACE FUNCTION public.validar_reactivacion_socio() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.estado = 'activa' AND OLD.estado IS DISTINCT FROM 'activa' AND auth.uid() IS NOT NULL THEN
    IF NEW.id = public.mi_socio() OR lower(coalesce(NEW.email,'')) = lower(coalesce(auth.jwt()->>'email','')) THEN
      RAISE EXCEPTION 'No puedes reactivar tu propia ficha; pide a otra persona de la directiva';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.pagos WHERE socio_id = NEW.id AND temporada = NEW.temporada AND estado = 'pagado') THEN
      RAISE EXCEPTION 'Registra el pago de la temporada antes de reactivar';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validar_reactivacion_socio ON public.socios;
CREATE TRIGGER validar_reactivacion_socio BEFORE UPDATE OF estado ON public.socios FOR EACH ROW EXECUTE FUNCTION public.validar_reactivacion_socio();