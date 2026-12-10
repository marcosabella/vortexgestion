BEGIN;

CREATE TABLE public.producto_costo_operaciones (
 id uuid PRIMARY KEY, comercio_id uuid NOT NULL REFERENCES public.comercio(id),
 usuario_id uuid NOT NULL, fecha timestamptz NOT NULL DEFAULT now(),
 porcentaje numeric NOT NULL, criterio jsonb NOT NULL, cantidad integer NOT NULL,
 UNIQUE(comercio_id,id)
);
CREATE INDEX producto_costo_operaciones_comercio_idx ON public.producto_costo_operaciones(comercio_id,fecha DESC);
CREATE TABLE public.producto_precio_historial (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), comercio_id uuid NOT NULL REFERENCES public.comercio(id),
 producto_id uuid NOT NULL, codigo text NOT NULL, descripcion text NOT NULL,
 fecha timestamptz NOT NULL DEFAULT clock_timestamp(), usuario_id uuid,
 costo_anterior numeric NOT NULL, costo_nuevo numeric NOT NULL,
 venta_anterior numeric NOT NULL, venta_nueva numeric NOT NULL,
 moneda_anterior text NOT NULL, moneda text NOT NULL, variacion numeric,
 origen text NOT NULL, operacion_id uuid,
 FOREIGN KEY(comercio_id,operacion_id) REFERENCES public.producto_costo_operaciones(comercio_id,id)
);
-- El identificador del producto se conserva aunque el producto sea eliminado.
CREATE INDEX producto_precio_historial_producto_idx ON public.producto_precio_historial(comercio_id,producto_id,fecha DESC,id);
CREATE INDEX producto_precio_historial_operacion_idx ON public.producto_precio_historial(comercio_id,operacion_id);
ALTER TABLE public.producto_costo_operaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.producto_precio_historial ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.producto_costo_operaciones,public.producto_precio_historial FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.producto_costo_operaciones,public.producto_precio_historial TO authenticated;
CREATE POLICY costo_operaciones_lectura ON public.producto_costo_operaciones FOR SELECT TO authenticated USING(public.vortex_permiso(comercio_id,'productos','consultar'));
CREATE POLICY precio_historial_lectura ON public.producto_precio_historial FOR SELECT TO authenticated USING(public.vortex_permiso(comercio_id,'productos','consultar'));

CREATE FUNCTION public.producto_registrar_precio() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE op uuid; contexto text; fuente text := 'individual';
BEGIN
 IF NEW.comercio_id IS DISTINCT FROM OLD.comercio_id THEN RAISE EXCEPTION 'No se puede cambiar el comercio del producto'; END IF;
 IF ROW(NEW.precio_costo,NEW.precio_venta,NEW.tipo_moneda) IS NOT DISTINCT FROM ROW(OLD.precio_costo,OLD.precio_venta,OLD.tipo_moneda) THEN RETURN NEW; END IF;
 op := nullif(current_setting('vortex.costo_operacion',true),'')::uuid;
 IF op IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.producto_costo_operaciones WHERE id=op AND comercio_id=NEW.comercio_id AND usuario_id=auth.uid()) THEN RAISE EXCEPTION 'Operación inválida'; END IF;
  fuente := 'masiva';
 ELSE
  GET DIAGNOSTICS contexto = PG_CONTEXT;
  IF contexto ~ '(registrar_compra|recepcionar_compra|editar_compra)' THEN fuente := 'compra'; END IF;
 END IF;
 INSERT INTO public.producto_precio_historial(comercio_id,producto_id,codigo,descripcion,usuario_id,costo_anterior,costo_nuevo,venta_anterior,venta_nueva,moneda_anterior,moneda,variacion,origen,operacion_id)
 VALUES(NEW.comercio_id,NEW.id,NEW.cod_producto,NEW.descripcion,auth.uid(),OLD.precio_costo,NEW.precio_costo,OLD.precio_venta,NEW.precio_venta,OLD.tipo_moneda::text,NEW.tipo_moneda::text,
 CASE WHEN OLD.precio_costo<>0 AND OLD.tipo_moneda=NEW.tipo_moneda THEN round((NEW.precio_costo/OLD.precio_costo-1)*100,4) END,fuente,op);
 RETURN NEW;
