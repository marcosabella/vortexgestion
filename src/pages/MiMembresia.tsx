import { ModuleHelp } from '@/components/ModuleHelp';
import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { esDemoRegistro, registroLandingHabilitado } from "@/config/registroLanding";
import { cotizarAlta, estadoDemo, etiquetasMembresia, fechaArgentina } from "@/domain/membresiaLanding";
import { llamarMembresia, useMembresiaLanding, type PeriodoLanding } from "@/hooks/useMembresiaLanding";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const money = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(n);
type Demo = { nombre: string; mensual: number; alta: string; activada: boolean; pagados: string[]; intentos: string[] };
function Shell({ children, demo = false }: { children: React.ReactNode; demo?: boolean }) {
  const { signOut } = useAuth();
  return <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8"><header className="flex flex-wrap items-center justify-between gap-3"><Link className="font-semibold" to="/">VORTEX</Link><div className="flex items-center gap-2"><ModuleHelp />{!demo && <Button variant="outline" onClick={() => void signOut()}>Cerrar sesión</Button>}</div></header><h1 className="text-3xl font-semibold">Mi membresía</h1>{children}<p className="text-sm text-muted-foreground">¿Necesitás ayuda? <a className="underline" href="mailto:ms_abella@hotmail.com">ms_abella@hotmail.com</a></p></main>;
}
function Periodos({ rows, busy, pagar, verificar }: { rows: PeriodoLanding[]; busy: boolean; pagar: (p: PeriodoLanding) => void; verificar: (p: PeriodoLanding) => void }) {
  return <Card><CardContent className="p-0"><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Período</TableHead><TableHead>Cobertura</TableHead><TableHead>Vencimiento</TableHead><TableHead>Importe</TableHead><TableHead>Estado</TableHead><TableHead className="sticky right-0 bg-background text-right">Acciones</TableHead></TableRow></TableHeader><TableBody>{rows.map(p => <TableRow key={p.id}><TableCell className="whitespace-nowrap font-medium">{p.periodo.slice(0, 7)}{p.tipo === "alta" ? " · Alta" : ""}</TableCell><TableCell className="whitespace-nowrap">{p.desde} al {p.hasta}</TableCell><TableCell>{p.vencimiento}</TableCell><TableCell className="whitespace-nowrap">{money(Number(p.importe))}</TableCell><TableCell>{p.estado}</TableCell><TableCell className="sticky right-0 bg-background"><div className="flex justify-end gap-2">{!["aprobado", "reembolsado", "contracargo"].includes(p.estado) && <><Button size="sm" variant="outline" disabled={busy} onClick={() => pagar(p)}>Pagar</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => verificar(p)}>Verificar pago</Button></>}</div></TableCell></TableRow>)}</TableBody></Table></div></CardContent></Card>;
}

