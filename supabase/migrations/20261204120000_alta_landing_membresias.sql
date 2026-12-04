-- Estructura y reglas de las altas públicas. No modifica registros productivos.
-- La presencia en landing_membresias identifica EXCLUSIVAMENTE un alta landing.
-- No hay incorporación automática ni conversión de comercios administrativos.
CREATE TABLE public.landing_membresias (
 comercio_id uuid PRIMARY KEY REFERENCES public.comercio(id) ON DELETE RESTRICT,
 responsable_id uuid NOT NULL REFERENCES auth.users(id),
 mensual numeric(14,2) NOT NULL CHECK(mensual>0),
 plan text NOT NULL DEFAULT 'gestion',
 modulos jsonb NOT NULL DEFAULT '{}',
 activada_el date,
 prorroga_hasta date,
 motivo_prorroga text,
 condiciones_version text NOT NULL DEFAULT '2026-12-04',
 aceptadas_el timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX landing_membresias_responsable ON public.landing_membresias(responsable_id);
CREATE TABLE public.landing_periodos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 comercio_id uuid NOT NULL REFERENCES public.landing_membresias(comercio_id) ON DELETE RESTRICT,
 periodo date NOT NULL CHECK(extract(day FROM periodo)=1),
 desde date NOT NULL,
 hasta date NOT NULL,
 vencimiento date NOT NULL,
 tipo text NOT NULL CHECK(tipo IN ('alta','mensual')),
 mensual numeric(14,2) NOT NULL CHECK(mensual>0),
 importe numeric(14,2) NOT NULL CHECK(importe>0),
 estado text NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente','procesando','aprobado','rechazado','cancelado','reembolsado','contracargo')),
 payment_id text UNIQUE,
 receptor_id text,
 preference_id text,
 checkout_url text,
 cotizado_el date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date,
 conciliado_el timestamptz,
 medio_regularizacion text,
 aprobado_el timestamptz,
 comprobante_url text,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(comercio_id,periodo),
 UNIQUE(id,comercio_id),
 CHECK(desde<=hasta), CHECK(desde>=periodo AND hasta<(periodo+interval '1 month'))
);
CREATE INDEX landing_periodos_pendientes ON public.landing_periodos(comercio_id,periodo) WHERE estado<>'aprobado';
-- Cada checkout conserva términos inmutables, incluso si se acredita días después.
CREATE TABLE public.landing_cotizaciones (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 comercio_id uuid NOT NULL,
 periodo_id uuid NOT NULL,
 periodo date NOT NULL,desde date NOT NULL,hasta date NOT NULL,
 importe numeric(14,2) NOT NULL CHECK(importe>0),
 cotizado_el date NOT NULL,
 receptor_id text NOT NULL,
 preference_id text,checkout_url text,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(periodo_id,comercio_id) REFERENCES public.landing_periodos(id,comercio_id),
 UNIQUE(periodo_id,cotizado_el)
);
CREATE INDEX landing_cotizaciones_tenant ON public.landing_cotizaciones(comercio_id,periodo_id);
CREATE TABLE public.landing_membresia_eventos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 comercio_id uuid NOT NULL REFERENCES public.landing_membresias(comercio_id),
 periodo_id uuid,
 tipo text NOT NULL,
 datos jsonb NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(periodo_id,comercio_id) REFERENCES public.landing_periodos(id,comercio_id)
);
CREATE INDEX landing_membresia_eventos_tenant ON public.landing_membresia_eventos(comercio_id,created_at);
CREATE TABLE public.landing_recordatorios (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 comercio_id uuid NOT NULL REFERENCES public.landing_membresias(comercio_id),
 periodo_id uuid NOT NULL,
 fecha date NOT NULL,
 tipo text NOT NULL,
 email text NOT NULL,
 estado text NOT NULL DEFAULT 'pendiente' CHECK(estado IN ('pendiente','enviando','enviado','cancelado','error')),
 intentos integer NOT NULL DEFAULT 0,
 ultimo_intento timestamptz,
 enviado_el timestamptz,
 UNIQUE(periodo_id,fecha,tipo),
 FOREIGN KEY(periodo_id,comercio_id) REFERENCES public.landing_periodos(id,comercio_id)
);
CREATE INDEX landing_recordatorios_cola ON public.landing_recordatorios(estado,fecha);
-- Sin comercio aún: consumo de consultas antes del alta, sólo backend.
CREATE TABLE public.landing_padron_consultas (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 comercio_id uuid REFERENCES public.comercio(id),
 user_id uuid NOT NULL REFERENCES auth.users(id),
 cuit text NOT NULL,
 datos jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX landing_padron_limite ON public.landing_padron_consultas(user_id,created_at);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['landing_membresias','landing_periodos','landing_cotizaciones','landing_membresia_eventos','landing_recordatorios','landing_padron_consultas'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon,authenticated',t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 END LOOP;
END $$;
GRANT USAGE,SELECT ON SEQUENCE public.landing_padron_consultas_id_seq TO service_role;

CREATE FUNCTION public.landing_hoy() RETURNS date LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
$$;
CREATE FUNCTION public.landing_importe_alta(p_mensual numeric,p_fecha date) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE ultimo date := (date_trunc('month',p_fecha)+interval '1 month - 1 day')::date;
BEGIN
 IF p_mensual IS NULL OR p_mensual<=0 OR p_fecha IS NULL OR NOT isfinite(p_fecha) THEN RAISE EXCEPTION 'Cotizacion invalida'; END IF;
 RETURN round(p_mensual*(ultimo-p_fecha+1)/extract(day FROM ultimo),2);
END $$;

CREATE FUNCTION public.landing_estado(p_comercio uuid,p_fecha date DEFAULT public.landing_hoy()) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE m public.landing_membresias; c public.comercio; deuda boolean;
BEGIN
 SELECT * INTO m FROM public.landing_membresias WHERE comercio_id=p_comercio;
 IF NOT FOUND THEN RETURN 'administrativa'; END IF;
 SELECT * INTO c FROM public.comercio WHERE id=p_comercio;
 IF c.activo IS DISTINCT FROM true THEN RETURN 'restriccion_administrativa'; END IF;
 IF m.activada_el IS NULL THEN RETURN 'pendiente_activacion'; END IF;
 -- Comprueba también períodos faltantes: el acceso no depende de que corra cron.
 SELECT EXISTS(
  SELECT 1 FROM generate_series((date_trunc('month',m.activada_el)+interval '1 month')::date,date_trunc('month',p_fecha),interval '1 month') s
  WHERE NOT EXISTS(SELECT 1 FROM public.landing_periodos p WHERE p.comercio_id=p_comercio AND p.periodo=s::date AND p.estado='aprobado')
 ) OR EXISTS(SELECT 1 FROM public.landing_periodos WHERE comercio_id=p_comercio AND periodo<=date_trunc('month',p_fecha) AND estado<>'aprobado') INTO deuda;
 IF NOT deuda THEN RETURN 'al_dia'; END IF;
 IF m.prorroga_hasta>=p_fecha THEN RETURN 'en_gracia'; END IF;
 IF EXISTS(SELECT 1 FROM public.landing_periodos WHERE comercio_id=p_comercio AND periodo<date_trunc('month',p_fecha) AND estado<>'aprobado')
 OR EXISTS(SELECT 1 FROM generate_series((date_trunc('month',m.activada_el)+interval '1 month')::date,(date_trunc('month',p_fecha)-interval '1 month')::date,interval '1 month') s
   WHERE NOT EXISTS(SELECT 1 FROM public.landing_periodos WHERE comercio_id=p_comercio AND periodo=s::date AND estado='aprobado')) THEN RETURN 'suspendida'; END IF;
 IF extract(day FROM p_fecha)<=10 THEN RETURN 'pendiente'; END IF;
 IF extract(day FROM p_fecha)<=13 THEN RETURN 'en_gracia'; END IF;
 RETURN 'suspendida';
END $$;

-- Conserva literalmente la regla administrativa cuando no existe alta landing.
CREATE OR REPLACE FUNCTION public.comercio_acceso_vigente(target_comercio_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS(SELECT 1 FROM public.comercio c WHERE c.id=target_comercio_id AND c.activo=true AND
 CASE WHEN EXISTS(SELECT 1 FROM public.landing_membresias m WHERE m.comercio_id=c.id)
 THEN public.landing_estado(c.id) IN ('al_dia','pendiente','en_gracia')
 ELSE c.membresia_vigente_hasta IS NULL OR c.membresia_vigente_hasta>=current_date END)
$$;

CREATE FUNCTION public.landing_consumir_padron(p_user uuid,p_cuit text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE n bigint;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Solo backend'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Verifica tu correo'; END IF;
 IF p_cuit !~ '^\d{11}$' THEN RAISE EXCEPTION 'CUIT invalido'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text,804));
 IF (SELECT count(*) FROM public.landing_padron_consultas WHERE user_id=p_user AND created_at>now()-interval '24 hours')>=10
 OR EXISTS(SELECT 1 FROM public.landing_padron_consultas WHERE user_id=p_user AND created_at>now()-interval '10 seconds') THEN RAISE EXCEPTION 'Limite de consultas alcanzado'; END IF;
 INSERT INTO public.landing_padron_consultas(user_id,cuit) VALUES(p_user,p_cuit) RETURNING id INTO n;
 RETURN n;
END $$;

CREATE FUNCTION public.landing_registrar(p_user uuid,p_datos jsonb,p_mensual numeric,p_modulos jsonb,p_plan text DEFAULT 'gestion') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE c uuid; cu text:=regexp_replace(p_datos->>'cuit','\D','','g'); hoy date:=public.landing_hoy(); consulta jsonb;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Solo backend'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Verifica tu correo'; END IF;
 IF cu IS NULL OR cu !~ '^\d{11}$' OR p_mensual IS NULL OR p_mensual<=0 THEN RAISE EXCEPTION 'Alta invalida'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(cu,805));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user::text,806));
 SELECT m.comercio_id INTO c FROM public.landing_membresias m JOIN public.comercio x ON x.id=m.comercio_id
 WHERE responsable_id=p_user AND regexp_replace(x.cuit,'\D','','g')=cu;
 IF c IS NOT NULL THEN RETURN c; END IF;
 IF EXISTS(SELECT 1 FROM public.landing_membresias WHERE responsable_id=p_user)
 OR EXISTS(SELECT 1 FROM public.comercio WHERE regexp_replace(cuit,'\D','','g')=cu) THEN RAISE EXCEPTION 'El comercio o responsable ya tiene un alta. Recupera el acceso o contacta a soporte'; END IF;
 SELECT datos INTO consulta FROM public.landing_padron_consultas WHERE user_id=p_user AND cuit=cu AND datos IS NOT NULL AND created_at>now()-interval '24 hours' ORDER BY created_at DESC LIMIT 1;
 IF consulta IS NULL THEN RAISE EXCEPTION 'Consulta primero el padron oficial de ARCA'; END IF;
 IF length(btrim(coalesce(p_datos->>'telefono','')))<6 THEN RAISE EXCEPTION 'Completa el telefono'; END IF;
 IF coalesce(p_datos->>'acepta','')<>'2026-12-04' THEN RAISE EXCEPTION 'Acepta las condiciones'; END IF;
 INSERT INTO public.comercio(nombre_comercio,cuit,calle,numero,codigo_postal,localidad,provincia,telefono,situacion_afip,fecha_inicio_actividad,fecha_ingreso_sistema,activo)
 VALUES(coalesce(nullif(consulta->>'razonSocial',''),nullif(trim(concat_ws(' ',consulta->>'nombre',consulta->>'apellido')),'')),cu,
 coalesce(nullif(p_datos->>'calle',''),consulta#>>'{domicilioFiscal,calle}'),coalesce(nullif(p_datos->>'numero',''),consulta#>>'{domicilioFiscal,numero}'),
 coalesce(nullif(p_datos->>'codigo_postal',''),consulta#>>'{domicilioFiscal,codigoPostal}'),coalesce(nullif(p_datos->>'localidad',''),consulta#>>'{domicilioFiscal,localidad}'),
 coalesce(nullif(p_datos->>'provincia',''),consulta#>>'{domicilioFiscal,provincia}'),p_datos->>'telefono',consulta->>'situacionAfip',
 CASE WHEN consulta->>'periodoInicioActividad' ~ '^\d{4}-(0[1-9]|1[0-2])$' THEN ((consulta->>'periodoInicioActividad')||'-01')::date ELSE hoy END,hoy,true) RETURNING id INTO c;
 INSERT INTO public.landing_membresias(comercio_id,responsable_id,mensual,modulos,plan) VALUES(c,p_user,p_mensual,p_modulos,p_plan);
 INSERT INTO public.comercio_usuarios(comercio_id,user_id,rol,activo,solo_restaurante) VALUES(c,p_user,'admin',true,false);
 -- Reutiliza el control central de solicitudes y permisos; no crea identidades paralelas.
 INSERT INTO public.comercio_usuario_accesos(comercio_id,user_id,nombre,perfil,permisos,actualizado_por)
 VALUES(c,p_user,'Responsable del comercio','administrador','{}',p_user);
 INSERT INTO public.comercio_parametrizacion(comercio_id,parametros) VALUES(c,p_modulos);
 INSERT INTO public.landing_periodos(comercio_id,periodo,desde,hasta,vencimiento,tipo,mensual,importe)
 VALUES(c,date_trunc('month',hoy),hoy,(date_trunc('month',hoy)+interval '1 month - 1 day')::date,hoy,'alta',p_mensual,public.landing_importe_alta(p_mensual,hoy));
 INSERT INTO public.landing_membresia_eventos(comercio_id,tipo) VALUES(c,'registro_landing');
 RETURN c;
END $$;

CREATE FUNCTION public.landing_generar_periodos(p_comercio uuid DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Solo backend'; END IF;
 INSERT INTO public.landing_periodos(comercio_id,periodo,desde,hasta,vencimiento,tipo,mensual,importe)
 SELECT m.comercio_id,s::date,s::date,(s+interval '1 month - 1 day')::date,s::date+9,'mensual',m.mensual,m.mensual
 FROM public.landing_membresias m CROSS JOIN LATERAL generate_series((date_trunc('month',m.activada_el)+interval '1 month')::date,date_trunc('month',public.landing_hoy()),interval '1 month') s
 WHERE m.activada_el IS NOT NULL AND (p_comercio IS NULL OR m.comercio_id=p_comercio)
 ON CONFLICT(comercio_id,periodo) DO NOTHING;
END $$;

CREATE FUNCTION public.landing_aplicar_pago(p_cotizacion uuid,p_payment text,p_estado text,p_receptor text,p_importe numeric,p_moneda text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE p public.landing_periodos; q public.landing_cotizaciones;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Solo backend'; END IF;
 SELECT * INTO q FROM public.landing_cotizaciones WHERE id=p_cotizacion;
 SELECT * INTO p FROM public.landing_periodos WHERE id=q.periodo_id FOR UPDATE;
 IF p.id IS NULL OR q.importe<>p_importe OR p_moneda<>'ARS' OR q.receptor_id IS DISTINCT FROM p_receptor OR nullif(p_payment,'') IS NULL THEN RAISE EXCEPTION 'Pago no coincide'; END IF;
 IF p.payment_id IS NOT NULL AND p.payment_id<>p_payment AND p.estado NOT IN ('rechazado','cancelado') THEN RAISE EXCEPTION 'Segundo pago requiere conciliacion administrativa'; END IF;
 IF p_estado NOT IN ('pendiente','procesando','aprobado','rechazado','cancelado','reembolsado','contracargo') THEN RAISE EXCEPTION 'Estado invalido'; END IF;
 IF p.estado IN ('aprobado','reembolsado','contracargo') AND p_estado IN ('pendiente','procesando','rechazado','cancelado') THEN RETURN; END IF;
 IF p.estado IN ('reembolsado','contracargo') AND p_estado='aprobado' THEN RETURN; END IF;
 IF p.estado=p_estado AND p.payment_id=p_payment THEN RETURN; END IF;
 UPDATE public.landing_periodos SET estado=p_estado,payment_id=p_payment,
 periodo=CASE WHEN p_estado='aprobado' THEN q.periodo ELSE periodo END,desde=CASE WHEN p_estado='aprobado' THEN q.desde ELSE desde END,
 hasta=CASE WHEN p_estado='aprobado' THEN q.hasta ELSE hasta END,importe=CASE WHEN p_estado='aprobado' THEN q.importe ELSE importe END,
 aprobado_el=CASE WHEN p_estado='aprobado' THEN coalesce(aprobado_el,now()) ELSE aprobado_el END WHERE id=p.id;
 IF p_estado='aprobado' AND p.tipo='alta' THEN
  UPDATE public.landing_membresias SET activada_el=coalesce(activada_el,q.desde) WHERE comercio_id=p.comercio_id;
 END IF;
 INSERT INTO public.landing_membresia_eventos(comercio_id,periodo_id,tipo,datos) VALUES(p.comercio_id,p.id,'pago_'||p_estado,jsonb_build_object('payment_id',p_payment));
 UPDATE public.landing_recordatorios SET estado='cancelado' WHERE periodo_id=p.id AND p_estado='aprobado' AND estado IN ('pendiente','error');
 IF p_estado='aprobado' THEN
  INSERT INTO public.landing_recordatorios(comercio_id,periodo_id,fecha,tipo,email)
  SELECT p.comercio_id,p.id,public.landing_hoy(),'pago_aprobado',u.email FROM public.landing_membresias m JOIN auth.users u ON u.id=m.responsable_id WHERE m.comercio_id=p.comercio_id
  ON CONFLICT(periodo_id,fecha,tipo) DO NOTHING;
 END IF;
END $$;

CREATE FUNCTION public.landing_preparar_recordatorios() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE hoy date:=public.landing_hoy();
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Solo backend'; END IF;
 PERFORM public.landing_generar_periodos();
 INSERT INTO public.landing_recordatorios(comercio_id,periodo_id,fecha,tipo,email)
 SELECT p.comercio_id,p.id,hoy,CASE extract(day FROM hoy) WHEN 1 THEN 'disponible' WHEN 7 THEN 'recordatorio' WHEN 10 THEN 'vence_hoy' WHEN 11 THEN 'gracia' WHEN 13 THEN 'suspension_manana' ELSE 'suspendida' END,u.email
 FROM public.landing_periodos p JOIN public.landing_membresias m USING(comercio_id) JOIN auth.users u ON u.id=m.responsable_id
 WHERE p.tipo='mensual' AND p.periodo=date_trunc('month',hoy) AND p.estado<>'aprobado' AND extract(day FROM hoy) IN (1,7,10,11,13,14)
 AND (m.prorroga_hasta IS NULL OR m.prorroga_hasta<hoy)
 ON CONFLICT(periodo_id,fecha,tipo) DO NOTHING;
 UPDATE public.landing_recordatorios r SET estado='cancelado' FROM public.landing_periodos p WHERE p.id=r.periodo_id AND p.estado='aprobado' AND r.tipo<>'pago_aprobado' AND r.estado IN ('pendiente','error');
END $$;

CREATE FUNCTION public.landing_preparar_checkout(p_periodo uuid) RETURNS public.landing_periodos
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE p public.landing_periodos; hoy date:=public.landing_hoy();
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Solo backend'; END IF;
 SELECT * INTO p FROM public.landing_periodos WHERE id=p_periodo FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Periodo inexistente'; END IF;
 IF p.estado='procesando' OR p.estado='aprobado' OR (p.payment_id IS NOT NULL AND p.estado='pendiente') THEN RETURN p; END IF;
 IF p.cotizado_el<hoy AND p.estado IN ('pendiente','rechazado','cancelado') THEN
  UPDATE public.landing_periodos SET cotizado_el=hoy,checkout_url=NULL,preference_id=NULL,
  periodo=CASE WHEN tipo='alta' THEN date_trunc('month',hoy)::date ELSE periodo END,
  desde=CASE WHEN tipo='alta' THEN hoy ELSE desde END,
  hasta=CASE WHEN tipo='alta' THEN (date_trunc('month',hoy)+interval '1 month - 1 day')::date ELSE hasta END,
  vencimiento=CASE WHEN tipo='alta' THEN hoy ELSE vencimiento END,
  importe=CASE WHEN tipo='alta' THEN public.landing_importe_alta(mensual,hoy) ELSE importe END
  WHERE id=p.id RETURNING * INTO p;
 END IF;
 RETURN p;
END $$;

CREATE FUNCTION public.landing_tomar_recordatorio() RETURNS public.landing_recordatorios
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.landing_recordatorios;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Solo backend'; END IF;
 SELECT * INTO r FROM public.landing_recordatorios WHERE
 ((estado IN ('pendiente','error') AND (ultimo_intento IS NULL OR ultimo_intento<now()-interval '15 minutes'))
 OR (estado='enviando' AND ultimo_intento<now()-interval '15 minutes')) AND intentos<5
 ORDER BY fecha,id LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF r.id IS NULL THEN RETURN NULL; END IF;
 UPDATE public.landing_recordatorios SET estado='enviando',intentos=intentos+1,ultimo_intento=now() WHERE id=r.id RETURNING * INTO r;
 RETURN r;
END $$;

CREATE FUNCTION public.landing_admin_ajustar(p_comercio uuid,p_mensual numeric,p_prorroga date,p_motivo text,p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT EXISTS(SELECT 1 FROM public.app_admins WHERE user_id=p_actor) THEN RAISE EXCEPTION 'Solo administrador'; END IF;
 IF length(btrim(coalesce(p_motivo,'')))<5 OR p_mensual IS NULL OR p_mensual<=0 THEN RAISE EXCEPTION 'Indica importe y motivo'; END IF;
 UPDATE public.landing_membresias SET mensual=p_mensual,prorroga_hasta=p_prorroga,motivo_prorroga=p_motivo WHERE comercio_id=p_comercio;
 IF NOT FOUND THEN RAISE EXCEPTION 'No es alta landing'; END IF;
 INSERT INTO public.landing_membresia_eventos(comercio_id,tipo,datos) VALUES(p_comercio,'ajuste_administrativo',jsonb_build_object('actor',p_actor,'mensual',p_mensual,'prorroga',p_prorroga,'motivo',p_motivo));
END $$;

CREATE FUNCTION public.landing_admin_regularizar(p_periodo uuid,p_medio text,p_motivo text,p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE p public.landing_periodos;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' OR NOT EXISTS(SELECT 1 FROM public.app_admins WHERE user_id=p_actor) THEN RAISE EXCEPTION 'Solo administrador'; END IF;
 IF p_medio NOT IN ('transferencia','efectivo','bonificacion') OR length(btrim(coalesce(p_motivo,'')))<5 THEN RAISE EXCEPTION 'Indica medio y motivo de regularizacion'; END IF;
 SELECT * INTO p FROM public.landing_periodos WHERE id=p_periodo FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Periodo inexistente'; END IF;
 IF p.estado='aprobado' THEN RETURN; END IF;
 IF p.estado IN ('procesando','reembolsado','contracargo') OR (p.estado='pendiente' AND p.payment_id IS NOT NULL) THEN RAISE EXCEPTION 'Requiere conciliar el pago antes de regularizar'; END IF;
 UPDATE public.landing_periodos SET estado='aprobado',medio_regularizacion=p_medio,payment_id='manual:'||p.id::text,aprobado_el=now() WHERE id=p.id;
 UPDATE public.landing_membresias SET activada_el=coalesce(activada_el,p.desde) WHERE comercio_id=p.comercio_id AND p.tipo='alta';
 UPDATE public.landing_recordatorios SET estado='cancelado' WHERE periodo_id=p.id AND estado IN ('pendiente','error');
 INSERT INTO public.landing_membresia_eventos(comercio_id,periodo_id,tipo,datos) VALUES(p.comercio_id,p.id,'regularizacion_administrativa',jsonb_build_object('actor',p_actor,'medio',p_medio,'motivo',p_motivo,'importe_periodo',p.importe));
END $$;

-- No se exponen tablas ni acciones de servicio al navegador, aun con JWT.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT p.oid::regprocedure firma FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'landing\_%' ESCAPE '\' LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.firma);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.firma);
 END LOOP;
END $$;
