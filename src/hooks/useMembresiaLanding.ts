import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { registroLandingHabilitado } from "@/config/registroLanding";
import type { EstadoMembresiaLanding } from "@/domain/membresiaLanding";

export type PeriodoLanding = { id: string; periodo: string; desde: string; hasta: string; vencimiento: string; tipo: string; mensual: number; importe: number; estado: string; aprobado_el: string | null };
export type MembresiaLanding = { comercio_id: string; mensual: number; plan: string; activada_el: string | null; prorroga_hasta: string | null; estado: EstadoMembresiaLanding; comercio: { nombre_comercio: string; activo: boolean; cuit?: string }; periodos: PeriodoLanding[] };
export type PlanLanding = { id: string; nombre: string; mensual: number; modulos: string[] };

export async function llamarMembresia<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("landing-membresias", { body });
  if (error) {
    let message = "No se pudo conectar con el servicio de membresías. Reintentá en unos minutos.";
    if (error.context instanceof Response) {
      const result = await error.context.json().catch(() => null);
      if (result?.error) message = result.error;
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export function useMembresiaLanding() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["membresias-landing", user?.id], enabled: registroLandingHabilitado && Boolean(user), retry: false,
    refetchInterval: 60000, refetchOnWindowFocus: true,
    queryFn: () => llamarMembresia<{ membresias: MembresiaLanding[] }>({ action: "listar" }),
  });
}
