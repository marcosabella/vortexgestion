import { useState } from "react";
import { RemitoClienteBuscador } from "@/components/remitos/RemitoClienteBuscador";
import { useProductos } from "@/hooks/useProductos";
import { Link, useNavigate } from "react-router-dom";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { useRemitos } from "@/hooks/useRemitos";
import type { RemitoES, RemitosESDatos } from "@/types/remitos";

const alicuotas = [0, 2.5, 5, 10.5, 21, 27];
const lineaSchema = z.object({
  id: z.string().uuid(),
  producto_id: z.string().nullable(),
  concepto: z.string().trim().min(1, "Ingresá el concepto").max(500),
  cantidad: z.coerce.number().positive().max(9999999999.999).multipleOf(0.001),
  precio_neto: z.coerce.number().min(0).max(999999999999).multipleOf(0.01),
  iva: z.coerce.number().refine((n) => alicuotas.includes(n), "IVA inválido"),
});
const schema = z.object({
  cliente_id: z.string().uuid("Seleccioná un cliente"),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  observaciones: z.string(),
  items: z.array(lineaSchema).min(1, "Agregá al menos un concepto"),
});
type Linea = z.infer<typeof lineaSchema>;
const nuevaLinea = (): Linea => ({
  id: crypto.randomUUID(),
  producto_id: null,
  concepto: "",
  cantidad: 1,
  precio_neto: 0,
  iva: 21,
});
const dinero = (n: number) =>
  n.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const fechaHoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${
    String(d.getDate()).padStart(2, "0")
  }`;
};
const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const mensaje = (e: unknown) =>
  e instanceof Error ? e.message : "No se pudo completar la operación";
type Props = {
  datos: RemitosESDatos;
  api: ReturnType<typeof useRemitos>;
  puede: (a: "crear" | "editar" | "eliminar" | "facturar") => boolean;
  remito?: RemitoES;
};

export function RemitoFormulario({ datos, api, puede, remito }: Props) {
  const navigate = useNavigate();
  const [version] = useState(remito?.version);
  const [error, setError] = useState("");
  const [productoOpen, setProductoOpen] = useState(false);
  const catalogo = useProductos({
    cargarListado: productoOpen,
    notificarExito: false,
  });
  const [buscarProducto, setBuscarProducto] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [quitar, setQuitar] = useState<string | null>(null);
  const originales = datos.items.filter((i) => i.remito_id === remito?.id);
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: remito
      ? { ...remito, items: originales }
      : { cliente_id: "", fecha: fechaHoy(), observaciones: "", items: [] },
  });
  const draft = useForm<Linea>({
    resolver: zodResolver(lineaSchema),
    defaultValues: nuevaLinea(),
  });
  const { fields, append, update, remove } = useFieldArray({
    control: form.control,
    name: "items",
    keyName: "formKey",
  });
  const items = form.watch("items");
  const clienteId = form.watch("cliente_id");
  const productoId = draft.watch("producto_id");
  const producto = datos.productos.find((p) => p.id === productoId);
  const bloqueado = api.pending || form.formState.isSubmitting;
  const clienteFijo = originales.some((i) => i.venta_id);
  const limpiar = () => {
    draft.reset(nuevaLinea());
    setEditando(null);
  };
  const agregar = draft.handleSubmit((linea) => {
    if (editando) {
      const index = items.findIndex((i) => i.id === editando);
      if (
        index < 0 || originales.some((i) => i.id === editando && i.venta_id)
      ) return;
      update(index, linea);
    } else append(linea);
    form.clearErrors("items");
    limpiar();
  });
  if (!puede(remito ? "editar" : "crear")) {
    return <p>No tenés permiso para esta operación.</p>;
  }
  return (
    <>
      <h1 className="text-3xl font-bold">
        {remito ? `Editar remito #${remito.numero}` : "Nuevo remito"}
      </h1>
      <form
        className="space-y-5"
        onSubmit={form.handleSubmit(async (valores) => {
          setError("");
          if (draft.getValues("concepto").trim() || editando) {
            setError(
              "Agregá el concepto a la grilla o cancelá su carga antes de guardar el remito.",
            );
            return;
          }
          try {
            const id = await api.run({
              accion: remito ? "guardar" : "crear",
              datos: {
                ...valores,
                tipo: remito?.tipo || "salida",
                id: remito?.id,
                version,
              },
            });
            navigate(`/remitos/${id}`);
          } catch (e) {
            setError(mensaje(e));
          }
        })}
      >
        <fieldset disabled={bloqueado} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(10.5rem,0.85fr)_minmax(10.5rem,0.85fr)_minmax(22rem,2.3fr)]">
            <div className="space-y-2">
              <Label htmlFor="remito-fecha">Fecha</Label>
              <Input
                id="remito-fecha"
                type="date"
                {...form.register("fecha")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="remito-numero">Número de Remito</Label>
              <Input
                id="remito-numero"
                value={remito ? String(remito.numero).padStart(8, "0") : ""}
                placeholder="Automático"
                readOnly
                className="bg-muted font-mono"
              />
            </div>
            <div className="space-y-2 md:col-span-2 xl:col-span-1">
              <Label htmlFor="remito-cliente">Cliente</Label>
              <input type="hidden" {...form.register("cliente_id")} />
              <RemitoClienteBuscador
                id="remito-cliente"
                clientes={datos.clientes}
                value={clienteId}
                disabled={bloqueado || clienteFijo}
                onChange={(id) =>
                  form.setValue("cliente_id", id, {
                    shouldValidate: true,
                    shouldDirty: true,
                  })}
              />
            </div>
          </div>
          <Card className="bg-muted">
            <CardHeader>
              <CardTitle className="text-lg">Conceptos del remito</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border bg-background p-4">
                <div className="mb-3 text-sm font-medium">
                  {editando ? "Editar concepto" : "Concepto del remito"}
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-[minmax(14rem,1fr)_6rem_9rem_6rem_17rem] xl:items-start">
                  <div className="col-span-2 md:col-span-4 xl:col-span-1">
                    <Label htmlFor="remito-concepto">
                      Producto / Descripción
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="remito-concepto"
                        placeholder="Buscar producto o ingresar concepto manual..."
                        {...draft.register("concepto", {
                          onChange: () => draft.setValue("producto_id", null),
                        })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void agregar();
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Buscar producto"
                        onClick={() => {
                          setBuscarProducto("");
                          setProductoOpen(true);
                        }}
                      >
                        <Search className="h-4 w-4" />
                      </Button>
                    </div>
                    {producto && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Código: {producto.codigo}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="remito-cantidad">Cant.</Label>
                    <Input
                      id="remito-cantidad"
                      type="number"
                      min="0.001"
                      step="0.001"
                      {...draft.register("cantidad")}
                    />
                  </div>
                  <div>
                    <Label htmlFor="remito-precio">Precio sin IVA</Label>
                    <Input
                      id="remito-precio"
                      type="number"
                      min="0"
                      step="0.01"
                      {...draft.register("precio_neto")}
                    />
                  </div>
                  <div>
                    <Label htmlFor="remito-iva">IVA %</Label>
                    <select
                      id="remito-iva"
                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                      {...draft.register("iva")}
                    >
                      {alicuotas.map((n) => (
                        <option key={n} value={n}>{n}%</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2 flex items-end gap-2 md:col-span-2 xl:col-span-1 xl:pt-5">
                    <Button
                      type="button"
                      variant="new"
                      className="w-24 px-2"
                      onClick={() => void agregar()}
                    >
                      {!editando && <Plus className="h-4 w-4" />}
                      {editando ? "Actualizar" : "Agregar"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-24 px-2"
                      onClick={limpiar}
                    >
                      Limpiar
                    </Button>
                  </div>
                </div>
                {Object.keys(draft.formState.errors).length > 0 && (
                  <p role="alert" className="mt-2 text-sm text-destructive">
                    Revisá la descripción, cantidad positiva, precio sin IVA
                    mayor o igual a cero (hasta dos decimales) y alícuota.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Concepto</TableHead>
                    <TableHead>Cantidad</TableHead>
                    <TableHead>Precio sin IVA</TableHead>
                    <TableHead>IVA %</TableHead>
                    <TableHead>Subtotal neto</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="sticky right-0 bg-background">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fields.map((f, index) => {
                    const i = items[index];
                    const facturado = originales.find((o) => o.id === i.id)
                      ?.venta_id;
                    return (
                      <TableRow key={f.formKey}>
                        <TableCell>{i.concepto}</TableCell>
                        <TableCell>{i.cantidad}</TableCell>
                        <TableCell>{dinero(Number(i.precio_neto))}</TableCell>
                        <TableCell>{i.iva}%</TableCell>
                        <TableCell>
                          {dinero(i.cantidad * i.precio_neto)}
                        </TableCell>
                        <TableCell>
                          {facturado ? "Facturado" : "Pendiente"}
                        </TableCell>
                        <TableCell className="sticky right-0 bg-background">
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={`Editar concepto ${index + 1}`}
                              disabled={Boolean(facturado)}
                              title={facturado
                                ? "El concepto facturado conserva sus datos"
                                : "Editar concepto"}
                              onClick={() => {
                                setEditando(i.id);
                                draft.reset(i);
                                document.getElementById("remito-concepto")
                                  ?.focus();
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              aria-label={`Quitar concepto ${index + 1}`}
                              disabled={Boolean(facturado)}
                              onClick={() => setQuitar(i.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!fields.length && (
                    <TableRow>
                      <TableCell colSpan={7}>
                        Agregá conceptos para incorporarlos al remito.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <div>
            <Label htmlFor="remito-obs">Observaciones</Label>
            <Input id="remito-obs" {...form.register("observaciones")} />
          </div>
        </fieldset>
        {Object.keys(form.formState.errors).length > 0 && (
          <p role="alert" className="text-destructive">
            Revisá el cliente, la fecha y agregá al menos un concepto a la
            grilla.
          </p>
        )}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={bloqueado}>
            {bloqueado ? "Guardando…" : "Guardar remito"}
          </Button>
          <Button asChild variant="outline" disabled={bloqueado}>
            <Link to="/remitos">Cancelar</Link>
          </Button>
        </div>
      </form>
      <Dialog open={productoOpen} onOpenChange={setProductoOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Seleccionar Producto</DialogTitle>
            <DialogDescription>
              Elegí un producto y completá el concepto antes de agregarlo a la
              grilla.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Buscar producto en listado"
            placeholder="Buscar por código o descripción..."
            value={buscarProducto}
            onChange={(e) => setBuscarProducto(e.target.value)}
          />
          {catalogo.isLoading && (
            <p role="status">Cargando precios de productos...</p>
          )}
          {catalogo.error && (
            <p role="alert" className="text-sm text-destructive">
              No se pudieron cargar los precios. Volvé a abrir el buscador para
              reintentar.
            </p>
          )}
          <div className="max-h-96 overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Descripción</TableHead>
                  <TableHead>IVA %</TableHead>
                  <TableHead className="sticky right-0 bg-background">
                    Acción
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {datos.productos.filter((p) =>
                  normalizar(`${p.codigo} ${p.nombre}`).includes(
                    normalizar(buscarProducto),
                  )
                ).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.codigo}</TableCell>
                    <TableCell>{p.nombre}</TableCell>
                    <TableCell>{p.iva}%</TableCell>
                    <TableCell className="sticky right-0 bg-background">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={bloqueado || catalogo.isLoading ||
                          Boolean(catalogo.error) ||
                          !catalogo.productos.some((producto) =>
                            producto.id === p.id
                          )}
                        aria-label={`Elegir producto ${p.codigo}`}
                        onClick={() => {
                          const producto = catalogo.productos.find((producto) =>
                            producto.id === p.id
                          );
                          if (!producto) return;
                          const iva = Number(producto.porcentaje_iva);
                          draft.setValue("producto_id", p.id);
                          draft.setValue("concepto", p.nombre);
                          draft.setValue("iva", iva);
                          draft.setValue(
                            "precio_neto",
                            Number(
                              (Number(producto.precio_venta) / (1 + iva / 100))
                                .toFixed(2),
                            ),
                          );
                          setProductoOpen(false);
                        }}
                      >
                        Elegir
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!datos.productos.some((p) =>
                  normalizar(`${p.codigo} ${p.nombre}`).includes(
                    normalizar(buscarProducto),
                  )
                ) && (
                  <TableRow>
                    <TableCell colSpan={4}>
                      No se encontraron productos que coincidan con la búsqueda.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={Boolean(quitar)}
        onOpenChange={(o) => {
          if (!o) setQuitar(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Quitar concepto</AlertDialogTitle>
            <AlertDialogDescription>
              Se quitará de la grilla. El cambio se registrará al guardar el
              remito.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={bloqueado}
              onClick={() => {
                const index = items.findIndex((i) => i.id === quitar);
                if (
                  index >= 0 &&
                  !originales.some((i) => i.id === quitar && i.venta_id)
                ) {
                  remove(index);
                  if (editando === quitar) limpiar();
                }
                setQuitar(null);
              }}
            >
              Quitar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
