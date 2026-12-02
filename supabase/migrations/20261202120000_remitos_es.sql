-- Módulo opcional. Sólo estructura y funciones; no habilita comercios ni modifica datos.
BEGIN;
CREATE TABLE public.remitos_es (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), comercio_id uuid NOT NULL REFERENCES public.comercio(id),
 numero bigint GENERATED ALWAYS AS IDENTITY, cliente_id uuid NOT NULL REFERENCES public.clientes(id),
 fecha date NOT NULL, tipo text NOT NULL CHECK(tipo IN ('entrada','salida')), observaciones text NOT NULL DEFAULT '',
 version integer NOT NULL DEFAULT 1, eliminado boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,comercio_id)
);
CREATE INDEX remitos_es_fecha_idx ON public.remitos_es(comercio_id,fecha DESC);
CREATE INDEX remitos_es_cliente_idx ON public.remitos_es(comercio_id,cliente_id);
CREATE TABLE public.remitos_es_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), comercio_id uuid NOT NULL REFERENCES public.comercio(id),
 remito_id uuid NOT NULL, producto_id uuid REFERENCES public.productos(id), concepto text NOT NULL CHECK(length(btrim(concepto)) BETWEEN 1 AND 500),
 cantidad numeric(14,3) NOT NULL CHECK(cantidad>0 AND cantidad<'Infinity'::numeric),
 precio_neto numeric(14,2) NOT NULL DEFAULT 0 CHECK(precio_neto>=0 AND precio_neto<'Infinity'::numeric),
 iva numeric(5,2) NOT NULL DEFAULT 21 CHECK(iva IN (0,2.5,5,10.5,21,27)),
 venta_id uuid REFERENCES public.ventas(id) ON DELETE RESTRICT, facturado_en timestamptz,
 FOREIGN KEY(remito_id,comercio_id) REFERENCES public.remitos_es(id,comercio_id),
 CHECK((venta_id IS NULL)=(facturado_en IS NULL))
);
CREATE INDEX remitos_es_items_pendientes_idx ON public.remitos_es_items(comercio_id,venta_id,remito_id);
CREATE INDEX remitos_es_items_producto_idx ON public.remitos_es_items(producto_id);
CREATE INDEX remitos_es_items_remito_idx ON public.remitos_es_items(remito_id);
CREATE INDEX remitos_es_items_venta_idx ON public.remitos_es_items(venta_id) WHERE venta_id IS NOT NULL;
CREATE TABLE public.remitos_es_eventos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), comercio_id uuid NOT NULL REFERENCES public.comercio(id),
 remito_id uuid, actor uuid NOT NULL, fecha timestamptz NOT NULL DEFAULT now(), accion text NOT NULL, datos jsonb NOT NULL,
 FOREIGN KEY(remito_id,comercio_id) REFERENCES public.remitos_es(id,comercio_id)
);
CREATE INDEX remitos_es_eventos_idx ON public.remitos_es_eventos(comercio_id,remito_id,fecha);
CREATE TABLE public.remitos_es_intentos (
 comercio_id uuid NOT NULL REFERENCES public.comercio(id), clave uuid NOT NULL, datos jsonb NOT NULL, venta_id uuid NOT NULL REFERENCES public.ventas(id),
 PRIMARY KEY(comercio_id,clave)
);

