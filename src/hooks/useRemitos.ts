import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useComercio } from "@/hooks/useComercio";
import { useAuth } from "@/contexts/AuthContext";
import { useComercioParametrizacion } from "@/hooks/useComercioParametrizacion";
import { rpcEmisorFiscal } from "@/hooks/useEmisoresFiscales";
import type { RemitosESDatos } from "@/types/remitos";
import { toast } from "sonner";

export function useRemitos() {
  const { comercio } = useComercio();
  const { user } = useAuth();
  const { data: parametros } = useComercioParametrizacion();
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["remitos-es", comercio?.id, user?.id],
    enabled: Boolean(comercio && user && parametros.modulos.remitos),
    queryFn: async () => {
      const { data, error } = await rpcEmisorFiscal<RemitosESDatos>(
        "remitos_es_datos",
        { p_comercio_id: comercio!.id },
      );
      if (error) {
        throw new Error(
          error.code === "PGRST202"
            ? "Falta aplicar la migración del módulo Remitos E/S en esta base de datos."
            : error.message,
        );
      }
      if (!data) throw new Error("No se pudieron cargar los remitos.");
      return data;
    },
  });
  const mutation = useMutation({
    mutationFn: async (
      { accion, datos }: {
        accion: "crear" | "guardar" | "eliminar" | "facturar";
        datos: object;
      },
    ) => {
      if (!comercio) throw new Error("Seleccioná un comercio.");
      const { data, error } = await rpcEmisorFiscal<string>(
        "remitos_es_operar",
        { p_comercio_id: comercio.id, p_accion: accion, p_datos: datos },
      );
      if (error) throw new Error(error.message);
      if (!data) throw new Error("La operación no devolvió un resultado.");
      return data;
    },
    onSuccess: async () => {
      await Promise.all(
        ["remitos-es", "ventas", "cuenta-corriente", "caja-diaria"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] })
        ),
      );
      toast.success("Cambios guardados");
    },
  });
  return {
    ...query,
    run: mutation.mutateAsync,
    pending: mutation.isPending,
    comercioId: comercio?.id,
  };
}
