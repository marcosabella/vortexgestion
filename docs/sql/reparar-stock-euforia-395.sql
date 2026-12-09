-- Aplicada el 09/12/2026 con autorizacion expresa del usuario.
-- Verificacion: Negro M=0, stock general=2, suma de variantes=2; 390 sin cambios.
-- Diagnostico del 09/12/2026: venta 0001-00000178, una unidad Negro M.
-- El total ya fue descontado: conciliar solo la variante 1 -> 0.
-- No registra otra venta ni modifica comprobantes o importes.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $$
DECLARE
  p public.productos;
  venta public.ventas;
  item public.venta_items;
  antes jsonb;
  esperado jsonb;
  despues jsonb;
BEGIN
  SELECT * INTO STRICT p FROM public.productos
    WHERE id='ac1db789-1620-47a1-8e42-da706070ce5e' FOR UPDATE;
  SELECT * INTO STRICT venta FROM public.ventas
    WHERE id='b84f9414-14ac-460d-a3ca-ca0205b413d7' FOR UPDATE;
  SELECT * INTO STRICT item FROM public.venta_items
    WHERE id='e3743678-44f7-494b-bf5a-5ee1710b6a21' FOR UPDATE;
  IF p.comercio_id IS DISTINCT FROM '0987ef9c-c602-40cf-84c3-64d2f644428d'::uuid
    OR p.cod_producto IS DISTINCT FROM '395' OR btrim(p.descripcion) IS DISTINCT FROM 'BODY TULUM'
    OR p.stock IS DISTINCT FROM 2
    OR p.updated_at IS DISTINCT FROM '2026-10-23T23:27:45.880034+00:00'::timestamptz
    OR venta.comercio_id IS DISTINCT FROM p.comercio_id
    OR venta.numero_comprobante IS DISTINCT FROM '0001-00000178'
    OR venta.anulado_at IS NOT NULL OR venta.origen_pedido_online_id IS NOT NULL
    OR item.comercio_id IS DISTINCT FROM p.comercio_id OR item.venta_id IS DISTINCT FROM venta.id
    OR item.producto_id IS DISTINCT FROM p.id
    OR item.producto_variante_id IS DISTINCT FROM '124ae4bc-5baa-49db-b638-a2995bc39c46'::uuid
    OR item.cantidad IS DISTINCT FROM 1::numeric OR item.afecta_stock IS DISTINCT FROM true
    OR item.updated_at IS DISTINCT FROM '2026-10-23T23:27:45.880034+00:00'::timestamptz THEN
    RAISE EXCEPTION 'El producto o la venta cambiaron desde el diagnostico';
  END IF;
  PERFORM 1 FROM public.producto_variantes WHERE producto_id=p.id ORDER BY id FOR UPDATE;
  SELECT jsonb_agg(jsonb_build_object('id',id,'stock',stock) ORDER BY id) INTO antes
    FROM public.producto_variantes WHERE producto_id=p.id;
  IF antes IS DISTINCT FROM '[
    {"id":"00b22dfb-0063-499a-ad73-aa57d53e8721","stock":0},
    {"id":"124ae4bc-5baa-49db-b638-a2995bc39c46","stock":1},
    {"id":"55cde803-80d7-4fa4-a473-77ebd9e85e26","stock":0},
    {"id":"6435fddb-4238-411a-8fe2-8e4b082f65d7","stock":0},
    {"id":"8097649e-3a7c-46c0-9980-136a505ec8df","stock":1},
    {"id":"88558a6e-10f5-46ff-8f88-db904a74afe3","stock":1},
    {"id":"8db2a3ea-79e5-43d0-b0b5-ff833b306731","stock":0},
    {"id":"d7fbbf4b-9192-453e-91d1-e169d025b1ec","stock":0},
    {"id":"e695d27b-78bd-4af0-83ff-3f3ad99c2f97","stock":0}]'::jsonb
    OR NOT EXISTS (
      SELECT 1 FROM public.producto_variantes v
      JOIN public.producto_colores c ON c.id=v.color_id
      JOIN public.producto_talles t ON t.id=v.talle_id
      WHERE v.id=item.producto_variante_id AND v.producto_id=p.id
        AND c.comercio_id=p.comercio_id AND t.comercio_id=p.comercio_id
        AND c.nombre='Negro' AND t.nombre='M'
    ) THEN RAISE EXCEPTION 'La distribucion por talle/color cambio desde el diagnostico'; END IF;

  -- El trigger recalcula el total desde las variantes; debe conservarse en 2.
  UPDATE public.producto_variantes SET stock=0
    WHERE id=item.producto_variante_id AND producto_id=p.id AND stock=1;
  SELECT jsonb_agg(CASE WHEN e->>'id'=item.producto_variante_id::text
    THEN jsonb_set(e,'{stock}','0') ELSE e END ORDER BY e->>'id') INTO esperado
    FROM jsonb_array_elements(antes) e;
  SELECT jsonb_agg(jsonb_build_object('id',id,'stock',stock) ORDER BY id) INTO despues
    FROM public.producto_variantes WHERE producto_id=p.id;
  IF despues IS DISTINCT FROM esperado
    OR (SELECT stock FROM public.productos WHERE id=p.id) IS DISTINCT FROM 2
    OR (SELECT sum(stock) FROM public.producto_variantes WHERE producto_id=p.id) IS DISTINCT FROM 2::bigint
    OR (SELECT to_jsonb(v) FROM public.ventas v WHERE id=venta.id) IS DISTINCT FROM to_jsonb(venta)
    OR (SELECT to_jsonb(i) FROM public.venta_items i WHERE id=item.id) IS DISTINCT FROM to_jsonb(item) THEN
    RAISE EXCEPTION 'La verificacion no coincide: se revierte toda la reparacion';
  END IF;
END $$;
SELECT p.cod_producto,p.descripcion,p.stock AS stock_general,
  (SELECT sum(v.stock) FROM public.producto_variantes v WHERE v.producto_id=p.id) AS suma_variantes
FROM public.productos p
WHERE p.comercio_id='0987ef9c-c602-40cf-84c3-64d2f644428d' AND p.cod_producto IN ('395','390')
ORDER BY p.cod_producto;
COMMIT;
