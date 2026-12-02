import { useState } from "react";
import { mostrarEnMayusculas } from "@/utils/textoPresentacion";
import { RemitoFormulario } from "@/components/remitos/RemitoFormulario";
import { RemitoDetalleModal } from "@/components/remitos/RemitoDetalleModal";
import { RemitoClienteBuscador } from "@/components/remitos/RemitoClienteBuscador";
import {
  Link,
  Route,
  Routes,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useRemitos } from "@/hooks/useRemitos";
import { useAccesoComercio } from "@/hooks/useUsuariosComercio";
import { tienePermiso } from "@/config/usuariosPermisos";
import { useComercioParametrizacion } from "@/hooks/useComercioParametrizacion";
import type { RemitoES, RemitoESItem, RemitosESDatos } from "@/types/remitos";

const dinero = (n: number) =>
  n.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const errorTexto = (e: unknown) =>
  e instanceof Error ? e.message : "No se pudo completar la operación";
const selectClass = "h-10 rounded-md border bg-background px-3 text-sm";
const sticky = "sticky right-0 bg-background";
export default function Remitos() {
  const api = useRemitos();
  const acceso = useAccesoComercio();
  if (api.isLoading || acceso.isLoading) {
    return <div className="p-6">Cargando remitos…</div>;
  }
  if (!tienePermiso(acceso.data, "remitos")) {
    return (
      <div className="p-6">No tenés permiso para consultar Remitos E/S.</div>
    );
  }
  if (api.error) {
    return (
      <div className="p-6" role="alert">
        {errorTexto(api.error)}{" "}
        <Button variant="outline" onClick={() => void api.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }
  if (!api.data) return <div className="p-6">Seleccioná un comercio.</div>;
  const props = {
    api,
    datos: api.data,
    puede: (accion: "crear" | "editar" | "eliminar" | "facturar") =>
      tienePermiso(acceso.data, "remitos", accion),
  };
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <Routes>
        <Route index element={<RemitosListado {...props} />} />
        <Route
          path="nuevo"
          element={
            <RemitoFormulario key={`${api.comercioId}-nuevo`} {...props} />
          }
        />
        <Route path=":id/editar" element={<RemitoEdicion {...props} />} />
        <Route
          path="facturar"
          element={<RemitosFacturar key={api.comercioId} {...props} />}
        />
        <Route path=":id" element={<RemitosListado {...props} />} />
      </Routes>
    </div>
  );
}
type Props = {
  api: ReturnType<typeof useRemitos>;
  datos: RemitosESDatos;
  puede: (accion: "crear" | "editar" | "eliminar" | "facturar") => boolean;
};
function Estado({ items }: { items: RemitoESItem[] }) {
  const facturados = items.filter((i) => i.venta_id).length;
  return (
    <span>
      {facturados === 0
        ? "Pendiente"
        : facturados === items.length
        ? "Facturado"
        : "Parcialmente facturado"}
    </span>
  );
}
function RemitosListado({ datos, api, puede }: Props) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const detalleId = id || params.get("detalle");
  const cerrarDetalle = () => {
    if (id) {
      navigate("/remitos", { replace: true });
      return;
    }
    const next = new URLSearchParams(params);
    next.delete("detalle");
    setParams(next, { replace: true });
  };
  const [cliente, setCliente] = useState("");
  const [estado, setEstado] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [buscar, setBuscar] = useState("");
  const [borrar, setBorrar] = useState<RemitoES | null>(null);
  const [error, setError] = useState("");
  const filtrados = datos.remitos.filter((r) => {
    const items = datos.items.filter((i) => i.remito_id === r.id);
    const facturados = items.filter((i) => i.venta_id).length;
    const texto = [
      r.numero,
      datos.clientes.find((c) => c.id === r.cliente_id)?.nombre,
      r.observaciones,
      ...items.map((i) => `${i.concepto} ${i.numero_venta || ""}`),
    ].join(" ").toLowerCase();
    return (!cliente || r.cliente_id === cliente) &&
      (!desde || r.fecha >= desde) &&
      (!hasta || r.fecha <= hasta) && texto.includes(buscar.toLowerCase()) &&
      (!estado ||
        (estado === "pendiente"
          ? facturados < items.length
          : estado === "facturado"
          ? facturados === items.length
          : facturados > 0 && facturados < items.length));
  });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Remitos E/S</h1>
          <p className="text-muted-foreground">
            Precios sin IVA. Seguimiento por concepto.
          </p>
        </div>
        <div className="flex gap-2">
          {puede("facturar") && (
            <Button asChild variant="outline">
              <Link to="/remitos/facturar">Pasar a facturación</Link>
            </Button>
          )}
          {puede("crear") && (
            <Button asChild>
              <Link to="/remitos/nuevo">
                <Plus className="mr-2 h-4 w-4" />Nuevo remito
              </Link>
            </Button>
          )}
        </div>
      </div>
      <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <Label htmlFor="remitos-buscar">Remito / concepto / venta</Label>
          <Input
            id="remitos-buscar"
            aria-label="Buscar remito, concepto o venta"
            placeholder="Remito, concepto o venta"
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="remitos-cliente">Cliente</Label>
          <RemitoClienteBuscador
            id="remitos-cliente"
            clientes={datos.clientes}
            value={cliente}
            onChange={setCliente}
            todos
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="remitos-estado">Estado</Label>
          <select
            id="remitos-estado"
            aria-label="Estado"
            className={selectClass + " w-full"}
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
          >
            <option value="">Todos los estados</option>
            <option value="pendiente">Con pendientes</option>
            <option value="parcial">Parcialmente facturados</option>
            <option value="facturado">Facturados</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="remito-desde">Desde</Label>
          <Input
            id="remito-desde"
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="remito-hasta">Hasta</Label>
          <Input
            id="remito-hasta"
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </div>
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-px whitespace-nowrap">Fecha</TableHead>
                <TableHead
                  className="w-px whitespace-nowrap px-2"
                  title="Número de remito"
                >
                  N° Comp.
                </TableHead>
                <TableHead className="w-full min-w-[220px]">Cliente</TableHead>
                <TableHead className="w-px whitespace-nowrap px-2">
                  Estado
                </TableHead>
                <TableHead
                  className="w-px whitespace-nowrap px-2"
                  title="Total sin IVA"
                >
                  Total
                </TableHead>
                <TableHead className={`${sticky} w-px whitespace-nowrap px-2`}>
                  Acciones
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map((r) => {
                const items = datos.items.filter((i) => i.remito_id === r.id);
                return (
                  <TableRow key={r.id}>
                    <TableCell className="w-px whitespace-nowrap">
                      {r.fecha.split("-").reverse().join("/")}
                    </TableCell>
                    <TableCell className="w-px whitespace-nowrap px-2 font-medium">
                      #{r.numero}
                    </TableCell>
                    <TableCell className="w-full min-w-[220px] max-w-0">
                      <div
                        className="truncate"
                        title={mostrarEnMayusculas(
                          datos.clientes.find((c) => c.id === r.cliente_id)
                            ?.nombre,
                        )}
                      >
                        {mostrarEnMayusculas(
                          datos.clientes.find((c) => c.id === r.cliente_id)
                            ?.nombre,
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="w-px whitespace-nowrap px-2">
                      <Estado items={items} />
                    </TableCell>
                    <TableCell className="w-px whitespace-nowrap px-2 font-semibold">
                      {dinero(
                        items.reduce(
                          (s, i) => s + i.cantidad * i.precio_neto,
                          0,
                        ),
                      )}
                    </TableCell>
                    <TableCell
                      className={`${sticky} w-px whitespace-nowrap px-2`}
                    >
                      <div className="flex space-x-2">
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          title="Ver detalle"
                        >
                          <Link
                            aria-label={`Ver remito ${r.numero}`}
                            to={`?${new URLSearchParams({
                              ...Object.fromEntries(params),
                              detalle: r.id,
                            })}`}
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                        {puede("editar") && (
                          <Button
                            asChild
                            variant="outline"
                            size="sm"
                            title="Editar"
                          >
                            <Link
                              aria-label={`Editar remito ${r.numero}`}
                              to={`/remitos/${r.id}/editar`}
                            >
                              <Pencil className="h-4 w-4" />
                            </Link>
                          </Button>
                        )}
                        {puede("eliminar") && (
                          <Button
                            variant="destructive"
                            size="sm"
                            aria-label={`Eliminar remito ${r.numero}`}
                            title={items.some((i) => i.venta_id)
                              ? "No se puede eliminar: contiene conceptos facturados"
                              : "Eliminar"}
                            disabled={api.pending ||
                              items.some((i) => i.venta_id)}
                            onClick={() => {
                              setError("");
                              setBorrar(r);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {!filtrados.length && (
                <TableRow>
                  <TableCell colSpan={6}>
                    No hay remitos para los filtros seleccionados.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <RemitoDetalleModal
        id={detalleId}
        datos={datos}
        puede={puede}
        onCerrar={cerrarDetalle}
      />
      <AlertDialog
        open={Boolean(borrar)}
        onOpenChange={(o) => {
          if (!o && !api.pending) setBorrar(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Eliminar remito #{borrar?.numero}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se retirará del listado y conservará su historial. Los remitos con
              conceptos facturados no pueden eliminarse.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={api.pending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={api.pending}
              onClick={async (e) => {
                e.preventDefault();
                if (!borrar) return;
                try {
                  await api.run({
                    accion: "eliminar",
                    datos: { id: borrar.id, version: borrar.version },
                  });
                  setBorrar(null);
                } catch (err) {
                  setError(errorTexto(err));
                  setBorrar(null);
                }
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
function RemitoEdicion(props: Props) {
  const { id } = useParams();
  const remito = props.datos.remitos.find((r) => r.id === id);
  return remito
    ? (
      <RemitoFormulario
        key={`${props.api.comercioId}-${id}`}
        {...props}
        remito={remito}
      />
    )
    : (
      <p>
        Remito no disponible. <Link to="/remitos">Volver</Link>
      </p>
    );
}
function RemitosFacturar({ datos, api, puede }: Props) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [cliente, setCliente] = useState(params.get("cliente") || "");
  const [remitoFiltro, setRemitoFiltro] = useState(params.get("remito") || "");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [buscar, setBuscar] = useState("");
  const [seleccion, setSeleccion] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      (params.get("seleccion") || "").split(",").filter(Boolean).map((s) => {
        const [id, version] = s.split(":");
        return [id, Number(version)];
      }),
    )
  );
  const { data: parametros } = useComercioParametrizacion();
  const acceso = useAccesoComercio();
  const puedeVender = puede("facturar") &&
    tienePermiso(acceso.data, "ventas", "crear") && parametros.modulos.ventas;
  const pendientes = datos.items.filter((i) =>
    !i.venta_id && datos.remitos.some((r) =>
      r.id === i.remito_id && r.cliente_id === cliente &&
      (!remitoFiltro || r.id === remitoFiltro) &&
      (!desde || r.fecha >= desde) && (!hasta || r.fecha <= hasta)
    ) && i.concepto.toLowerCase().includes(buscar.toLowerCase())
  );
  const elegidos = datos.items.filter((i) =>
    Object.prototype.hasOwnProperty.call(seleccion, i.id)
  );
  const desactualizado = Object.keys(seleccion).length !== elegidos.length ||
    elegidos.some((i) =>
      i.venta_id ||
      datos.remitos.find((r) => r.id === i.remito_id)?.version !==
        seleccion[i.id]
    );
  const totalNeto = elegidos.reduce(
    (s, i) => s + Math.round(i.cantidad * i.precio_neto * 100) / 100,
    0,
  );
  const todos = pendientes.length > 0 &&
    pendientes.every((i) =>
      Object.prototype.hasOwnProperty.call(seleccion, i.id)
    );
  return (
    <>
      <h1 className="text-3xl font-bold">Facturación de Remitos</h1>
      {!puedeVender && (
        <p role="alert">
          Requiere Remitos E/S → Facturar y Ventas → Crear, con Ventas
          habilitado.
        </p>
      )}
      <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <Label htmlFor="facturar-cliente">Cliente</Label>
          <RemitoClienteBuscador
            id="facturar-cliente"
            clientes={datos.clientes}
            value={cliente}
            onChange={(id) => {
              setCliente(id);
              setSeleccion({});
              setRemitoFiltro("");
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="facturar-remito">Remito</Label>
          <RemitoClienteBuscador
            id="facturar-remito"
            entidad="remito"
            clientes={datos.remitos.filter((r) => r.cliente_id === cliente).map(
              (r) => ({ id: r.id, nombre: "#" + r.numero + " - " + r.fecha }),
            )}
            value={remitoFiltro}
            onChange={setRemitoFiltro}
            disabled={!cliente}
            todos
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="facturar-desde">Desde</Label>
          <Input
            id="facturar-desde"
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="facturar-hasta">Hasta</Label>
          <Input
            id="facturar-hasta"
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="facturar-buscar">Concepto</Label>
          <Input
            id="facturar-buscar"
            aria-label="Buscar concepto"
            placeholder="Buscar concepto"
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
          />
        </div>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    aria-label="Seleccionar todos los conceptos visibles"
                    disabled={!puedeVender || !pendientes.length}
                    checked={todos}
                    onChange={(e) =>
                      setSeleccion((prev) => {
                        const next = { ...prev };
                        pendientes.forEach((i) => {
                          if (e.target.checked) {
                            next[i.id] = datos.remitos.find((r) =>
                              r.id === i.remito_id
                            )!.version;
                          } else delete next[i.id];
                        });
                        return next;
                      })}
                  />
                </TableHead>
                <TableHead>Remito / fecha</TableHead>
                <TableHead>Concepto</TableHead>
                <TableHead>Cantidad</TableHead>
                <TableHead>Precio sin IVA</TableHead>
                <TableHead>IVA %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pendientes.map((i) => {
                const r = datos.remitos.find((r) => r.id === i.remito_id)!;
                return (
                  <TableRow key={i.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        aria-label={"Seleccionar " + i.concepto +
                          " del remito " + r.numero}
                        disabled={!puedeVender}
                        checked={Object.prototype.hasOwnProperty.call(
                          seleccion,
                          i.id,
                        )}
                        onChange={(e) =>
                          setSeleccion((prev) => {
                            const next = { ...prev };
                            if (e.target.checked) next[i.id] = r.version;
                            else delete next[i.id];
                            return next;
                          })}
                      />
                    </TableCell>
                    <TableCell>
                      #{r.numero} - {r.fecha.split("-").reverse().join("/")}
                    </TableCell>
                    <TableCell>{i.concepto}</TableCell>
                    <TableCell>{i.cantidad}</TableCell>
                    <TableCell>
                      {dinero(i.precio_neto)}
                    </TableCell>
                    <TableCell>{i.iva}%</TableCell>
                  </TableRow>
                );
              })}
              {!pendientes.length && (
                <TableRow>
                  <TableCell colSpan={6}>
                    {cliente
                      ? "No hay conceptos pendientes para estos filtros."
                      : "Seleccioná un cliente."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="font-semibold">
        {elegidos.length} conceptos seleccionados · Total sin IVA:{" "}
        {dinero(totalNeto)}
      </p>
      <p className="text-sm text-muted-foreground">
        La selección incluye conceptos ocultos por los filtros. Todavía no se
        registró ninguna venta.
      </p>
      {desactualizado && (
        <p role="alert" className="text-destructive">
          Cambió un remito seleccionado. Limpiá la selección y revisá los
          pendientes.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!puedeVender || !elegidos.length || desactualizado}
          onClick={() => {
            const origen = elegidos.map((i) => i.id + ":" + seleccion[i.id])
              .join(",");
            navigate(
              "/ventas/nueva?" +
                new URLSearchParams({
                  remitos: origen,
                  comercio: api.comercioId!,
                }),
            );
          }}
        >
          Facturar
        </Button>
        <Button variant="outline" onClick={() => setSeleccion({})}>
          Limpiar selección
        </Button>
        <Button asChild variant="outline">
          <Link to="/remitos">Volver</Link>
        </Button>
      </div>
    </>
  );
}
