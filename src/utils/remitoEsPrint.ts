import type { Comercio } from "@/types/comercio";
import type { Venta } from "@/types/venta";
import type { RemitoES, RemitoESItem } from "@/types/remitos";
import type { FormatoComprobante } from "@/config/parametrizacion";
import { buildFacturaPrintHtml } from "@/utils/facturaPrint";

// Adaptaci?n de presentaci?n: no crea ventas ni modifica importes del remito.
export function buildRemitoEsPrintHtml(
  remito: RemitoES,
  items: RemitoESItem[],
  nombre: string,
  comercio?: Comercio | null,
  cliente?: Venta["cliente"] | null,
  codigos: Record<string, string> = {},
  formato: FormatoComprobante = "a4",
) {
  const total = items.reduce(
    (s, i) => s + Math.round(i.cantidad * i.precio_neto * 100) / 100,
    0,
  );
  const documento: Venta = {
    numero_comprobante: String(remito.numero).padStart(8, "0"),
    fecha_venta: remito.fecha + "T12:00:00",
    cliente_id: remito.cliente_id,
    cliente_nombre: nombre,
    cliente: cliente || undefined,
    tipo_comprobante: "recibo_x",
    tipo_pago: "cta_cte",
    subtotal: total,
    total_iva: 0,
    total,
    observaciones: remito.observaciones,
    venta_items: items.map((i) => ({
      descripcion_manual: i.concepto,
      codigo_manual: i.producto_id ? codigos[i.producto_id] || "" : "",
      cantidad: i.cantidad,
      precio_unitario: i.precio_neto,
      porcentaje_iva: 0,
      monto_iva: 0,
      subtotal: Math.round(i.cantidad * i.precio_neto * 100) / 100,
      total: Math.round(i.cantidad * i.precio_neto * 100) / 100,
    })),
  };
  return buildFacturaPrintHtml({
    venta: documento,
    comercio,
    documentType: "remito",
    formato,
  });
}
