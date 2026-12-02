import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import NuevaVentaRemitos from '@/pages/NuevaVentaRemitos';
import VentaForm from "@/components/VentaForm";
import { Button } from "@/components/ui/button";

const NuevaVenta = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const ordenTrabajoInicial = (location.state as { ordenTrabajoInicial?: { clienteId: string; productos: Array<{ productoId?: string | null; cantidad: number; descripcion?: string | null }> } } | null)?.ordenTrabajoInicial;

  if (params.has('remitos')) return <NuevaVentaRemitos key={location.search} seleccion={params.get('remitos') || ''} comercioId={params.get('comercio') || ''} />;
  return (
    <div className="p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Nueva Venta</h1>
            <p className="text-muted-foreground">Registre una nueva venta del comercio.</p>
          </div>
          <Button variant="outline" onClick={() => navigate("/ventas")}>
            Volver al listado
          </Button>
        </div>
        <VentaForm onSuccess={() => navigate("/ventas")} showTitle={false} ordenTrabajoInicial={ordenTrabajoInicial} />
      </div>
    </div>
  );
};

export default NuevaVenta;
