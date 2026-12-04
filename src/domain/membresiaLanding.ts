// Fechas civiles de Argentina; importes expresados en centavos.
export function fechaArgentina(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function cotizarAlta(mensualCentavos: number, fecha: string) {
  if (!Number.isSafeInteger(mensualCentavos) || mensualCentavos <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error("Cotización inválida");
  const [year, month, day] = fecha.split("-").map(Number);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > days) throw new Error("Fecha inválida");
  const dias = days - day + 1;
  return { desde: fecha, hasta: `${fecha.slice(0, 7)}-${days}`, dias, diasMes: days, importeCentavos: Math.round(mensualCentavos * dias / days) };
}

export type EstadoMembresiaLanding = "pendiente_activacion" | "al_dia" | "pendiente" | "en_gracia" | "suspendida" | "restriccion_administrativa";

export function estadoDemo(fecha: string, activada: boolean, pagada: boolean, activo = true): EstadoMembresiaLanding {
  if (!activo) return "restriccion_administrativa";
  if (!activada) return "pendiente_activacion";
  if (pagada) return "al_dia";
  const day = Number(fecha.slice(8));
  return day <= 10 ? "pendiente" : day <= 13 ? "en_gracia" : "suspendida";
}

export const etiquetasMembresia: Record<EstadoMembresiaLanding, string> = {
  pendiente_activacion: "Pendiente de primer pago", al_dia: "Al día", pendiente: "Pendiente de pago",
  en_gracia: "En período de gracia", suspendida: "Gestión suspendida", restriccion_administrativa: "Restricción administrativa",
};
