import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { registroLandingHabilitado } from "@/config/registroLanding";

export function LandingRegistration() {
  if (!registroLandingHabilitado && !import.meta.env.DEV) return null;
  return <section id="registrar-comercio" className="border-b border-slate-200 bg-cyan-950 py-16 text-white"><div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8"><div className="max-w-2xl"><h2 className="text-3xl font-semibold">Empezá a gestionar tu comercio</h2><p className="mt-4 leading-7 text-cyan-100">Completá tus datos desde el padrón de ARCA y aboná el primer mes proporcional. Después, gestioná tus pagos desde Mi membresía.</p>{!registroLandingHabilitado && <p className="mt-3 text-sm text-amber-200">Vista local de la propuesta. El registro público y los cobros reales todavía están deshabilitados.</p>}</div><Button asChild size="lg" className="self-start bg-white text-cyan-950 hover:bg-cyan-100"><Link to={registroLandingHabilitado ? "/registro-comercio" : "/registro-comercio?demo=1"}>{registroLandingHabilitado ? "Registrar mi comercio" : "Probar registro y membresía"}</Link></Button></div></section>;
}
