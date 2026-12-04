import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useMembresiaLanding } from "@/hooks/useMembresiaLanding";
import { registroLandingHabilitado } from "@/config/registroLanding";
import { Button } from "@/components/ui/button";

export function LandingMembershipGate({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const query = useMembresiaLanding();
  if (!registroLandingHabilitado || !user) return <>{children}</>;
  if (query.isLoading) return <p className="p-8">Comprobando membresía...</p>;
  if (query.error) return <div className="space-y-4 p-8" role="alert"><p>No se pudo comprobar la membresía.</p><Button onClick={() => void query.refetch()}>Reintentar</Button><Button asChild variant="outline"><a href="/mi-membresia">Mi membresía</a></Button><Button variant="outline" onClick={() => void signOut()}>Cerrar sesión</Button></div>;
  const selected = localStorage.getItem("selectedComercioId");
  const rows = query.data?.membresias || [];
  const actual = rows.find(m => m.comercio_id === selected) || (!selected && rows.length === 1 ? rows[0] : undefined);
  if (actual && ["pendiente_activacion", "suspendida", "restriccion_administrativa"].includes(actual.estado)) return <Navigate to="/mi-membresia" replace />;
  return <>{children}</>;
}
