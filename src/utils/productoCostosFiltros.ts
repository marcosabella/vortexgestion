export type FiltrosCostos = Record<'rubro_id' | 'subrubro_id' | 'proveedor_id' | 'marca_id' | 'descripcion' | 'codigo', string>;

// Mantiene el contrato de las RPC existentes sin requerir otra migración.
export function prepararFiltrosCostos({ codigo, ...otros }: FiltrosCostos) {
  const codigos = codigo.trim().split(/[\s,;]+/).filter(Boolean);
  return {
    ...otros,
    prefijo: codigos.length === 1 ? codigos[0] : '',
    codigos: codigos.length > 1 ? [...new Set(codigos)].join(',') : '',
  };
}
