import { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { RemitosESDatos } from "@/types/remitos";

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function RemitoClienteBuscador({
  id,
  clientes,
  value,
  onChange,
  disabled = false,
  todos = false,
  entidad = "cliente",
}: {
  id: string;
  clientes: RemitosESDatos["clientes"];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  todos?: boolean;
  entidad?: "cliente" | "remito";
}) {
  const titulo = entidad === "cliente" ? "Cliente" : "Remito";
  const todosTexto = entidad === "cliente"
    ? "Todos los clientes"
    : "Todos los remitos";
  const [open, setOpen] = useState(false);
  const [buscar, setBuscar] = useState("");
  const resultados = clientes.filter((c) =>
    normalizar(c.nombre).includes(normalizar(buscar))
  );
  const elegir = (clienteId: string) => {
    onChange(clienteId);
    setOpen(false);
  };
  return (
    <>
      <div className="flex min-w-0 gap-2">
        <Input
          id={id}
          readOnly
          disabled={disabled}
          className="min-w-0 uppercase"
          value={clientes.find((c) => c.id === value)?.nombre || ""}
          placeholder={todos ? todosTexto : `Seleccionar ${entidad}...`}
        />
        <Button
          type="button"
          variant="outline"
          aria-label={`Buscar ${entidad}`}
          disabled={disabled}
          onClick={() => {
            setBuscar("");
            setOpen(true);
          }}
        >
          <Search className="mr-2 h-4 w-4" />Buscar
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Seleccionar {titulo}</DialogTitle>
            <DialogDescription>
              Buscá y seleccioná un cliente registrado.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label={`Buscar ${entidad} en listado`}
            placeholder={entidad === "cliente"
              ? "Buscar por nombre o apellido..."
              : "Buscar por n?mero o fecha..."}
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
          />
          <div className="max-h-96 overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{titulo}</TableHead>
                  <TableHead className="sticky right-0 bg-background">
                    Acción
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {todos && (
                  <TableRow>
                    <TableCell>{todosTexto}</TableCell>
                    <TableCell className="sticky right-0 bg-background">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disabled}
                        onClick={() => elegir("")}
                      >
                        {todosTexto}
                      </Button>
                    </TableCell>
                  </TableRow>
                )}
                {resultados.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.nombre}</TableCell>
                    <TableCell className="sticky right-0 bg-background">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Elegir ${entidad} ${c.nombre}`}
                        disabled={disabled}
                        onClick={() => elegir(c.id)}
                      >
                        Elegir
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!resultados.length && (
                  <TableRow>
                    <TableCell colSpan={2}>
                      No se encontraron clientes que coincidan con la búsqueda.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
