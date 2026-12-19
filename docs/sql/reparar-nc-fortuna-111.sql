-- Reparacion puntual de datos. Ejecutar SOLO con autorizacion expresa en produccion.
-- Conservar el primer asiento y retirar unicamente su duplicado confirmado.
-- No modifica la venta, el CAE, los pagos ni otros movimientos.
BEGIN;
LOCK TABLE public.ventas, public.cuenta_corriente IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE public.cuenta_corriente DISABLE TRIGGER prevent_authorized_cuenta_corriente_changes;

DO $$
DECLARE
  v_venta public.ventas;
  v_duplicado public.cuenta_corriente;
  v_original public.cuenta_corriente;
  v_cantidad integer;
  v_saldo numeric;
BEGIN
  SELECT * INTO STRICT v_venta FROM public.ventas
  WHERE id = '94bac394-b9be-42a5-9f60-73a43271791b'
    AND comercio_id = 'b1c0f870-5c5d-4a83-965a-8676ea6746fa'
    AND cliente_id = 'aa9bb3f9-9ba4-405c-9d32-ad077f550fd2'
    AND numero_comprobante = '0002-00000111' AND tipo_comprobante = 'nota_credito_a'
    AND total = 1650000 AND fecha_venta = '2026-12-18 21:57:00+00'
    AND nullif(trim(cae), '') IS NOT NULL;
  IF NOT EXISTS (SELECT 1 FROM public.clientes WHERE id = v_venta.cliente_id
    AND comercio_id = v_venta.comercio_id AND nombre = 'AROLDO GERMAN' AND apellido = 'FORTUNA') THEN
    RAISE EXCEPTION 'reparacion_fortuna_cliente_inesperado';
  END IF;
  SELECT * INTO STRICT v_original FROM public.cuenta_corriente
  WHERE id = 'd769823c-6bc7-4c01-9d9c-37ca17873582';
  IF v_original.venta_id IS DISTINCT FROM v_venta.id
     OR v_original.comercio_id IS DISTINCT FROM v_venta.comercio_id
     OR v_original.cliente_id IS DISTINCT FROM v_venta.cliente_id
     OR v_original.tipo_movimiento IS DISTINCT FROM 'credito'
     OR v_original.concepto IS DISTINCT FROM 'nota_credito'
     OR v_original.monto IS DISTINCT FROM 1650000::numeric
     OR v_original.moneda IS DISTINCT FROM 'ARS'
     OR v_original.fecha_movimiento IS DISTINCT FROM v_venta.fecha_venta
     OR v_original.cheque_id IS NOT NULL THEN
    RAISE EXCEPTION 'reparacion_fortuna_original_inesperado';
  END IF;
  SELECT count(*) INTO v_cantidad FROM public.cuenta_corriente WHERE venta_id = v_venta.id;
  SELECT * INTO v_duplicado FROM public.cuenta_corriente
  WHERE id = '256baa75-bef7-4f82-ae4d-072f576e76f7';
  IF NOT FOUND THEN
    IF v_cantidad <> 1 THEN RAISE EXCEPTION 'reparacion_fortuna_estado_inesperado'; END IF;
    RETURN; -- Ya reparado: no modifica nada.
  END IF;
  IF v_cantidad <> 2 OR
     (to_jsonb(v_duplicado) - ARRAY['id','created_at','updated_at']) IS DISTINCT FROM
     (to_jsonb(v_original) - ARRAY['id','created_at','updated_at']) THEN
    RAISE EXCEPTION 'reparacion_fortuna_duplicado_inesperado';
  END IF;
  SELECT sum(CASE WHEN tipo_movimiento = 'debito' THEN monto ELSE -monto END) INTO v_saldo
  FROM public.cuenta_corriente WHERE comercio_id = v_venta.comercio_id AND cliente_id = v_venta.cliente_id;
  RAISE NOTICE 'Asiento duplicado retirado: %', to_jsonb(v_duplicado);
  DELETE FROM public.cuenta_corriente WHERE id = v_duplicado.id;
  GET DIAGNOSTICS v_cantidad = ROW_COUNT;
  IF v_cantidad <> 1 OR
     (SELECT count(*) FROM public.cuenta_corriente WHERE venta_id = v_venta.id) <> 1 OR
     (SELECT sum(CASE WHEN tipo_movimiento = 'debito' THEN monto ELSE -monto END)
      FROM public.cuenta_corriente WHERE comercio_id = v_venta.comercio_id AND cliente_id = v_venta.cliente_id)
      IS DISTINCT FROM v_saldo + 1650000 THEN
    RAISE EXCEPTION 'reparacion_fortuna_verificacion_fallida';
  END IF;
END;
$$;
ALTER TABLE public.cuenta_corriente ENABLE TRIGGER prevent_authorized_cuenta_corriente_changes;
COMMIT;
