-- Nueva venta precargada desde remitos. No cambia ni migra datos operativos.
BEGIN;
CREATE FUNCTION public.registrar_venta_desde_remitos(p_comercio_id uuid,p_venta jsonb,p_origen jsonb) RETURNS public.ventas
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.remitos_es; i public.remitos_es_items; v public.ventas; entrada jsonb; item jsonb; anterior jsonb;
 ids uuid[]; posiciones integer[]; v_clave uuid; resultado uuid; cliente uuid; detalle jsonb; pagos jsonb; emisor uuid; numero text; pv integer;
BEGIN
 IF NOT public.remitos_es_acceso(p_comercio_id,'facturar') OR NOT public.vortex_modulo_habilitado(p_comercio_id,'ventas') OR NOT public.vortex_permiso(p_comercio_id,'ventas','crear') THEN RAISE EXCEPTION 'Sin permiso para facturar remitos y crear ventas' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_venta) IS DISTINCT FROM 'object' OR jsonb_typeof(p_origen) IS DISTINCT FROM 'array' OR jsonb_array_length(p_origen)=0 THEN RAISE EXCEPTION 'Seleccioná al menos un concepto pendiente'; END IF;
 IF (p_venta->>'p_comercio_id')::uuid IS DISTINCT FROM p_comercio_id THEN RAISE EXCEPTION 'Comercio incorrecto'; END IF;
 v_clave:=(p_venta->>'p_idempotency_key')::uuid;
 IF v_clave IS NULL THEN RAISE EXCEPTION 'Falta identificador de operación'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('remitos-es:'||p_comercio_id::text,0));
 SELECT venta_id,datos INTO resultado,anterior FROM public.remitos_es_intentos WHERE comercio_id=p_comercio_id AND remitos_es_intentos.clave=v_clave;
 IF FOUND THEN
  IF anterior IS DISTINCT FROM jsonb_build_object('venta',p_venta,'origen',p_origen) THEN RAISE EXCEPTION 'Intento previo con datos diferentes'; END IF;
  SELECT * INTO v FROM public.ventas WHERE id=resultado AND comercio_id=p_comercio_id;
  RETURN v;
 END IF;
 IF EXISTS(SELECT 1 FROM public.ventas WHERE comercio_id=p_comercio_id AND idempotency_key=v_clave) THEN RAISE EXCEPTION 'Identificador utilizado por otra venta'; END IF;
 cliente:=(p_venta->>'p_cliente_id')::uuid;
 detalle:=p_venta->'p_items'; pagos:=p_venta->'p_pagos';
 IF cliente IS NULL OR jsonb_typeof(detalle) IS DISTINCT FROM 'array' OR jsonb_array_length(detalle)=0 OR jsonb_typeof(pagos) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Cliente, conceptos y pagos requeridos'; END IF;
 IF p_venta->>'p_tipo_comprobante' LIKE 'nota_%' THEN RAISE EXCEPTION 'Los remitos requieren un comprobante de venta'; END IF;
 SELECT array_agg((value->>'id')::uuid),array_agg((value->>'posicion')::integer) INTO ids,posiciones FROM jsonb_array_elements(p_origen);
 IF cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) OR cardinality(posiciones)<>(SELECT count(DISTINCT x) FROM unnest(posiciones) x) THEN RAISE EXCEPTION 'Conceptos o posiciones repetidos'; END IF;
 FOR entrada IN SELECT value FROM jsonb_array_elements(p_origen) LOOP
  IF (entrada->>'posicion')::integer<0 OR (entrada->>'posicion')::integer>=jsonb_array_length(detalle) THEN RAISE EXCEPTION 'Posición de concepto inválida'; END IF;
  SELECT * INTO i FROM public.remitos_es_items WHERE id=(entrada->>'id')::uuid AND comercio_id=p_comercio_id FOR UPDATE;
  IF NOT FOUND OR i.venta_id IS NOT NULL THEN RAISE EXCEPTION 'Concepto inexistente o ya facturado'; END IF;
  SELECT * INTO r FROM public.remitos_es WHERE id=i.remito_id AND comercio_id=p_comercio_id AND NOT eliminado FOR UPDATE;
  IF NOT FOUND OR r.cliente_id<>cliente THEN RAISE EXCEPTION 'El concepto no pertenece al cliente de la venta'; END IF;
  IF (entrada->>'version')::integer IS DISTINCT FROM r.version THEN RAISE EXCEPTION 'El remito cambió. Volvé a seleccionar los conceptos'; END IF;
  item:=detalle->((entrada->>'posicion')::integer);
  IF item ? 'producto_id' OR item->>'afecta_stock' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'El concepto de remito no puede volver a mover stock'; END IF;
  IF nullif(btrim(item->>'descripcion_manual'),'') IS NULL OR (item->>'precio_unitario')::numeric IS NULL OR (item->>'precio_unitario')::numeric<=0 OR (item->>'cantidad')::numeric IS NULL OR (item->>'cantidad')::numeric<=0 OR (item->>'cantidad')::numeric<>round((item->>'cantidad')::numeric,3) THEN RAISE EXCEPTION 'Completá descripción, cantidad y precio mayor a cero para cada concepto de remito'; END IF;
 END LOOP;
 emisor:=nullif(p_venta->>'p_emisor_fiscal_id','')::uuid;
 numero:=nullif(p_venta->>'p_numero_comprobante','');
 -- El PV pertenece a la configuración del comercio/emisor, no a los parámetros del navegador.
 IF emisor IS NOT NULL THEN
  SELECT punto_venta INTO pv FROM public.emisores_fiscales WHERE id=emisor AND comercio_id=p_comercio_id AND activo;
  IF NOT FOUND THEN RAISE EXCEPTION 'Emisor no disponible'; END IF;
 ELSE
  IF coalesce((SELECT (parametros->'funciones'->>'multiples_cuit')::boolean FROM public.comercio_parametrizacion WHERE comercio_id=p_comercio_id),false) THEN RAISE EXCEPTION 'Seleccioná el emisor fiscal'; END IF;
  SELECT punto_venta INTO pv FROM public.afip_config WHERE comercio_id=p_comercio_id AND activo LIMIT 1;
  pv:=coalesce(pv,1);
 END IF;
 IF emisor IS NOT NULL THEN
  SELECT * INTO v FROM public.registrar_venta_emisor_transaccional(p_comercio_id,(p_venta->>'p_tipo_comprobante')::public.tipo_comprobante,pv,cliente,p_venta->>'p_cliente_nombre','ARS',p_venta->>'p_modalidad',detalle,pagos,v_clave,emisor,(p_venta->>'p_fecha_venta')::timestamptz,p_venta->>'p_observaciones',coalesce((p_venta->>'p_porcentaje_descuento')::numeric,0),coalesce((p_venta->>'p_monto_descuento')::numeric,0),coalesce((p_venta->>'p_porcentaje_recargo')::numeric,0),coalesce((p_venta->>'p_monto_recargo')::numeric,0),numero);
 ELSIF numero IS NOT NULL THEN
  SELECT * INTO v FROM public.registrar_venta_manual_transaccional(p_comercio_id,(p_venta->>'p_tipo_comprobante')::public.tipo_comprobante,pv,cliente,p_venta->>'p_cliente_nombre','ARS',p_venta->>'p_modalidad',detalle,pagos,v_clave,(p_venta->>'p_fecha_venta')::timestamptz,p_venta->>'p_observaciones',coalesce((p_venta->>'p_porcentaje_descuento')::numeric,0),coalesce((p_venta->>'p_monto_descuento')::numeric,0),coalesce((p_venta->>'p_porcentaje_recargo')::numeric,0),coalesce((p_venta->>'p_monto_recargo')::numeric,0),numero);
 ELSE
  SELECT * INTO v FROM public.registrar_venta_transaccional(p_comercio_id,(p_venta->>'p_tipo_comprobante')::public.tipo_comprobante,pv,cliente,p_venta->>'p_cliente_nombre','ARS',p_venta->>'p_modalidad',detalle,pagos,v_clave,(p_venta->>'p_fecha_venta')::timestamptz,p_venta->>'p_observaciones',coalesce((p_venta->>'p_porcentaje_descuento')::numeric,0),coalesce((p_venta->>'p_monto_descuento')::numeric,0),coalesce((p_venta->>'p_porcentaje_recargo')::numeric,0),coalesce((p_venta->>'p_monto_recargo')::numeric,0));
 END IF;
 -- Como en el flujo QR normal, el pago de Mercado Pago se incorpora recién al
 -- confirmarlo la integración; la venta conserva el tipo y los pagos ya cobrados.
 DELETE FROM public.pagos_venta WHERE venta_id=v.id AND tipo_pago='mercado_pago';
 FOR entrada IN SELECT value FROM jsonb_array_elements(p_origen) LOOP
  item:=detalle->((entrada->>'posicion')::integer);
  UPDATE public.remitos_es_items SET concepto=item->>'descripcion_manual',cantidad=(item->>'cantidad')::numeric,precio_neto=round((item->>'precio_unitario')::numeric/(1+(item->>'porcentaje_iva')::numeric/100),2),iva=(item->>'porcentaje_iva')::numeric,venta_id=v.id,facturado_en=now() WHERE id=(entrada->>'id')::uuid AND comercio_id=p_comercio_id;
 END LOOP;
 UPDATE public.remitos_es SET version=version+1 WHERE id IN(SELECT remito_id FROM public.remitos_es_items WHERE id=ANY(ids));
 INSERT INTO public.remitos_es_intentos(comercio_id,clave,datos,venta_id) VALUES(p_comercio_id,v_clave,jsonb_build_object('venta',p_venta,'origen',p_origen),v.id);
 INSERT INTO public.remitos_es_eventos(comercio_id,actor,accion,datos) VALUES(p_comercio_id,auth.uid(),'nueva_venta',jsonb_build_object('venta_id',v.id,'solicitud',p_venta,'origen',p_origen));
 RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.registrar_venta_desde_remitos(uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_venta_desde_remitos(uuid,jsonb,jsonb) TO authenticated;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.vortex_recurso_api(text,boolean)'::regprocedure) INTO d;
 IF position('IF es_rpc THEN' IN d)=0 THEN RAISE EXCEPTION 'Revisar catálogo de recursos API'; END IF;
 d:=replace(d,'IF es_rpc THEN','IF r=''registrar_venta_desde_remitos'' AND es_rpc THEN RETURN ARRAY[''ventas'',''crear'']; END IF; IF es_rpc THEN');
 EXECUTE d;
END $$;
COMMIT;
