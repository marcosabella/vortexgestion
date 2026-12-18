import { type ComponentProps } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ChequeForm } from "@/components/ChequeForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCheques } from "@/hooks/useCheques";

const NuevoCheque = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { cheques, isLoading, error, createCheque, updateCheque } = useCheques();
  const cheque = id ? cheques?.find((item) => item.id === id) : undefined;

  const handleSubmit: ComponentProps<typeof ChequeForm>["onSubmit"] = (data) => {
    if (id) {
      if (!cheque || cheque.movimiento_proveedor_id) return;
      updateCheque({ ...data, id }, { onSuccess: () => navigate("/cheques") });
    } else {
      createCheque(data, { onSuccess: () => navigate("/cheques") });
    }
  };

  if (id && (isLoading || error || !cheque || cheque.movimiento_proveedor_id)) {
    return (
      <div className="p-6 space-y-4">
        <p>{isLoading ? "Cargando cheque..." : error ? "No se pudo cargar el cheque." : !cheque ? "Cheque no encontrado en el comercio seleccionado." : "Este cheque está vinculado a un pago a proveedor y no se puede editar desde la cartera."}</p>
        <Button variant="outline" onClick={() => navigate("/cheques")}>Volver al listado</Button>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">{id ? "Editar Cheque" : "Registrar Cheque"}</h1>
            <p className="text-muted-foreground">{id ? "Actualice los datos y el estado del cheque." : "Cargue un nuevo cheque en cartera."}</p>
          </div>
          <Button variant="outline" onClick={() => navigate("/cheques")}>
            Volver al listado
          </Button>
        </div>
        <Card>
          <CardContent className="pt-6">
            <ChequeForm key={id || "nuevo"} cheque={cheque} onSubmit={handleSubmit} onCancel={() => navigate("/cheques")} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default NuevoCheque;
