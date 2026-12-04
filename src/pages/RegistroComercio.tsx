import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { esDemoRegistro, registroLandingHabilitado } from "@/config/registroLanding";
import { cotizarAlta, fechaArgentina } from "@/domain/membresiaLanding";
import { llamarMembresia, type PlanLanding } from "@/hooks/useMembresiaLanding";
import type { DatosArca } from "@/hooks/useConsultarArca";
import { validateCUIT } from "@/utils/validations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const money = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(n);
const demoPlan: PlanLanding = { id: "gestion", nombre: "Vortex Gestión", mensual: 80000, modulos: [] };
const vacio = { cuit: "", nombre_comercio: "", situacion_afip: "", calle: "", numero: "", codigo_postal: "", localidad: "", provincia: "", telefono: "" };

export default function RegistroComercio() {
  const demo = esDemoRegistro();
  const { user, isLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const [cuentaDemo, setCuentaDemo] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [datos, setDatos] = useState(vacio);
  const [consultado, setConsultado] = useState("");
  const [planId, setPlanId] = useState("gestion");
  const [acepta, setAcepta] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const verificado = demo ? cuentaDemo : Boolean(user?.email_confirmed_at);
  const planes = useQuery({ queryKey: ["planes-landing", user?.id], enabled: !demo && registroLandingHabilitado && verificado, retry: false, queryFn: () => llamarMembresia<{ planes: PlanLanding[] }>({ action: "planes" }) });
  const opciones = demo ? [demoPlan] : planes.data?.planes || [];
  const plan = opciones.find(p => p.id === planId) || opciones[0];
  const quote = plan ? cotizarAlta(Math.round(plan.mensual * 100), fechaArgentina()) : null;

  async function cuenta(event: FormEvent) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      if (demo) { setCuentaDemo(true); return; }
      const { error: signupError } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/registro-comercio` } });
      if (signupError) throw signupError;
      setEnviado(true); setPassword("");
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo crear la cuenta"); }
    finally { setBusy(false); }
  }
  async function consultar() {
    setError(""); setBusy(true); const cuit = datos.cuit.replace(/\D/g, ""); setConsultado("");
    try {
      if (!validateCUIT(cuit)) throw new Error("Ingresá un CUIT válido de 11 dígitos.");
      let padron: DatosArca;
      if (demo) padron = { nombre: "COMERCIO", apellido: "DE DEMOSTRACIÓN", razonSocial: "COMERCIO DE DEMOSTRACIÓN", tipoPersona: "juridica", situacionAfip: "Responsable Inscripto", domicilioFiscal: { calle: "Calle de ejemplo", numero: "123", localidad: "Jovita", provincia: "Córdoba", codigoPostal: "6127" } };
      else {
        const { data, error: arcaError } = await supabase.functions.invoke("consultar-padron-afip", { body: { cuit, registroLanding: true } });
        if (arcaError || !data?.success) throw new Error(data?.error || "No se pudo consultar ARCA. Conservamos tus datos para que reintentes.");
        padron = data.data;
      }
      const d = padron.domicilioFiscal;
      setDatos(current => ({ ...current, cuit, nombre_comercio: padron.razonSocial || [padron.nombre, padron.apellido].filter(Boolean).join(" "), situacion_afip: padron.situacionAfip, calle: d?.calle || "", numero: String(d?.numero || ""), localidad: d?.localidad || "", provincia: d?.provincia || "", codigo_postal: d?.codigoPostal || "" }));
      setConsultado(cuit);
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo consultar el padrón"); }
    finally { setBusy(false); }
  }
  async function registrar(event: FormEvent) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      if (!acepta || !consultado || consultado !== datos.cuit.replace(/\D/g, "") || !plan) throw new Error("Consultá el padrón y aceptá las condiciones para continuar.");
      if (demo) {
        sessionStorage.setItem("vortex-demo-membresia", JSON.stringify({ nombre: datos.nombre_comercio, mensual: plan.mensual, alta: fechaArgentina(), activada: false, pagados: [], intentos: [] }));
        navigate("/mi-membresia?demo=1");
      } else {
        const result = await llamarMembresia<{ comercioId: string }>({ action: "registrar", plan: plan.id, datos: { ...datos, acepta: "2026-12-04" } });
        localStorage.setItem("selectedComercioId", result.comercioId);
        navigate("/mi-membresia");
      }
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo registrar el comercio"); }
    finally { setBusy(false); }
  }
  if (!demo && !registroLandingHabilitado) return <main className="mx-auto max-w-2xl space-y-5 p-6"><h1 className="text-2xl font-semibold">Registro de comercios</h1><p>El registro online todavía no está habilitado.</p>{import.meta.env.DEV && <Button asChild><Link to="/registro-comercio?demo=1">Probar demostración local</Link></Button>}<Button asChild variant="outline"><Link to="/">Volver a Vortex</Link></Button></main>;
  if (!demo && isLoading) return <p className="p-8">Cargando sesión...</p>;
  return <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
    <header className="flex flex-wrap items-center justify-between gap-3"><Link to="/" className="font-semibold">VORTEX</Link><Button asChild variant="outline"><Link to="/">Volver a la landing</Link></Button></header>
    {demo && <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-950">Demostración local. ARCA y pagos son simulados. No se crean comercios ni se envían correos reales. Usá datos de ejemplo.</p>}
    <h1 className="text-3xl font-semibold">Registrá tu comercio</h1>
    {error && <p role="alert" className="rounded border border-destructive p-4 text-destructive">{error}</p>}
    {!verificado ? <Card><CardHeader><CardTitle>Creá y verificá tu cuenta</CardTitle></CardHeader><CardContent>
      {enviado || user ? <div className="space-y-4"><p>Revisá tu correo y abrí el enlace de confirmación para continuar. Si ya tenés cuenta, ingresá con ella.</p><Button asChild><Link to="/login" state={{ from: { pathname: "/registro-comercio" } }}>Ingresar</Link></Button><Button variant="outline" onClick={() => void signOut()}>Cambiar cuenta</Button></div> : <form onSubmit={cuenta} className="space-y-4">
        <div><Label htmlFor="registro-email">Correo del responsable</Label><Input id="registro-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
        <div><Label htmlFor="registro-password">Contraseña (mínimo 12 caracteres)</Label><Input id="registro-password" type="password" autoComplete="new-password" required minLength={12} value={password} onChange={e => setPassword(e.target.value)} /></div>
        <Button disabled={busy}>{busy ? "Procesando..." : demo ? "Simular cuenta verificada" : "Crear cuenta y enviar verificación"}</Button>
        <p className="text-sm"><Link className="underline" to="/login" state={{ from: { pathname: "/registro-comercio" } }}>Ya tengo cuenta</Link></p>
      </form>}
    </CardContent></Card> : <form onSubmit={registrar} className="space-y-6">
      <Card><CardHeader><CardTitle>Datos del comercio desde ARCA</CardTitle></CardHeader><CardContent className="space-y-4">
        <Label htmlFor="registro-cuit">CUIT</Label><div className="flex flex-wrap gap-2"><Input id="registro-cuit" className="min-w-0 flex-1" inputMode="numeric" maxLength={13} value={datos.cuit} onChange={e => { setDatos({ ...datos, cuit: e.target.value }); setConsultado(""); }} placeholder={demo ? "Ejemplo: 30-54576667-8" : "Ingresá tu CUIT"} /><Button type="button" onClick={() => void consultar()} disabled={busy}>{busy ? "Consultando..." : demo ? "Simular consulta ARCA" : "Consultar ARCA"}</Button></div>
        <p className="text-sm text-muted-foreground">La consulta sólo completa datos de padrón. La facturación de tu comercio requiere tu propia configuración fiscal.</p>
        {consultado && <div className="grid gap-4 sm:grid-cols-2">{Object.entries({ nombre_comercio: "Nombre o razón social", situacion_afip: "Condición fiscal", calle: "Calle", numero: "Número", codigo_postal: "Código postal", localidad: "Localidad", provincia: "Provincia", telefono: "Teléfono" }).map(([key, label]) => <div key={key}><Label htmlFor={`alta-${key}`}>{label}</Label><Input id={`alta-${key}`} required readOnly={key === "nombre_comercio" || key === "situacion_afip"} value={datos[key as keyof typeof datos]} onChange={e => setDatos({ ...datos, [key]: e.target.value })} /></div>)}</div>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Plan y primer pago</CardTitle></CardHeader><CardContent className="space-y-4">
        {planes.error && <p role="alert">{planes.error.message}</p>}
        <Label htmlFor="alta-plan">Plan disponible</Label><select id="alta-plan" className="h-11 w-full rounded border bg-background px-3" value={plan?.id || ""} onChange={e => setPlanId(e.target.value)}>{opciones.map(p => <option key={p.id} value={p.id}>{p.nombre} · {money(p.mensual)} mensuales</option>)}</select>
        {quote && <div className="rounded-md bg-muted p-4"><p>Primer período: {quote.desde} al {quote.hasta} ({quote.dias} de {quote.diasMes} días).</p><p className="mt-2 text-2xl font-semibold">{money(quote.importeCentavos / 100)}</p><p className="mt-2 text-sm">Cotización orientativa de hoy. El importe definitivo se muestra antes de pagar.</p></div>}
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" required checked={acepta} onChange={e => setAcepta(e.target.checked)} /><span className="text-sm leading-6">Acepto las <Link to="/terminos" target="_blank" className="underline">condiciones de Vortex</Link> y la <Link to="/privacidad" target="_blank" className="underline">política de privacidad</Link>. El primer pago es proporcional; luego se abona el mes completo del 1 al 10. Hay gracia hasta el día 13 inclusive y suspensión operativa desde el 14. Podré ingresar a Mi membresía para pagar. Esta modalidad corresponde únicamente al registro desde la landing.</span></label>
        <Button disabled={busy || !consultado || !plan || !acepta}>{busy ? "Registrando..." : "Registrar y continuar al pago"}</Button>
      </CardContent></Card>
    </form>}
  </main>;
}
