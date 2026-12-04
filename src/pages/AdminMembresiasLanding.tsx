import { FormEvent, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Pencil, Eye } from "lucide-react";
import { useIsAppAdmin } from "@/hooks/useAdminComercios";
import { llamarMembresia, type MembresiaLanding } from "@/hooks/useMembresiaLanding";
import { registroLandingHabilitado } from "@/config/registroLanding";
import { etiquetasMembresia } from "@/domain/membresiaLanding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function AdminMembresiasLanding({ editar = false }: { editar?: boolean }) {
  const admin = useIsAppAdmin();
  const { comercioId } = useParams();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["admin-membresias-landing"], enabled: admin.data === true && registroLandingHabilitado, retry: false, queryFn: () => llamarMembresia<{ membresias: MembresiaLanding[] }>({ action: "admin_listar" }) });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (admin.isLoading) return <p className="p-6">Verificando acceso...</p>;
  if (!admin.data) return <Navigate to="/" replace />;
  const m = query.data?.membresias.find(x => x.comercio_id === comercioId);
  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      await llamarMembresia({ action: "admin_ajustar", comercioId, mensual: Number(form.get("mensual")), prorroga: String(form.get("prorroga") || ""), motivo: String(form.get("motivo")) });
      await query.refetch(); navigate("/admin/membresias-landing");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo guardar"); }
    finally { setBusy(false); }
  }
  async function regularizar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      await llamarMembresia({ action: "admin_regularizar", periodoId: String(form.get("periodo")), medio: String(form.get("medio")), motivo: String(form.get("motivo")) });
      await query.refetch();
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo regularizar"); }
    finally { setBusy(false); }
  }
  return <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6"><header className="flex flex-wrap justify-between gap-3"><h1 className="text-2xl font-semibold">{editar ? "Ajustar membresía de alta landing" : "Membresías de altas desde la landing"}</h1><Button asChild variant="outline"><Link to={editar ? "/admin/membresias-landing" : "/admin"}>Volver</Link></Button></header>
    <p className="text-sm text-muted-foreground">Las altas administrativas y los comercios anteriores conservan su circuito habitual. Un cambio de importe se aplica sólo a períodos todavía no emitidos; no modifica deudas existentes. La suspensión manual del comercio tiene prioridad.</p>
    {!registroLandingHabilitado && <p>La contratación automática está deshabilitada. La demostración del registro está disponible desde la landing local.</p>}
    {(error || query.error) && <p role="alert" className="text-destructive">{error || query.error?.message}</p>}
    {query.isLoading && registroLandingHabilitado && <p>Cargando...</p>}
    {editar && m ? <Card><CardContent className="pt-6"><form onSubmit={guardar} className="max-w-xl space-y-4"><h2 className="text-lg font-semibold">{m.comercio.nombre_comercio}</h2><div><Label htmlFor="ajuste-mensual">Importe mensual final (ARS)</Label><Input id="ajuste-mensual" name="mensual" type="number" min="0.01" step="0.01" defaultValue={m.mensual} required /></div><div><Label htmlFor="ajuste-prorroga">Prórroga hasta (vacío: sin prórroga)</Label><Input id="ajuste-prorroga" name="prorroga" type="date" defaultValue={m.prorroga_hasta || ""} /></div><div><Label htmlFor="ajuste-motivo">Motivo obligatorio</Label><Input id="ajuste-motivo" name="motivo" required minLength={5} maxLength={500} /></div><Button disabled={busy}>{busy ? "Guardando..." : "Guardar ajuste"}</Button></form></CardContent></Card> : !editar && <Card><CardContent className="p-0"><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Comercio</TableHead><TableHead>Origen</TableHead><TableHead>Mensual</TableHead><TableHead>Estado</TableHead><TableHead>Prórroga</TableHead><TableHead className="sticky right-0 bg-background text-right">Acciones</TableHead></TableRow></TableHeader><TableBody>{query.data?.membresias.map(x => <TableRow key={x.comercio_id}><TableCell>{x.comercio.nombre_comercio}</TableCell><TableCell>Landing</TableCell><TableCell>{Number(x.mensual).toLocaleString("es-AR", { style: "currency", currency: "ARS" })}</TableCell><TableCell>{etiquetasMembresia[x.estado]}</TableCell><TableCell>{x.prorroga_hasta || "—"}</TableCell><TableCell className="sticky right-0 bg-background"><div className="flex justify-end gap-2"><Button asChild size="sm" variant="outline"><Link to={`/admin/comercios/${x.comercio_id}/editar`} aria-label={`Ver comercio ${x.comercio.nombre_comercio}`}><Eye className="h-4 w-4" /></Link></Button><Button asChild size="sm" variant="outline"><Link to={`/admin/membresias-landing/${x.comercio_id}/editar`} aria-label={`Ajustar membresía de ${x.comercio.nombre_comercio}`}><Pencil className="h-4 w-4" /></Link></Button></div></TableCell></TableRow>)}{!query.data?.membresias.length && <TableRow><TableCell colSpan={6} className="py-8 text-center">Sin altas de la landing para mostrar.</TableCell></TableRow>}</TableBody></Table></div></CardContent></Card>}
    {editar && m && <Card><CardContent className="space-y-4 pt-6"><h2 className="text-lg font-semibold">Pago por otro medio o bonificación</h2><p className="text-sm text-muted-foreground">Esta acción marca un período como regularizado y conserva el motivo en el historial. No ejecuta un cobro ni una transferencia. Un pago en procesamiento requiere conciliación previa.</p><form onSubmit={regularizar} className="max-w-xl space-y-4"><div><Label htmlFor="regularizar-periodo">Período pendiente</Label><select id="regularizar-periodo" name="periodo" required className="h-11 w-full rounded border bg-background px-3">{m.periodos.filter(p => p.estado !== "aprobado").map(p => <option key={p.id} value={p.id}>{p.periodo.slice(0, 7)} · ARS {p.importe} · {p.estado}</option>)}</select></div><div><Label htmlFor="regularizar-medio">Concepto</Label><select id="regularizar-medio" name="medio" className="h-11 w-full rounded border bg-background px-3"><option value="transferencia">Transferencia recibida</option><option value="efectivo">Efectivo recibido</option><option value="bonificacion">Bonificación del período</option></select></div><div><Label htmlFor="regularizar-motivo">Motivo o referencia del pago</Label><Input id="regularizar-motivo" name="motivo" required minLength={5} maxLength={500} /></div><Button disabled={busy || !m.periodos.some(p => p.estado !== "aprobado")}>{busy ? "Guardando..." : "Registrar regularización"}</Button></form></CardContent></Card>}
  </div>;
}