END $$;
CREATE TRIGGER producto_precio_auditar AFTER UPDATE ON public.productos FOR EACH ROW EXECUTE FUNCTION public.producto_registrar_precio();
REVOKE ALL ON FUNCTION public.producto_registrar_precio() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.producto_costos_previsualizar(p_comercio_id uuid,p_filtros jsonb,p_porcentaje numeric) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE resultado jsonb;
BEGIN
 IF NOT public.vortex_permiso(p_comercio_id,'productos','editar') THEN RAISE EXCEPTION 'No autorizado para actualizar costos'; END IF;
 IF p_porcentaje IS NULL OR p_porcentaje=0 OR p_porcentaje<=-100 OR p_porcentaje>10000 OR p_porcentaje::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Porcentaje inválido: disminución menor al 100%%, aumento hasta 10000%%'; END IF;
 SELECT jsonb_agg(to_jsonb(q)) INTO resultado FROM (
  SELECT p.id,p.cod_producto,p.descripcion,p.precio_costo,p.precio_venta,p.tipo_moneda,
   round(p.precio_costo*(1+p_porcentaje/100),2) costo_nuevo,
   round(round(p.precio_costo*(1+p_porcentaje/100),2)*(1+p.porcentaje_iva/100)*(1+p.porcentaje_utilidad/100)*(1-p.porcentaje_descuento/100),2) venta_nueva,
   md5(to_jsonb(p)::text) version
  FROM public.productos p WHERE p.comercio_id=p_comercio_id
   AND (coalesce(p_filtros->>'rubro_id','')='' OR p.rubro_id=(p_filtros->>'rubro_id')::uuid)
   AND (coalesce(p_filtros->>'subrubro_id','')='' OR p.subrubro_id=(p_filtros->>'subrubro_id')::uuid)
   AND (coalesce(p_filtros->>'proveedor_id','')='' OR p.proveedor_id=(p_filtros->>'proveedor_id')::uuid)
   AND (coalesce(p_filtros->>'marca_id','')='' OR p.marca_id=(p_filtros->>'marca_id')::uuid)
   AND (coalesce(p_filtros->>'moneda','')='' OR p.tipo_moneda::text=p_filtros->>'moneda')
   AND (coalesce(p_filtros->>'descripcion','')='' OR position(lower(p_filtros->>'descripcion') IN lower(p.descripcion))>0)
   AND (coalesce(p_filtros->>'prefijo','')='' OR starts_with(p.cod_producto,p_filtros->>'prefijo'))
   AND (coalesce(p_filtros->>'codigos','')='' OR p.cod_producto=ANY(regexp_split_to_array(btrim(p_filtros->>'codigos'),E'[\\s,;]+')))
  ORDER BY p.cod_producto,p.id LIMIT 10001
 ) q;
 IF jsonb_array_length(resultado)>10000 THEN RAISE EXCEPTION 'Más de 10000 productos: acotá los filtros'; END IF;
 RETURN coalesce(resultado,'[]'::jsonb);
END $$;

CREATE FUNCTION public.producto_costos_aplicar(p_comercio_id uuid,p_operacion_id uuid,p_porcentaje numeric,p_filtros jsonb,p_items jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE existente public.producto_costo_operaciones; item jsonb; p public.productos; cantidad integer;
BEGIN
 IF NOT public.vortex_permiso(p_comercio_id,'productos','editar') THEN RAISE EXCEPTION 'No autorizado para actualizar costos'; END IF;
 IF p_operacion_id IS NULL THEN RAISE EXCEPTION 'Falta identificador de operación'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_operacion_id::text,0));
 SELECT * INTO existente FROM public.producto_costo_operaciones WHERE id=p_operacion_id;
 IF FOUND THEN
  IF existente.comercio_id<>p_comercio_id OR existente.usuario_id<>auth.uid() OR existente.porcentaje<>p_porcentaje OR existente.criterio IS DISTINCT FROM p_filtros THEN RAISE EXCEPTION 'Operación ya utilizada'; END IF;
  RETURN existente.cantidad;
 END IF;
 IF p_porcentaje IS NULL OR p_porcentaje=0 OR p_porcentaje<=-100 OR p_porcentaje>10000 OR p_porcentaje::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Porcentaje inválido'; END IF;
 IF p_items IS NULL OR jsonb_typeof(p_items)<>'array' THEN RAISE EXCEPTION 'Selección inválida'; END IF;
 cantidad := jsonb_array_length(p_items);
 IF cantidad NOT BETWEEN 1 AND 10000 OR (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(p_items) x)<>cantidad THEN RAISE EXCEPTION 'Selección vacía, duplicada o demasiado grande'; END IF;
 INSERT INTO public.producto_costo_operaciones(id,comercio_id,usuario_id,porcentaje,criterio,cantidad) VALUES(p_operacion_id,p_comercio_id,auth.uid(),p_porcentaje,coalesce(p_filtros,'{}'),cantidad);
 PERFORM set_config('vortex.costo_operacion',p_operacion_id::text,true);
 FOR item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'id' LOOP
  SELECT * INTO p FROM public.productos WHERE id=(item->>'id')::uuid AND comercio_id=p_comercio_id FOR UPDATE;
  IF NOT FOUND OR item->>'version' IS NULL OR md5(to_jsonb(p)::text)<>item->>'version' THEN RAISE EXCEPTION 'Un producto cambió o ya no está disponible. Volvé a previsualizar. No se aplicaron cambios.'; END IF;
  UPDATE public.productos SET precio_costo=round(precio_costo*(1+p_porcentaje/100),2) WHERE id=p.id AND comercio_id=p_comercio_id;
 END LOOP;
 PERFORM set_config('vortex.costo_operacion','',true);
 RETURN cantidad;