function MembresiaReal() {
  const { user, isLoading } = useAuth();
  const query = useMembresiaLanding();
  const client = useQueryClient();
  const [id, setId] = useState(() => localStorage.getItem("selectedComercioId") || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const membresias = query.data?.membresias || [];
  const m = membresias.find(x => x.comercio_id === id) || membresias[0];
  useEffect(() => { if (m?.estado === "al_dia") void client.invalidateQueries({ queryKey: ["comercio"] }); }, [m?.estado, client]);
  if (isLoading) return <Shell><p>Cargando sesión...</p></Shell>;
  if (!user) return <Navigate to="/login" replace state={{ from: { pathname: "/mi-membresia" } }} />;
  async function operar(p: PeriodoLanding, action: "checkout" | "conciliar") {
    if (!m) return;
    setBusy(true); setMessage("");
    try {
      const result = await llamarMembresia<{ checkoutUrl?: string; estado?: string }>({ action, comercioId: m.comercio_id, periodoId: p.id });
      if (result.checkoutUrl) {
        const destino = new URL(result.checkoutUrl);
        if (destino.protocol !== "https:" || !["www.mercadopago.com.ar", "www.mercadopago.com"].includes(destino.hostname)) throw new Error("Dirección de pago no válida");
        window.location.assign(destino.href);
      } else setMessage(result.estado === "aprobado" ? "Pago confirmado. Tu membresía se actualizó." : "El pago todavía no está aprobado. Podés volver a verificarlo.");
      await query.refetch();
    } catch (e) { setMessage(e instanceof Error ? e.message : "No se pudo procesar la operación"); }
    finally { setBusy(false); }
  }
  return <Shell>
    {query.isLoading && <p>Cargando membresía...</p>}
    {query.error && <div role="alert"><p>{query.error.message}</p><Button onClick={() => void query.refetch()}>Reintentar</Button></div>}
    {!query.isLoading && !query.error && !m && <p>Tu comercio no tiene una membresía automática de la landing. La administración de tu membresía continúa por el circuito habitual.</p>}
    {m && <><Label htmlFor="membresia-comercio">Comercio</Label><select id="membresia-comercio" value={m.comercio_id} onChange={e => setId(e.target.value)} className="h-11 w-full rounded border bg-background px-3">{membresias.map(x => <option key={x.comercio_id} value={x.comercio_id}>{x.comercio.nombre_comercio}</option>)}</select>
      <Card><CardHeader><CardTitle>{etiquetasMembresia[m.estado]}</CardTitle></CardHeader><CardContent className="space-y-3"><p>Membresía mensual: <strong>{money(Number(m.mensual))}</strong></p><p>Pagá del 1 al 10. Gracia hasta el 13 inclusive; suspensión operativa desde el día 14 a las 00:00, horario de Argentina.</p>{m.prorroga_hasta && <p>Prórroga administrativa hasta {m.prorroga_hasta}.</p>}{["pendiente_activacion", "suspendida", "restriccion_administrativa"].includes(m.estado) ? <p>Conservás este acceso para regularizar y contactar a soporte. El pago no levanta restricciones administrativas.</p> : <Button asChild><Link to="/inicio" onClick={() => { localStorage.setItem("selectedComercioId", m.comercio_id); window.dispatchEvent(new Event("comercio-activo-cambio")); }}>Volver a mi gestión</Link></Button>}</CardContent></Card>
      {message && <p role="status" className="rounded-md border p-4">{message}</p>}
      <Periodos rows={m.periodos} busy={busy} pagar={p => void operar(p, "checkout")} verificar={p => void operar(p, "conciliar")} />
      <p className="text-sm text-muted-foreground">El retorno de Mercado Pago no confirma por sí solo el pago. Usá Verificar pago si la acreditación todavía no aparece. El historial de pagos no reemplaza el comprobante fiscal.</p>
    </>}
  </Shell>;
}

function MembresiaDemo() {
  const [demo, setDemo] = useState<Demo | null>(() => { try { return JSON.parse(sessionStorage.getItem("vortex-demo-membresia") || "null"); } catch { return null; } });
  const [hoy, setHoy] = useState(fechaArgentina());
  const [checkout, setCheckout] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  if (!demo) return <Shell demo><p>No hay un alta de demostración.</p><Button asChild><Link to="/registro-comercio?demo=1">Probar el registro</Link></Button></Shell>;
  const rows: PeriodoLanding[] = [];
  const month = new Date(`${demo.alta.slice(0, 7)}-01T12:00:00Z`);
  for (let n = 0; n < 36; n++) {
    const periodo = month.toISOString().slice(0, 10);
    if (periodo.slice(0, 7) > hoy.slice(0, 7) || (!demo.activada && n > 0)) break;
    const inicial = n === 0;
    const quote = cotizarAlta(Math.round(demo.mensual * 100), inicial ? demo.alta : periodo);
    rows.push({ id: periodo, periodo, desde: quote.desde, hasta: quote.hasta, vencimiento: inicial ? demo.alta : `${periodo.slice(0, 7)}-10`, tipo: inicial ? "alta" : "mensual", mensual: demo.mensual, importe: quote.importeCentavos / 100, estado: demo.pagados.includes(periodo) ? "aprobado" : "pendiente", aprobado_el: null });
    month.setUTCMonth(month.getUTCMonth() + 1);
  }
  const deudaVieja = rows.some(p => p.estado !== "aprobado" && p.periodo.slice(0, 7) < hoy.slice(0, 7));
  const estado = demo.activada && deudaVieja ? "suspendida" : estadoDemo(hoy, demo.activada, rows.every(p => p.estado === "aprobado"));
  const save = (next: Demo) => { setDemo(next); sessionStorage.setItem("vortex-demo-membresia", JSON.stringify(next)); };
  function resultado(status: string) {
    if (!checkout || !demo) return;
    save({ ...demo, activada: demo.activada || status === "aprobado", pagados: status === "aprobado" ? Array.from(new Set([...demo.pagados, checkout])) : demo.pagados, intentos: [...demo.intentos, `${checkout}: ${status}`] });
    setMessage(status === "aprobado" ? "Pago simulado aprobado. Se actualizó la membresía." : status === "procesando" ? "Pago simulado pendiente. El comercio no se activa hasta la aprobación." : "Pago simulado rechazado. Podés reintentar."); setCheckout(null);
  }
  return <Shell demo><p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-950">Demo local: los pagos, el padrón y los recordatorios son simulados. No se llama a Mercado Pago ni se modifica Supabase.</p>
    <Card><CardHeader><CardTitle>{demo.nombre} · {etiquetasMembresia[estado]}</CardTitle></CardHeader><CardContent className="space-y-4"><p>{money(demo.mensual)} mensuales. Pago del 1 al 10; gracia hasta el 13; suspensión desde el 14.</p><div><Label htmlFor="demo-fecha">Fecha de simulación (podés avanzar al próximo mes)</Label><Input id="demo-fecha" type="date" min={demo.alta} value={hoy} onChange={e => { if (e.target.value) setHoy(e.target.value); }} /></div><p>Acceso operativo: <strong>{["al_dia", "pendiente", "en_gracia"].includes(estado) ? "Habilitado en la simulación" : "Bloqueado en la simulación"}</strong>. Mi membresía permanece accesible.</p><p className="text-sm">Avisos previstos: días 1, 7, 10, 11, 13 y 14. Después de pagar se dejan de enviar.</p></CardContent></Card>
    {message && <p role="status" className="rounded-md border p-4">{message}</p>}
    {checkout && <Card><CardHeader><CardTitle>Checkout simulado</CardTitle></CardHeader><CardContent className="space-y-4"><p>Período {checkout.slice(0, 7)} · {money(rows.find(p => p.id === checkout)?.importe || 0)}. Receptor previsto: ms_abella@hotmail.com.</p><div className="flex flex-wrap gap-2"><Button onClick={() => resultado("aprobado")}>Simular aprobación</Button><Button variant="outline" onClick={() => resultado("procesando")}>Simular pendiente</Button><Button variant="outline" onClick={() => resultado("rechazado")}>Simular rechazo</Button><Button variant="outline" onClick={() => setCheckout(null)}>Cancelar</Button></div></CardContent></Card>}
    <Periodos rows={[...rows].reverse()} busy={false} pagar={p => setCheckout(p.id)} verificar={p => { setCheckout(p.id); setMessage("Elegí el resultado de la consulta simulada."); }} />
    {demo.intentos.length > 0 && <Card><CardHeader><CardTitle>Historial simulado</CardTitle></CardHeader><CardContent><ul className="space-y-2">{demo.intentos.map((x, i) => <li key={i}>{x}</li>)}</ul></CardContent></Card>}
    <Button asChild variant="outline"><Link to="/registro-comercio?demo=1">Volver al registro de demostración</Link></Button>
  </Shell>;
}

export default function MiMembresia() {
  if (esDemoRegistro()) return <MembresiaDemo />;
  if (!registroLandingHabilitado) return <Shell><p>La membresía automática todavía no está habilitada.</p>{import.meta.env.DEV && <Button asChild><Link to="/registro-comercio?demo=1">Probar demostración local</Link></Button>}</Shell>;
  return <MembresiaReal />;
}
