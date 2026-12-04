// No habilitar en producción hasta validar y autorizar la publicación del backend.
export const registroLandingHabilitado = import.meta.env.VITE_LANDING_REGISTRO_ENABLED === "true";
export const esDemoRegistro = () => import.meta.env.DEV && new URLSearchParams(window.location.search).get("demo") === "1";
