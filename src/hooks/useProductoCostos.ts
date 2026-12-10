import type { SupabaseClient } from '@supabase/supabase-js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Database, Json } from '@/integrations/supabase/types';
import { useComercio } from '@/hooks/useComercio';

import { prepararFiltrosCostos, type FiltrosCostos } from '@/utils/productoCostosFiltros';
export type { FiltrosCostos } from '@/utils/productoCostosFiltros';
export type VistaCosto = { id: string; cod_producto: string; descripcion: string; precio_costo: number; precio_venta: number; tipo_moneda: string; costo_nuevo: number; venta_nueva: number; version: string };
export type PrecioHistorico = { id: string; producto_id: string; fecha: string; usuario_id: string | null; usuario_nombre: string | null; codigo: string; descripcion: string; costo_anterior: number; costo_nuevo: number; venta_anterior: number; venta_nueva: number; moneda_anterior: string; moneda: string; variacion: number | null; origen: string; operacion_id: string | null };
type DB = Omit<Database, 'public'> & { public: Omit<Database['public'], 'Functions'> & { Functions: Database['public']['Functions'] & {
  producto_costos_previsualizar: { Args: { p_comercio_id: string; p_filtros: Json; p_porcentaje: number }; Returns: Json };
  producto_costos_aplicar: { Args: { p_comercio_id: string; p_operacion_id: string; p_filtros: Json; p_porcentaje: number; p_items: Json }; Returns: number };
  producto_precios_historial: { Args: { p_comercio_id: string; p_producto_id: string; p_pagina: number }; Returns: Json };
  producto_costos_operaciones: { Args: { p_comercio_id: string; p_id?: string; p_pagina: number }; Returns: Json };
} } };
const db = supabase as unknown as SupabaseClient<DB>;
export function useProductoCostos() {
  const { comercio } = useComercio();
  const cache = useQueryClient();
  const preview = useMutation({ mutationFn: async ({ filtros, porcentaje }: { filtros: FiltrosCostos; porcentaje: number }) => {
    if (!comercio) throw Error('Seleccioná un comercio');
    const { data, error } = await db.rpc('producto_costos_previsualizar', { p_comercio_id: comercio.id, p_filtros: prepararFiltrosCostos(filtros), p_porcentaje: porcentaje });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data as unknown as VistaCosto[];
  } });
  const aplicar = useMutation({ mutationFn: async ({ id, filtros, porcentaje, items }: { id: string; filtros: FiltrosCostos; porcentaje: number; items: VistaCosto[] }) => {
    if (!comercio) throw Error('Seleccioná un comercio');
    const { data, error } = await db.rpc('producto_costos_aplicar', { p_comercio_id: comercio.id, p_operacion_id: id, p_filtros: prepararFiltrosCostos(filtros), p_porcentaje: porcentaje, p_items: items.map(p => ({ id: p.id, version: p.version })) });
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return data;
  }, onSuccess: async () => { await Promise.all(['productos', 'producto-precios'].map(key => cache.invalidateQueries({ queryKey: [key] }))); } });
  return { comercioId: comercio?.id, preview, aplicar };
}
export type OperacionCosto = { id: string; fecha: string; usuario_id: string; usuario_nombre: string | null; porcentaje: number; cantidad: number };
export function useOperacionesCosto(id: string | undefined, pagina: number) {
  const { comercio } = useComercio();
  return useQuery({ queryKey: ['producto-precios', comercio?.id, 'operaciones', id, pagina], enabled: Boolean(comercio), queryFn: async () => {
    const { data, error } = await db.rpc('producto_costos_operaciones', { p_comercio_id: comercio!.id, ...(id ? { p_id: id } : {}), p_pagina: pagina });
    if (error) throw new Error(error.message);
    return data as unknown as { items: (OperacionCosto | PrecioHistorico)[]; total: number; operacion?: OperacionCosto };
  } });
}
export function useProductoPrecioHistorial(productoId: string | undefined, pagina: number) {
  const { comercio } = useComercio();
  return useQuery({ queryKey: ['producto-precios', comercio?.id, productoId, pagina], enabled: Boolean(comercio && productoId), queryFn: async () => {
    const { data, error } = await db.rpc('producto_precios_historial', { p_comercio_id: comercio!.id, p_producto_id: productoId!, p_pagina: pagina });
    if (error) throw error;
    return data as unknown as { items: PrecioHistorico[]; total: number; nombre: string };
  } });
}
