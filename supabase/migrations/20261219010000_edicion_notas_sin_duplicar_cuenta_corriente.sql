-- Cambio estructural: conserva permisos y otras mejoras de la funcion vigente.
-- No repara movimientos historicos.
BEGIN;
DO $migration$
DECLARE
  v_definicion text;
  v_anterior text := 'AND tipo_movimiento = ''debito'' AND concepto = ''pago_cuenta_corriente'';';
  v_corregido text := 'AND concepto IN (''pago_cuenta_corriente'', ''venta_credito'', ''nota_credito'', ''nota_debito'');';
BEGIN
  SELECT pg_get_functiondef('public.actualizar_venta_transaccional(uuid,uuid,jsonb,jsonb,jsonb)'::regprocedure)
  INTO STRICT v_definicion;
  IF position(v_anterior IN v_definicion) > 0 THEN
    IF (length(v_definicion) - length(replace(v_definicion, v_anterior, ''))) / length(v_anterior) <> 1 THEN
      RAISE EXCEPTION 'edicion_notas_bloque_no_univoco';
    END IF;
    -- Reemplaza los asientos del comprobante, incluidas NC/ND normalizadas.
    -- Los cobros y ajustes conservan sus conceptos y no se eliminan.
    EXECUTE replace(v_definicion, v_anterior, v_corregido);
  ELSIF position(v_corregido IN v_definicion) = 0 THEN
    RAISE EXCEPTION 'edicion_notas_funcion_inesperada';
  END IF;
END;
$migration$;
COMMIT;