-- Incorporación al catálogo y al control de solicitudes, sin reemplazar reglas existentes.
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.vortex_catalogo_permisos()'::regprocedure) INTO d;
 d:=replace(d,'"clientes":[','"remitos":["consultar","crear","editar","eliminar","facturar"],"clientes":['); EXECUTE d;
 SELECT pg_get_functiondef('public.vortex_modulo_habilitado(uuid,text)'::regprocedure) INTO d;
 d:=replace(d,'''compras'',','''remitos'',''compras'','); EXECUTE d;
 SELECT pg_get_functiondef('public.vortex_recurso_api(text,boolean)'::regprocedure) INTO d;
 d:=replace(d,'IF es_rpc THEN','IF r IN (''remitos_es_datos'',''remitos_es_operar'') OR (NOT es_rpc AND r LIKE ''remitos_es%'') THEN RETURN ARRAY[''remitos'',''consultar'']; END IF; IF es_rpc THEN'); EXECUTE d;
END $$;

CREATE FUNCTION public.remitos_es_acceso(c uuid,a text DEFAULT 'consultar') RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT auth.uid() IS NOT NULL AND public.vortex_modulo_habilitado(c,'remitos') AND public.vortex_permiso(c,'remitos','consultar') AND public.vortex_permiso(c,'remitos',a)
$$;
ALTER TABLE public.remitos_es ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.remitos_es_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.remitos_es_eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.remitos_es_intentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.remitos_es,public.remitos_es_items,public.remitos_es_eventos,public.remitos_es_intentos FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.remitos_es,public.remitos_es_items,public.remitos_es_eventos TO authenticated;
CREATE POLICY remitos_lectura ON public.remitos_es FOR SELECT TO authenticated USING(public.remitos_es_acceso(comercio_id));
CREATE POLICY remitos_items_lectura ON public.remitos_es_items FOR SELECT TO authenticated USING(public.remitos_es_acceso(comercio_id));
CREATE POLICY remitos_eventos_lectura ON public.remitos_es_eventos FOR SELECT TO authenticated USING(public.remitos_es_acceso(comercio_id));

CREATE FUNCTION public.remitos_es_relaciones() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_TABLE_NAME='remitos_es' THEN
  IF NOT EXISTS(SELECT 1 FROM public.clientes WHERE id=NEW.cliente_id AND comercio_id=NEW.comercio_id) THEN RAISE EXCEPTION 'Cliente de otro comercio'; END IF;
 ELSE
  IF NEW.producto_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.productos WHERE id=NEW.producto_id AND comercio_id=NEW.comercio_id) THEN RAISE EXCEPTION 'Producto de otro comercio'; END IF;
  IF NEW.venta_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.ventas v JOIN public.remitos_es r ON r.id=NEW.remito_id WHERE v.id=NEW.venta_id AND v.comercio_id=NEW.comercio_id AND v.cliente_id=r.cliente_id) THEN RAISE EXCEPTION 'Venta de otro comercio o cliente'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER remitos_relaciones BEFORE INSERT OR UPDATE ON public.remitos_es FOR EACH ROW EXECUTE FUNCTION public.remitos_es_relaciones();
CREATE TRIGGER remitos_items_relaciones BEFORE INSERT OR UPDATE ON public.remitos_es_items FOR EACH ROW EXECUTE FUNCTION public.remitos_es_relaciones();

CREATE FUNCTION public.remitos_es_datos(p_comercio_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NOT public.remitos_es_acceso(p_comercio_id) THEN RAISE EXCEPTION 'Remitos E/S no habilitado o sin permiso' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object(
 'remitos',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY fecha DESC,numero DESC) FROM public.remitos_es r WHERE comercio_id=p_comercio_id AND NOT eliminado),'[]'),
 'items',coalesce((SELECT jsonb_agg(to_jsonb(i)||jsonb_build_object('numero_venta',v.numero_comprobante)) FROM public.remitos_es_items i JOIN public.remitos_es r ON r.id=i.remito_id LEFT JOIN public.ventas v ON v.id=i.venta_id WHERE i.comercio_id=p_comercio_id AND NOT r.eliminado),'[]'),
 'clientes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'nombre',concat_ws(' ',apellido,nombre)) ORDER BY apellido,nombre) FROM public.clientes WHERE comercio_id=p_comercio_id),'[]'),
 'productos',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'nombre',descripcion,'codigo',cod_producto,'iva',porcentaje_iva) ORDER BY descripcion) FROM public.productos WHERE comercio_id=p_comercio_id),'[]'));
END $$;

