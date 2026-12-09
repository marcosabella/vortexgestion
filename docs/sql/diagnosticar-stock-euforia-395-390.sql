-- Solo lectura: no registra ventas ni modifica existencias.
BEGIN READ ONLY;
SELECT jsonb_build_object('productos',(SELECT jsonb_agg(producto ORDER BY producto.cod_producto) FROM (SELECT p.id, p.cod_producto, p.descripcion, p.stock AS stock_general, p.updated_at,
  (SELECT sum(v.stock) FROM public.producto_variantes v WHERE v.producto_id=p.id) AS suma_variantes,
  (SELECT jsonb_agg(jsonb_build_object('id',v.id,'stock',v.stock,'talle',t.nombre,'color',c.nombre) ORDER BY v.id)
    FROM public.producto_variantes v
    LEFT JOIN public.producto_talles t ON t.id=v.talle_id
    LEFT JOIN public.producto_colores c ON c.id=v.color_id WHERE v.producto_id=p.id) AS variantes,
  (SELECT jsonb_agg(m ORDER BY m.fecha_venta,m.venta_id) FROM (
    SELECT vi.id AS item_id,vi.venta_id,vi.producto_variante_id,vi.cantidad,vi.afecta_stock,
      ve.fecha_venta,ve.numero_comprobante,ve.anulado_at,ve.origen_pedido_online_id,vi.created_at,vi.updated_at
    FROM public.venta_items vi JOIN public.ventas ve ON ve.id=vi.venta_id AND ve.comercio_id=vi.comercio_id
    WHERE vi.producto_id=p.id AND vi.comercio_id=p.comercio_id
    ORDER BY ve.fecha_venta DESC,vi.id LIMIT 30
  ) m) AS ventas_recientes,
  (SELECT jsonb_agg(a ORDER BY a.created_at) FROM (
    SELECT cantidad,motivo,observaciones,created_at FROM public.ajustes_stock
    WHERE producto_id=p.id AND comercio_id=p.comercio_id ORDER BY created_at DESC LIMIT 20
  ) a) AS ajustes_recientes
FROM public.productos p
WHERE p.comercio_id='0987ef9c-c602-40cf-84c3-64d2f644428d' AND p.cod_producto IN ('395','390')
ORDER BY p.cod_producto) producto),'funciones',(SELECT jsonb_agg(funcion) FROM (
SELECT proname,md5(prosrc) AS hash,
  prosrc=(SELECT prosrc FROM pg_proc WHERE oid='public.apply_venta_item_stock()'::regprocedure) AS es_funcion_stock,
  CASE WHEN proname='apply_venta_item_stock' THEN prosrc END AS definicion_stock
FROM pg_proc WHERE oid IN ('public.apply_venta_item_stock()'::regprocedure,'public.validar_variante_venta_stock()'::regprocedure)) funcion)) AS diagnostico;
COMMIT;
