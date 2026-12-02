import { useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import VentaForm from "@/components/VentaForm";
import { Button } from "@/components/ui/button";
import { useRemitos } from "@/hooks/useRemitos";
import { useComercioParametrizacion } from "@/hooks/useComercioParametrizacion";
import { prepararVentaDesdeRemitos } from "@/utils/remitosVenta";
import type { RemitosVentaOrigen } from "@/types/remitos";

export default function NuevaVentaRemitos(
  { seleccion, comercioId }: { seleccion: string; comercioId: string },
) {
  const api = useRemitos();
  const { data: parametros } = useComercioParametrizacion();
  const navigate = useNavigate();
  // La consulta puede actualizarse mientras se cobra; el formulario conserva su
  // borrador. La RPC vuelve a validar las versiones al registrar la venta.
  const inicial = useRef<RemitosVentaOrigen | null>(null);
  let error = "";
  if (!parametros.modulos.remitos) {
    error = "Remitos no está habilitado para este comercio.";
  }
  if (api.comercioId && api.comercioId !== comercioId) {
    error =
      "La selección pertenece a otro comercio. Volvé a seleccionar los conceptos.";
  }
  if (!inicial.current && api.data && !error) {
    try {
      inicial.current = prepararVentaDesdeRemitos(
        api.data,
        comercioId,
        seleccion,
      );
    } catch (e) {
      error = e instanceof Error ? e.message : "Selección no disponible.";
    }
  }
  if (!inicial.current && api.error) error = api.error.message;
  if (error) {
    return (
      <div className="p-6 space-y-4">
        <p role="alert">{error}</p>
        <Button asChild variant="outline">
          <Link to="/remitos/facturar">Volver a los pendientes</Link>
        </Button>
      </div>
    );
  }
  if (!inicial.current) {
    return <div className="p-6">Cargando conceptos del remito...</div>;
  }
  const origen = inicial.current;
  const volver = () =>
    navigate(
      `/remitos/facturar?cliente=${origen.clienteId}&seleccion=${
        encodeURIComponent(seleccion)
      }`,
    );
  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Nueva Venta</h1>
            <p className="text-muted-foreground">
              Conceptos de remitos precargados. Elegí el comprobante y completá
              los medios de pago para registrar la venta.
            </p>
          </div>
          <Button variant="outline" onClick={volver}>
            Volver a los pendientes
          </Button>
        </div>
        <VentaForm
          key={`${comercioId}-${seleccion}`}
          remitosInicial={origen}
          showTitle={false}
          onCancel={volver}
          onSuccess={() => navigate("/ventas")}
        />
      </div>
    </div>
  );
}