CREATE FUNCTION public.remitos_es_operar(p_comercio_id uuid,p_accion text,p_datos jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.remitos_es; i public.remitos_es_items; j jsonb; anterior jsonb; venta public.ventas;
 resultado uuid; detalle jsonb:='[]'; ids uuid[]; cliente uuid; nombre text; permiso text; pv integer; emisor uuid;
BEGIN
 permiso:=CASE p_accion WHEN 'crear' THEN 'crear' WHEN 'guardar' THEN 'editar' WHEN 'eliminar' THEN 'eliminar' WHEN 'facturar' THEN 'facturar' ELSE NULL END;
 IF permiso IS NULL OR NOT public.remitos_es_acceso(p_comercio_id,permiso) THEN RAISE EXCEPTION 'Sin permiso para esta operación de Remitos E/S' USING ERRCODE='42501'; END IF;
 -- Serializa edición, eliminación y facturación para impedir doble facturación y escrituras perdidas.
 PERFORM pg_advisory_xact_lock(hashtextextended('remitos-es:'||p_comercio_id::text,0));
 IF p_accion='facturar' THEN
  IF NOT public.vortex_modulo_habilitado(p_comercio_id,'ventas') OR NOT public.vortex_permiso(p_comercio_id,'ventas','crear') THEN RAISE EXCEPTION 'Requiere permiso para crear ventas'; END IF;
  IF nullif(p_datos->>'clave','') IS NULL THEN RAISE EXCEPTION 'Falta identificador de operación'; END IF;
  SELECT venta_id,datos INTO resultado,anterior FROM public.remitos_es_intentos WHERE comercio_id=p_comercio_id AND clave=(p_datos->>'clave')::uuid;
  IF FOUND THEN
   IF anterior IS DISTINCT FROM p_datos THEN RAISE EXCEPTION 'Intento previo con datos diferentes'; END IF;
   RETURN resultado;
  END IF;
  IF jsonb_typeof(p_datos->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_datos->'items')=0 THEN RAISE EXCEPTION 'Seleccioná conceptos pendientes'; END IF;
  SELECT array_agg((value->>'id')::uuid) INTO ids FROM jsonb_array_elements(p_datos->'items');
  IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION 'Conceptos repetidos'; END IF;
  FOR j IN SELECT value FROM jsonb_array_elements(p_datos->'items') LOOP
   SELECT * INTO i FROM public.remitos_es_items WHERE id=(j->>'id')::uuid AND comercio_id=p_comercio_id FOR UPDATE;
   IF NOT FOUND OR i.venta_id IS NOT NULL THEN RAISE EXCEPTION 'Concepto inexistente o ya facturado'; END IF;
   SELECT * INTO r FROM public.remitos_es WHERE id=i.remito_id AND NOT eliminado;
   IF NOT FOUND THEN RAISE EXCEPTION 'Remito eliminado'; END IF;
   IF cliente IS NOT NULL AND cliente<>r.cliente_id THEN RAISE EXCEPTION 'Seleccioná conceptos de un solo cliente'; END IF;
   cliente:=r.cliente_id;
   IF (j->>'version')::integer IS DISTINCT FROM r.version THEN RAISE EXCEPTION 'El remito cambió. Actualizá y revisá la selección'; END IF;
   UPDATE public.remitos_es_items SET concepto=j->>'concepto',precio_neto=(j->>'precio_neto')::numeric,iva=(j->>'iva')::numeric WHERE id=i.id RETURNING * INTO i;
   IF i.precio_neto<=0 THEN RAISE EXCEPTION 'Cargá un precio sin IVA mayor a cero para cada concepto'; END IF;
   -- Gestión recibe precios finales con IVA incluido. Se conserva el producto en el remito;
   -- la venta usa un concepto manual para respetar su descripción editable y no mover stock.
   detalle:=detalle||jsonb_build_array(jsonb_build_object('descripcion_manual',i.concepto,'codigo_manual','RE/S-'||r.numero,'cantidad',i.cantidad,'precio_unitario',round(i.precio_neto*(1+i.iva/100),4),'porcentaje_iva',i.iva,'afecta_stock',false));
  END LOOP;
  IF p_datos->>'tipo_comprobante' NOT IN ('factura_a','factura_b','factura_c','recibo_x') OR p_datos->>'tipo_comprobante' IS NULL THEN RAISE EXCEPTION 'Comprobante inválido'; END IF;
  SELECT concat_ws(' ',c.apellido,c.nombre) INTO nombre FROM public.clientes c WHERE c.id=cliente AND c.comercio_id=p_comercio_id;
  emisor:=nullif(p_datos->>'emisor_id','')::uuid;
  IF emisor IS NOT NULL THEN
   SELECT punto_venta INTO pv FROM public.emisores_fiscales WHERE id=emisor AND comercio_id=p_comercio_id AND activo;
   IF NOT FOUND THEN RAISE EXCEPTION 'Emisor no disponible'; END IF;
   SELECT * INTO venta FROM public.registrar_venta_emisor_transaccional(p_comercio_id,(p_datos->>'tipo_comprobante')::public.tipo_comprobante,pv,cliente,nombre,'ARS','cta_cte',detalle,'[]',(p_datos->>'clave')::uuid,emisor,(p_datos->>'fecha')::date::timestamptz,'Conceptos de Remitos E/S');
  ELSE
   IF coalesce((SELECT (parametros->'funciones'->>'multiples_cuit')::boolean FROM public.comercio_parametrizacion WHERE comercio_id=p_comercio_id),false) THEN RAISE EXCEPTION 'Seleccioná el emisor fiscal'; END IF;
   SELECT punto_venta INTO pv FROM public.afip_config WHERE comercio_id=p_comercio_id AND activo LIMIT 1;
   SELECT * INTO venta FROM public.registrar_venta_transaccional(p_comercio_id,(p_datos->>'tipo_comprobante')::public.tipo_comprobante,coalesce(pv,1),cliente,nombre,'ARS','cta_cte',detalle,'[]',(p_datos->>'clave')::uuid,(p_datos->>'fecha')::date::timestamptz,'Conceptos de Remitos E/S');
  END IF;
  UPDATE public.remitos_es_items SET venta_id=venta.id,facturado_en=now() WHERE id=ANY(ids) AND comercio_id=p_comercio_id;
  UPDATE public.remitos_es SET version=version+1 WHERE id IN(SELECT remito_id FROM public.remitos_es_items WHERE id=ANY(ids));
  INSERT INTO public.remitos_es_intentos VALUES(p_comercio_id,(p_datos->>'clave')::uuid,p_datos,venta.id);
  INSERT INTO public.remitos_es_eventos(comercio_id,actor,accion,datos) VALUES(p_comercio_id,auth.uid(),p_accion,p_datos||jsonb_build_object('venta_id',venta.id));
  RETURN venta.id;
 END IF;
 IF p_accion='crear' THEN
  INSERT INTO public.remitos_es(comercio_id,cliente_id,fecha,tipo,observaciones) VALUES(p_comercio_id,(p_datos->>'cliente_id')::uuid,(p_datos->>'fecha')::date,p_datos->>'tipo',coalesce(p_datos->>'observaciones','')) RETURNING * INTO r;
 ELSE
  SELECT * INTO r FROM public.remitos_es WHERE id=(p_datos->>'id')::uuid AND comercio_id=p_comercio_id AND NOT eliminado FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Remito no disponible'; END IF;
  IF (p_datos->>'version')::integer IS DISTINCT FROM r.version THEN RAISE EXCEPTION 'El remito cambió. Actualizá antes de guardar'; END IF;
 END IF;
 SELECT to_jsonb(r)||jsonb_build_object('items',coalesce(jsonb_agg(to_jsonb(x)),'[]')) INTO anterior FROM public.remitos_es_items x WHERE remito_id=r.id;
 IF p_accion='eliminar' THEN
  IF EXISTS(SELECT 1 FROM public.remitos_es_items WHERE remito_id=r.id AND venta_id IS NOT NULL) THEN RAISE EXCEPTION 'No se puede eliminar: contiene conceptos asociados a ventas'; END IF;
  UPDATE public.remitos_es SET eliminado=true,version=version+1 WHERE id=r.id;
 ELSE
  IF jsonb_typeof(p_datos->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_datos->'items')=0 THEN RAISE EXCEPTION 'Agregá al menos un concepto'; END IF;
  IF EXISTS(SELECT 1 FROM public.remitos_es_items WHERE remito_id=r.id AND venta_id IS NOT NULL) AND r.cliente_id IS DISTINCT FROM (p_datos->>'cliente_id')::uuid THEN RAISE EXCEPTION 'El cliente conserva las ventas asociadas'; END IF;
  SELECT array_agg((value->>'id')::uuid) INTO ids FROM jsonb_array_elements(p_datos->'items');
  IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) THEN RAISE EXCEPTION 'Conceptos repetidos o sin identificador'; END IF;
  IF EXISTS(SELECT 1 FROM public.remitos_es_items WHERE remito_id=r.id AND venta_id IS NOT NULL AND NOT(id=ANY(ids))) THEN RAISE EXCEPTION 'No se pueden quitar conceptos facturados'; END IF;
  UPDATE public.remitos_es SET cliente_id=(p_datos->>'cliente_id')::uuid,fecha=(p_datos->>'fecha')::date,tipo=p_datos->>'tipo',observaciones=coalesce(p_datos->>'observaciones',''),version=version+1 WHERE id=r.id;
  DELETE FROM public.remitos_es_items WHERE remito_id=r.id AND venta_id IS NULL AND NOT(id=ANY(ids));
  FOR j IN SELECT value FROM jsonb_array_elements(p_datos->'items') LOOP
   SELECT * INTO i FROM public.remitos_es_items WHERE id=(j->>'id')::uuid;
   IF FOUND AND (i.remito_id<>r.id OR i.comercio_id<>p_comercio_id) THEN RAISE EXCEPTION 'Concepto de otro remito'; END IF;
   IF FOUND AND i.venta_id IS NOT NULL THEN
    IF (i.concepto,i.producto_id,i.cantidad,i.precio_neto,i.iva) IS DISTINCT FROM (j->>'concepto',nullif(j->>'producto_id','')::uuid,(j->>'cantidad')::numeric,(j->>'precio_neto')::numeric,(j->>'iva')::numeric) THEN RAISE EXCEPTION 'El concepto facturado conserva sus datos. Corregí la venta con el circuito contable correspondiente'; END IF;
   ELSE
    INSERT INTO public.remitos_es_items(id,comercio_id,remito_id,producto_id,concepto,cantidad,precio_neto,iva) VALUES((j->>'id')::uuid,p_comercio_id,r.id,nullif(j->>'producto_id','')::uuid,j->>'concepto',(j->>'cantidad')::numeric,(j->>'precio_neto')::numeric,(j->>'iva')::numeric)
    ON CONFLICT(id) DO UPDATE SET producto_id=EXCLUDED.producto_id,concepto=EXCLUDED.concepto,cantidad=EXCLUDED.cantidad,precio_neto=EXCLUDED.precio_neto,iva=EXCLUDED.iva;
   END IF;
  END LOOP;
 END IF;
 INSERT INTO public.remitos_es_eventos(comercio_id,remito_id,actor,accion,datos) VALUES(p_comercio_id,r.id,auth.uid(),p_accion,jsonb_build_object('anterior',anterior,'solicitud',p_datos));
 RETURN r.id;
