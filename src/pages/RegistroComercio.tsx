import { FormEvent, useState, type ReactNode } from "react";
import { Building2, CalendarDays, Check, ChevronDown, CreditCard, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Smartphone, Store } from "lucide-react";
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
const inputStyle = "h-12 rounded-lg border-slate-200 bg-slate-50 text-base text-slate-950 placeholder:text-slate-400 focus-visible:ring-cyan-600";
const cardStyle = "overflow-hidden rounded-2xl border-white/10 bg-white text-slate-950 shadow-xl shadow-black/10";

function RegistrationFrame({ children, step = 0, demo = false }: { children: ReactNode; step?: number; demo?: boolean }) {
  return <div className="min-h-screen bg-slate-950 text-white" style={{ backgroundImage: "radial-gradient(ellipse at top right, rgba(8,145,178,0.16), transparent 55%)" }}>
    <header className="border-b border-white/10">
      <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3"><img src="/logo.png" alt="" className="h-10 w-10 rounded-md object-contain" /><span className="text-lg font-semibold tracking-wide">VORTEX <span className="hidden font-normal text-slate-300 sm:inline">GESTIÓN</span></span></Link>
        <Button asChild variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"><Link to="/">Volver al inicio</Link></Button>
      </div>
    </header>
    <main className="mx-auto grid max-w-7xl items-start gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12 lg:px-8 lg:py-12">
      <aside className="order-2 lg:order-none lg:sticky lg:top-8">
        <div className="relative isolate overflow-hidden rounded-3xl border border-white/15 bg-cyan-950">
          <img src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1200&q=80" alt="Atención en un comercio" width={1200} height={1600} className="absolute inset-0 h-full w-full object-cover object-center" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-cyan-950/80 to-slate-950/25" />
          <div className="relative flex min-h-72 flex-col justify-between gap-12 p-6 sm:min-h-96 sm:p-8 lg:min-h-[620px] lg:p-10">
            <div className="flex items-center gap-2 text-sm font-medium text-cyan-100"><Store aria-hidden="true" className="h-5 w-5" />Un Vortex para tu negocio</div>
            <div>
              <h1 className="max-w-sm text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">Tu comercio,<br />en marcha.</h1>
              <p className="mt-5 max-w-sm text-base leading-7 text-slate-200 sm:text-lg">Ventas, stock, clientes y caja. Todo conectado en el mismo lugar.</p>
              <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 border-t border-white/20 pt-5 text-sm text-cyan-100"><span className="inline-flex items-center gap-2"><ShieldCheck aria-hidden="true" className="h-4 w-4" />Accesos por usuario</span><span className="inline-flex items-center gap-2"><Smartphone aria-hidden="true" className="h-4 w-4" />Desde tu celular</span></div>
            </div>
          </div>
        </div>
        <div className="mt-5 hidden items-start gap-3 px-2 text-sm leading-6 text-slate-400 lg:flex"><CalendarDays aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-cyan-300" /><p>Administrá tu membresía, consultá su estado y gestioná tus pagos desde un único espacio dentro de Vortex.</p></div>
      </aside>
      <div className="order-1 min-w-0 space-y-6 lg:order-none">
        <div><p className="text-sm font-semibold uppercase tracking-wide text-cyan-300">Registro de comercio</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Registrá tu comercio y comenzá a operar con Vortex.</h2><p className="mt-4 leading-7 text-slate-300">Creá tu cuenta y completá los datos de tu comercio para acceder a una plataforma que integra ventas, stock, clientes y administración en un solo lugar.</p></div>
        <ol aria-label="Etapas del registro" className="grid grid-cols-3 gap-2">
          {["Tu cuenta", "Tu comercio", "Membresía"].map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined} className={`flex min-w-0 flex-col items-center gap-2 rounded-lg border px-2 py-3 text-center text-sm sm:flex-row sm:gap-3 sm:px-3 sm:text-left ${index === step ? "border-cyan-300/50 bg-cyan-300/10 text-cyan-100" : "border-white/10 text-slate-400"}`}><span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${index <= step ? "bg-cyan-300 text-slate-950" : "border border-slate-600 text-slate-400"}`}>{index < step ? <Check className="h-4 w-4" /> : index + 1}</span><span>{label}</span></li>)}
        </ol>
        {demo && <p role="status" className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm leading-6 text-amber-100">Demostración local. El padrón y los pagos son simulados; no se crean comercios ni se envían correos reales. Usá datos de ejemplo.</p>}
        {children}
        <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-slate-400">¿Necesitás asistencia?<a href="mailto:ms_abella@hotmail.com" className="rounded text-cyan-200 underline underline-offset-4 hover:text-white">Contactanos</a></p>
      </div>
    </main>
  </div>;
}

export default function RegistroComercio() {
  const demo = esDemoRegistro();
  const { user, isLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const [cuentaDemo, setCuentaDemo] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
  if (!demo && !registroLandingHabilitado) return <RegistrationFrame><Card className={cardStyle}><CardHeader><CardTitle>Muy pronto vas a poder registrarte</CardTitle></CardHeader><CardContent className="space-y-5"><p className="leading-7 text-slate-600">El registro online todavía no está habilitado. Podés contactarnos para conocer Vortex y preparar el alta de tu negocio.</p>{import.meta.env.DEV && <Button asChild className="bg-cyan-700 text-white hover:bg-cyan-800"><Link to="/registro-comercio?demo=1">Probar demostración local</Link></Button>}<Button asChild variant="outline" className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"><Link to="/#contacto">Solicitar información</Link></Button></CardContent></Card></RegistrationFrame>;
  if (!demo && isLoading) return <RegistrationFrame><p role="status" className="p-6 text-cyan-100">Cargando sesión...</p></RegistrationFrame>;
  return <RegistrationFrame demo={demo} step={!verificado ? 0 : consultado ? 2 : 1}>
    {error && <p role="alert" className="rounded-lg border border-red-300/40 bg-red-950/50 p-4 leading-6 text-red-100">{error}</p>}
    {!verificado ? <Card className={cardStyle}>
      <CardHeader className="px-6 pb-5 pt-6 sm:px-8 sm:pt-8">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700"><Mail aria-hidden="true" className="h-5 w-5" /></div>
        <CardTitle className="text-2xl">{enviado || (!demo && user) ? "Revisá tu correo" : "Creá tu cuenta"}</CardTitle>
        <p className="pt-2 leading-7 text-slate-600">Tu correo será el acceso a tu comercio. Después completaremos los datos del negocio con tu CUIT.</p>
      </CardHeader>
      <CardContent className="px-6 pb-6 sm:px-8 sm:pb-8">
        {enviado || (!demo && user) ? <div className="space-y-5"><p className="rounded-lg border border-cyan-100 bg-cyan-50 p-4 leading-7 text-cyan-950">Abrí el enlace de confirmación que te enviamos para continuar. Si ya tenés una cuenta, ingresá con ella.</p><div className="flex flex-wrap gap-3"><Button asChild className="bg-cyan-700 text-white hover:bg-cyan-800"><Link to="/login" state={{ from: { pathname: "/registro-comercio" } }}>Ingresar</Link></Button><Button variant="outline" className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50" onClick={() => void signOut()}>Cambiar cuenta</Button></div></div> : <form onSubmit={cuenta} className="space-y-5">
          <div className="space-y-2"><Label htmlFor="registro-email" className="text-slate-700">Correo del responsable</Label><div className="relative"><Mail aria-hidden="true" className="pointer-events-none absolute left-3.5 top-4 h-4 w-4 text-slate-400" /><Input id="registro-email" className={`${inputStyle} pl-10`} type="email" autoComplete="email" placeholder="nombre@tucomercio.com" required value={email} onChange={e => setEmail(e.target.value)} /></div><p className="text-sm leading-6 text-slate-500">Usá un correo al que puedas acceder para verificar tu cuenta.</p></div>
          <div className="space-y-2"><Label htmlFor="registro-password" className="text-slate-700">Contraseña</Label><div className="relative"><LockKeyhole aria-hidden="true" className="pointer-events-none absolute left-3.5 top-4 h-4 w-4 text-slate-400" /><Input id="registro-password" className={`${inputStyle} pl-10 pr-12`} type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Elegí una contraseña segura" aria-describedby="password-ayuda" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /><Button type="button" variant="ghost" size="icon" className="absolute right-1.5 top-1.5 h-9 w-9 text-slate-500 hover:bg-slate-100 hover:text-slate-950" aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></div><p id="password-ayuda" className="text-sm leading-6 text-slate-500">Usá al menos 8 caracteres.</p></div>
          <Button className="h-12 w-full rounded-lg bg-cyan-700 text-base text-white hover:bg-cyan-800" disabled={busy}>{busy ? "Procesando..." : demo ? "Simular cuenta verificada" : "Crear cuenta y enviar verificación"}</Button>
          <p className="flex items-start gap-2 text-sm leading-6 text-slate-500"><ShieldCheck aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-cyan-700" />En este paso creás tu acceso. El importe de la membresía se muestra antes de pagar.</p>
          <div className="border-t border-slate-100 pt-5 text-center text-sm text-slate-600">¿Ya usás Vortex? <Link className="font-semibold text-cyan-800 underline underline-offset-4 hover:text-cyan-600" to="/login" state={{ from: { pathname: "/registro-comercio" } }}>Ingresá a tu cuenta</Link></div>
        </form>}
      </CardContent>
    </Card> : <form onSubmit={registrar} className="space-y-6">
      <Card className={cardStyle}><CardHeader className="px-6 pb-5 pt-6 sm:px-8 sm:pt-8"><div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700"><Building2 aria-hidden="true" className="h-5 w-5" /></div><CardTitle className="text-2xl">Conozcamos tu comercio</CardTitle><p className="pt-2 leading-7 text-slate-600">Ingresá tu CUIT para completar la razón social, condición fiscal y domicilio desde el padrón de ARCA.</p></CardHeader><CardContent className="space-y-5 px-6 pb-6 sm:px-8 sm:pb-8">
        <div className="space-y-2"><Label htmlFor="registro-cuit" className="text-slate-700">CUIT del comercio</Label><div className="flex flex-col gap-3 sm:flex-row"><Input id="registro-cuit" className={`${inputStyle} min-w-0 flex-1`} inputMode="numeric" maxLength={13} value={datos.cuit} onChange={e => { setDatos({ ...datos, cuit: e.target.value }); setConsultado(""); }} placeholder={demo ? "Ejemplo: 30-54576667-8" : "Ingresá tu CUIT"} /><Button type="button" className="h-12 rounded-lg bg-cyan-700 text-white hover:bg-cyan-800" onClick={() => void consultar()} disabled={busy}>{busy ? "Consultando..." : demo ? "Simular consulta ARCA" : "Consultar ARCA"}</Button></div></div>
        {consultado && <><p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"><Check aria-hidden="true" className="h-4 w-4 shrink-0" />Datos obtenidos. Revisá el domicilio y completá tu teléfono.</p><div className="grid gap-5 sm:grid-cols-2">{Object.entries({ nombre_comercio: "Nombre o razón social", situacion_afip: "Condición fiscal", calle: "Calle", numero: "Número", codigo_postal: "Código postal", localidad: "Localidad", provincia: "Provincia", telefono: "Teléfono" }).map(([key, label]) => <div key={key} className={`space-y-2 ${key === "nombre_comercio" ? "sm:col-span-2" : ""}`}><Label htmlFor={`alta-${key}`} className="text-slate-700">{label}</Label><Input id={`alta-${key}`} className={`${inputStyle} read-only:bg-slate-100 read-only:text-slate-600`} required readOnly={key === "nombre_comercio" || key === "situacion_afip"} value={datos[key as keyof typeof datos]} onChange={e => setDatos({ ...datos, [key]: e.target.value })} /></div>)}</div></>}
        <p className="flex items-start gap-2 text-sm leading-6 text-slate-500"><ShieldCheck aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-cyan-700" />La consulta sólo completa datos de padrón. Para facturar, tu comercio necesitará su propia configuración fiscal.</p>
      </CardContent></Card>
      <Card className={cardStyle}><CardHeader className="px-6 pb-5 pt-6 sm:px-8 sm:pt-8"><div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700"><CreditCard aria-hidden="true" className="h-5 w-5" /></div><CardTitle className="text-2xl">Tu plan, desde el primer día</CardTitle><p className="pt-2 leading-7 text-slate-600">Empezá pagando los días que quedan del mes. Revisá el detalle antes de continuar.</p></CardHeader><CardContent className="space-y-5 px-6 pb-6 sm:px-8 sm:pb-8">
        {planes.error && <div role="alert" className="space-y-3 text-red-700"><p>{planes.error.message}</p><Button type="button" variant="outline" onClick={() => void planes.refetch()}>Reintentar</Button></div>}
        <div className="space-y-2"><Label htmlFor="alta-plan" className="text-slate-700">Plan disponible</Label><div className="relative"><select id="alta-plan" className={`${inputStyle} w-full appearance-none border px-3 pr-10 focus:outline-none focus:ring-2 focus:ring-cyan-600`} value={plan?.id || ""} onChange={e => setPlanId(e.target.value)}>{opciones.map(p => <option key={p.id} value={p.id}>{p.nombre} · {money(p.mensual)} mensuales</option>)}</select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-4 h-4 w-4 text-slate-500" /></div></div>
        {quote && <div className="rounded-xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-white p-5"><p className="text-sm font-semibold text-cyan-800">Tu primer pago proporcional</p><p className="mt-2 break-words text-3xl font-semibold tracking-tight text-slate-950">{money(quote.importeCentavos / 100)}</p><p className="mt-3 text-sm leading-6 text-slate-600">Del {quote.desde.split("-").reverse().join("/")} al {quote.hasta.split("-").reverse().join("/")} · {quote.dias} de {quote.diasMes} días del mes.</p><p className="mt-3 border-t border-cyan-100 pt-3 text-sm leading-6 text-slate-500">Cotización orientativa de hoy. El importe definitivo se muestra antes de pagar.</p></div>}
        <div className="space-y-2 border-y border-slate-100 py-4 text-sm leading-6 text-slate-600"><p><strong className="font-semibold text-slate-800">Renovación mensual:</strong> del 1 al 10, por el mes completo.</p><p><strong className="font-semibold text-slate-800">Período de gracia:</strong> hasta el día 13 inclusive. Desde el 14 se suspende la gestión; Mi membresía sigue disponible para pagar.</p></div>
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-cyan-700" required checked={acepta} onChange={e => setAcepta(e.target.checked)} /><span className="text-sm leading-6 text-slate-600">Acepto las <Link to="/terminos" target="_blank" rel="noopener noreferrer" className="text-cyan-800 underline underline-offset-4">condiciones de Vortex</Link>, la <Link to="/privacidad" target="_blank" rel="noopener noreferrer" className="text-cyan-800 underline underline-offset-4">política de privacidad</Link> y las condiciones de pago indicadas. Esta modalidad corresponde únicamente al registro desde la landing.</span></label>
        <Button className="h-auto min-h-12 w-full whitespace-normal rounded-lg bg-cyan-700 py-3 text-base text-white hover:bg-cyan-800" disabled={busy || !consultado || !plan || !acepta}>{busy ? "Registrando..." : "Registrar y continuar al pago"}</Button>
      </CardContent></Card>
    </form>}
  </RegistrationFrame>;
}