END $$;
REVOKE ALL ON FUNCTION public.producto_costos_previsualizar(uuid,jsonb,numeric),public.producto_costos_aplicar(uuid,uuid,numeric,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.producto_costos_previsualizar(uuid,jsonb,numeric),public.producto_costos_aplicar(uuid,uuid,numeric,jsonb,jsonb) TO authenticated;
CREATE FUNCTION public.producto_precios_historial(p_comercio_id uuid,p_producto_id uuid,p_pagina integer DEFAULT 1) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT public.vortex_permiso(p_comercio_id,'productos','consultar') THEN RAISE EXCEPTION 'No autorizado'; END IF;
 IF p_pagina IS NULL OR p_pagina NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'Página inválida'; END IF;
 RETURN jsonb_build_object('nombre',(SELECT descripcion FROM public.productos WHERE id=p_producto_id AND comercio_id=p_comercio_id),
 'total',(SELECT count(*) FROM public.producto_precio_historial WHERE producto_id=p_producto_id AND comercio_id=p_comercio_id),
 'items',coalesce((SELECT jsonb_agg(to_jsonb(h)) FROM (SELECT h.*,(SELECT nombre FROM public.comercio_usuario_accesos u WHERE u.comercio_id=h.comercio_id AND u.user_id=h.usuario_id) usuario_nombre FROM public.producto_precio_historial h WHERE producto_id=p_producto_id AND comercio_id=p_comercio_id ORDER BY fecha DESC,id DESC LIMIT 50 OFFSET (p_pagina-1)*50) h),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.producto_precios_historial(uuid,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.producto_precios_historial(uuid,uuid,integer) TO authenticated;
CREATE FUNCTION public.producto_costos_operaciones(p_comercio_id uuid,p_id uuid DEFAULT NULL,p_pagina integer DEFAULT 1) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE operacion jsonb;
BEGIN
 IF NOT public.vortex_permiso(p_comercio_id,'productos','consultar') THEN RAISE EXCEPTION 'No autorizado'; END IF;
 IF p_pagina IS NULL OR p_pagina NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'Página inválida'; END IF;
 IF p_id IS NULL THEN
  RETURN jsonb_build_object('total',(SELECT count(*) FROM public.producto_costo_operaciones WHERE comercio_id=p_comercio_id),
   'items',coalesce((SELECT jsonb_agg(to_jsonb(o)) FROM (SELECT o.*,(SELECT nombre FROM public.comercio_usuario_accesos u WHERE u.comercio_id=o.comercio_id AND u.user_id=o.usuario_id) usuario_nombre FROM public.producto_costo_operaciones o WHERE comercio_id=p_comercio_id ORDER BY fecha DESC,id DESC LIMIT 50 OFFSET (p_pagina-1)*50) o),'[]'::jsonb));
 END IF;
 SELECT to_jsonb(o) INTO operacion FROM public.producto_costo_operaciones o WHERE comercio_id=p_comercio_id AND id=p_id;
 IF operacion IS NULL THEN RAISE EXCEPTION 'Operación no disponible'; END IF;
 RETURN jsonb_build_object('operacion',operacion,'total',(SELECT count(*) FROM public.producto_precio_historial WHERE comercio_id=p_comercio_id AND operacion_id=p_id),
 'items',coalesce((SELECT jsonb_agg(to_jsonb(h)) FROM (SELECT * FROM public.producto_precio_historial WHERE comercio_id=p_comercio_id AND operacion_id=p_id ORDER BY codigo,id LIMIT 50 OFFSET (p_pagina-1)*50) h),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.producto_costos_operaciones(uuid,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.producto_costos_operaciones(uuid,uuid,integer) TO authenticated;
-- Extender el catálogo vigente sin perder incorporaciones de otros módulos.
DO $catalogo$
DECLARE d text;
BEGIN
 SELECT pg_get_functiondef('public.vortex_recurso_api(text,boolean)'::regprocedure) INTO d;
 IF position('IF es_rpc THEN' IN d)=0 THEN RAISE EXCEPTION 'Catálogo API incompatible'; END IF;
 d:=replace(d,'IF es_rpc THEN', E'IF es_rpc THEN\n  IF r IN (''producto_precios_historial'',''producto_costos_operaciones'') THEN RETURN ARRAY[''productos'',''consultar'']; END IF;\n  IF r IN (''producto_costos_previsualizar'',''producto_costos_aplicar'') THEN RETURN ARRAY[''productos'',''editar'']; END IF;');
 EXECUTE d;
END $catalogo$;
COMMIT;
