import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { registroLandingHabilitado } from "@/config/registroLanding";

export function LandingRegistration() {
  if (!registroLandingHabilitado && !import.meta.env.DEV) return null;
  return <Button asChild size="lg" className="bg-cyan-400 text-slate-950 hover:bg-cyan-300"><Link to={registroLandingHabilitado ? "/registro-comercio" : "/registro-comercio?demo=1"}>Registrarse</Link></Button>;
}
