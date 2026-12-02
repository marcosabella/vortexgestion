import type { RemitosESDatos, RemitosVentaOrigen } from "@/types/remitos";

export function prepararVentaDesdeRemitos(
  datos: RemitosESDatos,
  comercioId: string,
  seleccion: string,
): RemitosVentaOrigen {
  const entradas = seleccion.split(",").filter(Boolean).map((s) =>
    s.split(":")
  );
  if (
    !entradas.length ||
    entradas.some(([id, version]) =>
      !/^[a-f0-9-]{36}$/i.test(id) || !/^\d+$/.test(version)
    )
  ) {
    throw new Error(
      "La selección de remitos no es válida. Volvé a seleccionar los conceptos.",
    );
  }
  if (new Set(entradas.map(([id]) => id)).size !== entradas.length) {
    throw new Error("La selección contiene conceptos repetidos.");
  }
  let clienteId = "";
  const items = entradas.map(([id, version]) => {
    const item = datos.items.find((i) => i.id === id);
    const remito = datos.remitos.find((r) => r.id === item?.remito_id);
    if (!item || !remito || item.venta_id) {
      throw new Error(
        "Un concepto ya fue facturado o dejó de estar disponible. Revisá los pendientes.",
      );
    }
    if (remito.version !== Number(version)) {
      throw new Error("Un remito cambió. Volvé a seleccionar sus conceptos.");
    }
    if (clienteId && clienteId !== remito.cliente_id) {
      throw new Error("Seleccioná conceptos de un solo cliente.");
    }
    clienteId = remito.cliente_id;
    return { ...item, version: remito.version, numero: remito.numero };
  });
  const cliente = datos.clientes.find((c) => c.id === clienteId);
  if (!cliente) throw new Error("El cliente ya no está disponible.");
  return { comercioId, clienteId, clienteNombre: cliente.nombre, items };
}
