export type RemitoES = {
  id: string;
  comercio_id: string;
  numero: number;
  cliente_id: string;
  fecha: string;
  tipo: "entrada" | "salida";
  observaciones: string;
  version: number;
};
export type RemitoESItem = {
  id: string;
  remito_id: string;
  producto_id: string | null;
  concepto: string;
  cantidad: number;
  precio_neto: number;
  iva: number;
  venta_id: string | null;
  numero_venta?: string;
  facturado_en?: string | null;
};
export type RemitosESDatos = {
  remitos: RemitoES[];
  items: RemitoESItem[];
  clientes: { id: string; nombre: string }[];
  productos: { id: string; nombre: string; codigo: string; iva: number }[];
};

export type RemitosVentaOrigen = {
  comercioId: string;
  clienteId: string;
  clienteNombre: string;
  items: Array<RemitoESItem & { version: number; numero: number }>;
};
export type RemitosVentaVinculo = {
  id: string;
  version: number;
  posicion: number;
};