END $$;

-- Protege la venta y su trazabilidad; permite completar CAE y numeración en Gestión.
CREATE FUNCTION public.remitos_es_proteger_venta() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v uuid;
BEGIN
 IF TG_TABLE_NAME='ventas' THEN v:=OLD.id; ELSIF TG_OP='INSERT' THEN v:=NEW.venta_id; ELSE v:=OLD.venta_id; END IF;
 IF EXISTS(SELECT 1 FROM public.remitos_es_items WHERE venta_id=v) OR (TG_TABLE_NAME='venta_items' AND TG_OP='UPDATE' AND EXISTS(SELECT 1 FROM public.remitos_es_items WHERE venta_id=(to_jsonb(NEW)->>'venta_id')::uuid)) THEN
  IF TG_TABLE_NAME='ventas' AND TG_OP='UPDATE' AND (to_jsonb(NEW)-ARRAY['cae','cae_vencimiento','cae_solicitado_at','cae_error','updated_at','numero_comprobante','numero_secuencial','punto_venta']) IS NOT DISTINCT FROM (to_jsonb(OLD)-ARRAY['cae','cae_vencimiento','cae_solicitado_at','cae_error','updated_at','numero_comprobante','numero_secuencial','punto_venta']) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'La venta tiene conceptos de Remitos E/S. Conservá el historial y utilizá notas de crédito para corregirla';
 END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER remitos_proteger_venta BEFORE UPDATE OR DELETE ON public.ventas FOR EACH ROW EXECUTE FUNCTION public.remitos_es_proteger_venta();
CREATE TRIGGER remitos_proteger_venta_items BEFORE INSERT OR UPDATE OR DELETE ON public.venta_items FOR EACH ROW EXECUTE FUNCTION public.remitos_es_proteger_venta();
-- El borrado de Ventas comienza por cuenta corriente. Bloquearlo antes de que
-- quite el débito evita una eliminación parcial en ese circuito existente.
CREATE TRIGGER remitos_proteger_debito BEFORE UPDATE OR DELETE ON public.cuenta_corriente FOR EACH ROW WHEN (OLD.tipo_movimiento='debito') EXECUTE FUNCTION public.remitos_es_proteger_venta();
REVOKE ALL ON FUNCTION public.remitos_es_datos(uuid),public.remitos_es_operar(uuid,text,jsonb),public.remitos_es_acceso(uuid,text),public.remitos_es_relaciones(),public.remitos_es_proteger_venta() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.remitos_es_datos(uuid),public.remitos_es_operar(uuid,text,jsonb),public.remitos_es_acceso(uuid,text) TO authenticated;
COMMIT;
