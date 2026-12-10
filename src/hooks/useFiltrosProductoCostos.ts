import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useComercio } from '@/hooks/useComercio';
import { fetchMasterRecords } from '@/utils/fetchMasterRecords';
import type { FiltrosCostos } from '@/hooks/useProductoCostos';

export type OpcionCosto = { id: string; nombre: string };
type Referencia = OpcionCosto & { apellido?: string; razon_social?: string };
const campos = ['rubro_id', 'subrubro_id', 'marca_id', 'proveedor_id'] as const;
const tablas = { rubro_id: 'rubros', subrubro_id: 'subrubros', marca_id: 'marcas', proveedor_id: 'proveedores' } as const;

export function useFiltrosProductoCostos(filtros: FiltrosCostos) {
  const { comercio } = useComercio();
  const seleccion = Object.fromEntries(campos.map(key => [key, filtros[key]]));
  return useQuery({
    queryKey: ['productos', comercio?.id, 'filtros-costos', seleccion],
    enabled: Boolean(comercio),
    queryFn: async () => {
      const opciones = await Promise.all(Object.entries(tablas).map(async ([campo, tabla]) => {
        const registros = await fetchMasterRecords<Referencia>((from, to) => {
          // El inner join limita los maestros a aquellos con productos del comercio.
          // Solo se devuelve un ID asociado por opción, sin descargar el catálogo.
          let consulta = supabase.from(tabla)
            .select(tabla === 'proveedores' ? 'id,nombre,apellido,razon_social,productos!inner(id)' : 'id,nombre,productos!inner(id)', { count: 'exact' })
            .eq('comercio_id', comercio!.id)
            .eq('productos.comercio_id', comercio!.id);
          for (const key of campos) {
            if (key !== campo && filtros[key]) consulta = consulta.eq(`productos.${key}`, filtros[key]);
          }
          return consulta.limit(1, { referencedTable: 'productos' }).order('nombre').order('id').range(from, to);
        });
        return [campo, registros.map(r => ({ id: r.id, nombre: tabla === 'proveedores' ? r.razon_social || `${r.nombre} ${r.apellido || ''}`.trim() : r.nombre }))] as const;
      }));
      return Object.fromEntries(opciones) as Record<typeof campos[number], OpcionCosto[]>;
    },
  });
}
