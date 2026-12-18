import Restaurante from "@/pages/Restaurante";
import RestauranteTerminal from "@/pages/RestauranteTerminal";
import RestauranteCarta from "@/pages/RestauranteCarta";
import Utilidades from "@/pages/Utilidades";
import Transporte from "@/pages/Transporte";
import UsuariosComercio from "@/pages/UsuariosComercio";
import { AccesoUsuario } from "@/components/usuarios/AccesoUsuario";
import { utilidadesSecciones } from "@/config/utilidadesNavigation";
import { useRestauranteTerminalAcceso } from "@/hooks/useRestaurantePin";
import { RestauranteAcceso } from "@/components/restaurante/RestauranteAcceso";
import { useRestauranteAcceso } from "@/hooks/useRestauranteUsuarios";
import { restauranteSecciones } from "@/config/restauranteNavigation";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { ModuleHelp } from "@/components/ModuleHelp";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Bell, Building2, CalendarClock, LogOut } from "lucide-react";
import { useComercioParametrizacion } from "@/hooks/useComercioParametrizacion";
import { useNotificaciones } from "@/hooks/useNotificaciones";
import { useComercio } from "@/hooks/useComercio";
import type { Comercio as ComercioDatos } from "@/types/comercio";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ModuloSistema } from "@/config/parametrizacion";
import Index from "./pages/Index";
import RegistroComercio from "./pages/RegistroComercio";
import MiMembresia from "./pages/MiMembresia";
import AdminMembresiasLanding from "./pages/AdminMembresiasLanding";
import { LandingMembershipGate } from "@/components/landing/LandingMembershipGate";
import Login from "./pages/Login";
import Clientes from "./pages/Clientes";
import Proveedores from "./pages/Proveedores";
import Productos from "./pages/Productos";
import Ventas from "./pages/Ventas";
import Presupuestos from "./pages/Presupuestos";
import CuentaCorriente from "./pages/CuentaCorriente";
import Bancos from "./pages/Bancos";
import Tarjetas from "./pages/Tarjetas";
import Comercio from "./pages/Comercio";
import Afip from "./pages/Afip";
import Cheques from "./pages/Cheques";
import CajaDiaria from "./pages/CajaDiaria";
import NuevoCliente from "./pages/NuevoCliente";
import EditarCliente from "./pages/EditarCliente";
import NuevoProveedor from "./pages/NuevoProveedor";
import NuevoProducto from "./pages/NuevoProducto";
import ProductoCostos from "./pages/ProductoCostos";
import ProductoHistorial from "./pages/ProductoHistorial";
import ProductoCostoOperaciones from "./pages/ProductoCostoOperaciones";
import NuevaVenta from "./pages/NuevaVenta";
import Remitos from "./pages/Remitos";
import EditarVenta from "./pages/EditarVenta";
import NuevoPresupuesto from "./pages/NuevoPresupuesto";
import EditarPresupuesto from "./pages/EditarPresupuesto";
import NuevoMovimientoCuentaCorriente from "./pages/NuevoMovimientoCuentaCorriente";
import NuevoBanco from "./pages/NuevoBanco";
import NuevaTarjeta from "./pages/NuevaTarjeta";
import NuevoCheque from "./pages/NuevoCheque";
import AdminComercios, { AdminComercioEditar } from "./pages/AdminComercios";
import AdminComercioExterno from "./pages/AdminComercioExterno";
import AdminComercioParametrizacion from "./pages/AdminComercioParametrizacion";
import AdminNotificaciones from "./pages/AdminNotificaciones";
import AdminMigraciones from "./pages/AdminMigraciones";
import AdminBackups from "./pages/AdminBackups";
import AdminIncidentes from "./pages/AdminIncidentes";
import AdminConsultasLanding from "./pages/AdminConsultasLanding";
import AdminReferidos from "./pages/AdminReferidos";
import { ModalesComunicaciones } from "@/components/ModalesComunicaciones";
import { IncidentesMonitor } from "@/components/IncidentesMonitor";
import { crearCachesIncidentes } from "@/utils/incidentesQuery";
import Notificaciones from "./pages/Notificaciones";
import Seguridad from "./pages/Seguridad";
import PedidosOnline from "./pages/PedidosOnline";
import MercadoPago from "./pages/MercadoPago";
import Extintores from "./pages/Extintores";
import Taller from "./pages/Taller";
import Distribucion from "./pages/Distribucion";
import { distribucionSecciones } from "@/config/distribucionNavigation";
import TallerOrdenDetalle from "./pages/TallerOrdenDetalle";
import TallerFormulario from "./pages/TallerFormulario";
import OrdenesTrabajoExtintores from "./pages/OrdenesTrabajoExtintores";
import NotFound from "./pages/NotFound";
import ListadoClientes from "./pages/listados/ListadoClientes";
import ListadoProveedores from "./pages/listados/ListadoProveedores";
import ListadoProductos from "./pages/listados/ListadoProductos";
import ListadoVentas from "./pages/listados/ListadoVentas";
import ListadoCuentaCorriente from "./pages/listados/ListadoCuentaCorriente";
import ListadoCaja from "./pages/listados/ListadoCaja";
import GastosEgresos from "./pages/GastosEgresos";
import ListadoGastosEgresos from "./pages/listados/ListadoGastosEgresos";
import WhatsApp from "./pages/WhatsApp";
import TiendaOnline from "./pages/TiendaOnline";
import { DataDeletion, PrivacyPolicy, TermsOfService } from "./pages/Privacy";
import CampoEstablecimientos from "./pages/CampoEstablecimientos";
import CampoLotes from "./pages/CampoLotes";
import CampoOrdenes from "./pages/CampoOrdenes";
import CampoOrdenDetalle from "./pages/CampoOrdenDetalle";
import CampoOperarios from "./pages/CampoOperarios";
import CampoOperadores from "./pages/CampoOperadores";
import CampoMaquinarias from "./pages/CampoMaquinarias";
import CampoInsumos from "./pages/CampoInsumos";
import CampoTarifas from "./pages/CampoTarifas";
import CampoParteDetalle from "./pages/CampoParteDetalle";
import CampoPartesPendientes from "./pages/CampoPartesPendientes";
import CampoTelemetria from "./pages/CampoTelemetria";
import CampoTelemetriaDetalle from "./pages/CampoTelemetriaDetalle";
import Apicola from "./pages/Apicola";
import InicioOperativo from "./pages/InicioOperativo";
import Compras from "./pages/Compras";
import NuevaCompra from "./pages/NuevaCompra";
import EditarCompra from "./pages/EditarCompra";
import CuentaCorrienteProveedores from "./pages/CuentaCorrienteProveedores";
import CuentaCorrienteProveedorDetalle from "./pages/CuentaCorrienteProveedorDetalle";
import CuentaCorrienteClienteDetalle from "./pages/CuentaCorrienteClienteDetalle";

const queryClient = new QueryClient(crearCachesIncidentes());

function MembershipReminder({ comercio, onVisibilityChange }: { comercio: ComercioDatos | null; onVisibilityChange: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => onVisibilityChange(open), [open, onVisibilityChange]);
  const vencimiento = comercio?.membresia_vigente_hasta || null;

  useEffect(() => {
    if (!vencimiento) { setOpen(false); return; }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dueDate = new Date(`${vencimiento}T00:00:00`);
    const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / 86_400_000);
    setOpen(daysUntilDue >= 0 && daysUntilDue <= 5);
  }, [vencimiento]);

  if (!vencimiento) return null;
  const dueDate = new Date(`${vencimiento}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / 86_400_000);
  const remainingText = daysUntilDue === 0 ? "vence hoy" : daysUntilDue === 1 ? "vence mañana" : `vence en ${daysUntilDue} días`;

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent className="max-w-md">
      <DialogHeader>
        <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700"><CalendarClock className="h-6 w-6" /></div>
        <DialogTitle>Vencimiento de membresía próximo</DialogTitle>
        <DialogDescription className="pt-2 text-sm leading-6">
          La membresía de <b>{comercio?.nombre_comercio}</b> {remainingText}, el {dueDate.toLocaleDateString("es-AR")}. Comunicate con administración para registrar el pago y mantener el acceso habilitado.
        </DialogDescription>
      </DialogHeader>
      <Button type="button" onClick={() => setOpen(false)}>Entendido</Button>
    </DialogContent>
  </Dialog>;
}

function ParametrizedRoute({ modulo, children }: { modulo: ModuloSistema; children: JSX.Element }) {
  const { data: parametrizacion, isLoading } = useComercioParametrizacion();

  if (isLoading) {
    return <div className="p-8">Cargando...</div>;
  }

  if (!parametrizacion.modulos[modulo]) {
    return (
      <div className="container mx-auto p-8">
        <h1 className="text-2xl font-bold">Modulo no habilitado</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Este comercio no tiene habilitado el acceso a esta funcion.
        </p>
      </div>
    );
  }

  return children;
}

function AuthenticatedLayout() {
  const [membershipOpen, setMembershipOpen] = useState(false);
  const { session, isLoading, signOut, user } = useAuth();
  const { comercio, comerciosDisponibles, isLoading: comercioLoading, error: comercioError, refetch: recargarComercio, isFetching: comercioFetching, selectComercio } = useComercio();
  const client = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { noLeidas } = useNotificaciones();
  const { data: parametrizacion } = useComercioParametrizacion();
  const accesoRestaurante = useRestauranteAcceso(comercio?.id);
  const terminalAcceso = useRestauranteTerminalAcceso(comercio?.id, parametrizacion.modulos.restaurante);
  const puedeCambiarEmpleado = parametrizacion.modulos.restaurante
    && !terminalAcceso.isError && terminalAcceso.data?.comercio_id === comercio?.id && Boolean(comercio);
  const terminalSalon = accesoRestaurante.data?.solo_restaurante && !accesoRestaurante.data.admin
    && accesoRestaurante.data.permisos.length === 1 && accesoRestaurante.data.permisos[0] === "salon";
  const terminalCocina = accesoRestaurante.data?.solo_restaurante && !accesoRestaurante.data.admin
    && accesoRestaurante.data.permisos.length === 1 && accesoRestaurante.data.permisos[0] === "cocina";
  const terminalRepartidor = accesoRestaurante.data?.solo_restaurante && !accesoRestaurante.data.admin
    && accesoRestaurante.data.permisos.includes("envios") && accesoRestaurante.data.permisos.every(p => ["envios", "cobros"].includes(p));
  const terminalRestaurante = terminalCocina || terminalSalon || terminalRepartidor;
  const [selectingComercioId, setSelectingComercioId] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    const refreshComercio = () => client.invalidateQueries({ queryKey: ["comercio"] });
    const refreshOnVisible = () => { if (document.visibilityState === "visible") refreshComercio(); };
    refreshComercio();
    window.addEventListener("focus", refreshComercio);
    document.addEventListener("visibilitychange", refreshOnVisible);
    const timer = window.setInterval(refreshComercio, 15 * 60 * 1000);
    return () => { window.removeEventListener("focus", refreshComercio); document.removeEventListener("visibilitychange", refreshOnVisible); window.clearInterval(timer); };
  }, [client, session]);

  useEffect(() => {
    if (comercio) setSelectingComercioId(null);
  }, [comercio]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        Cargando sesion...
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (comercioLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        Cargando comercios...
      </div>
    );
  }

  if (comercioError && !comercio) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-4 text-center" role="alert">
          <h1 className="text-xl font-semibold">No se pudo cargar el comercio</h1>
          <p className="text-sm text-muted-foreground">{comercioError.message}</p>
          <div className="flex justify-center gap-2">
            <Button onClick={() => void recargarComercio()} disabled={comercioFetching}>
              {comercioFetching ? "Reintentando..." : "Reintentar"}
            </Button>
            <Button variant="outline" onClick={() => void signOut()}>Cerrar sesión</Button>
          </div>
        </div>
      </div>
    );
  }

  const seleccionRequerida = !comercio && comerciosDisponibles.length > 1;

  const handleSignOut = async () => {
    const destino = puedeCambiarEmpleado ? "/restaurante-terminal" : "/login";
    await signOut();
    localStorage.removeItem("selectedComercioId");
    queryClient.clear();
    navigate(destino, { replace: true });
  };

  return (
    <SidebarProvider>
      <IncidentesMonitor />
      <div className="min-h-screen flex w-full">
        {!terminalRestaurante && <AppSidebar />}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className={terminalRestaurante ? "flex min-h-14 flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2" : "h-14 border-b border-border bg-background flex items-center gap-3 px-4"}>
            {!terminalRestaurante && <SidebarTrigger />}
            {terminalRestaurante && <div className="flex shrink-0 items-center gap-2"><img src="/logo.png" alt="Vortex" className="h-8 w-8 object-contain" /><span className="hidden text-sm font-semibold sm:inline">Restaurante</span></div>}
            <div className="min-w-0 flex-1" />
            <span className="hidden max-w-[220px] truncate text-sm text-muted-foreground sm:inline">
              {user?.email}
            </span>
            {terminalSalon && <nav aria-label="Terminal de salón" className="flex gap-1"><Button size="sm" variant="ghost" asChild><Link to="/restaurante/salon">Mesas</Link></Button><Button size="sm" variant="ghost" asChild><Link to="/restaurante/reservas">Reservas</Link></Button></nav>}
            {terminalRepartidor && accesoRestaurante.data?.permisos.includes("cobros") && <Button size="sm" variant="ghost" asChild><Link to="/restaurante/cobros">Cuentas y cobros</Link></Button>}
            {!terminalRestaurante && <ModuleHelp />}
            <ThemeToggle />
            {!terminalRestaurante && <Button variant="outline" size="sm" onClick={() => navigate("/notificaciones")} className="relative">
              <Bell className="h-4 w-4" />
              {noLeidas > 0 && (
                <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-xs font-medium text-destructive-foreground">
                  {noLeidas}
                </span>
              )}
            </Button>}
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              Salir
            </Button>
            {puedeCambiarEmpleado && <Button variant="outline" size="sm" onClick={() => navigate("/restaurante-terminal")}>Cambiar empleado</Button>}
          </header>
          <main className="flex-1 bg-background">
            {seleccionRequerida ? <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center p-6 text-center text-muted-foreground">Seleccioná el comercio con el que querés trabajar.</div> : <AccesoUsuario><RestauranteAcceso><Routes>
              <Route path="/usuarios" element={<UsuariosComercio />} />
              <Route path="/usuarios/nuevo" element={<UsuariosComercio formulario />} />
              <Route path="/usuarios/:usuarioId/editar" element={<UsuariosComercio formulario />} />
              <Route path="/" element={<Navigate to={parametrizacion.inicio.habilitado ? "/inicio" : "/caja"} replace />} />
              <Route path="/inicio" element={parametrizacion.inicio.habilitado ? <InicioOperativo /> : <Navigate to="/caja" replace />} />
              <Route path="/clientes" element={<ParametrizedRoute modulo="clientes"><Clientes /></ParametrizedRoute>} />
              <Route path="/clientes/nuevo" element={<ParametrizedRoute modulo="clientes"><NuevoCliente /></ParametrizedRoute>} />
              <Route path="/clientes/:id/editar" element={<ParametrizedRoute modulo="clientes"><EditarCliente /></ParametrizedRoute>} />
              <Route path="/proveedores" element={<ParametrizedRoute modulo="proveedores"><Proveedores /></ParametrizedRoute>} />
              <Route path="/proveedores/nuevo" element={<ParametrizedRoute modulo="proveedores"><NuevoProveedor /></ParametrizedRoute>} />
              <Route path="/compras" element={<ParametrizedRoute modulo="compras"><Compras /></ParametrizedRoute>} />
              <Route path="/compras/nueva" element={<ParametrizedRoute modulo="compras"><NuevaCompra /></ParametrizedRoute>} />
              <Route path="/compras/:compraId/editar" element={<ParametrizedRoute modulo="compras"><EditarCompra /></ParametrizedRoute>} />
              <Route path="/compras/cuenta-corriente" element={<ParametrizedRoute modulo="compras"><CuentaCorrienteProveedores /></ParametrizedRoute>} />
              <Route path="/compras/cuenta-corriente/:proveedorId" element={<ParametrizedRoute modulo="compras"><CuentaCorrienteProveedorDetalle /></ParametrizedRoute>} />
              <Route path="/productos" element={<ParametrizedRoute modulo="productos"><Productos /></ParametrizedRoute>} />
              <Route path="/productos/nuevo" element={<ParametrizedRoute modulo="productos"><NuevoProducto /></ParametrizedRoute>} />
              <Route path="/productos/costos" element={<ParametrizedRoute modulo="productos"><ProductoCostos /></ParametrizedRoute>} />
              <Route path="/productos/costos/historial" element={<ParametrizedRoute modulo="productos"><ProductoCostoOperaciones /></ParametrizedRoute>} />
              <Route path="/productos/costos/historial/:operacionId" element={<ParametrizedRoute modulo="productos"><ProductoCostoOperaciones /></ParametrizedRoute>} />
              <Route path="/productos/:id/historial" element={<ParametrizedRoute modulo="productos"><ProductoHistorial /></ParametrizedRoute>} />
              <Route path="/ventas" element={<ParametrizedRoute modulo="ventas"><Ventas /></ParametrizedRoute>} />
              <Route path="/remitos/*" element={<ParametrizedRoute modulo="remitos"><Remitos /></ParametrizedRoute>} />
              <Route path="/pedidos-online" element={<ParametrizedRoute modulo="pedidos_online"><PedidosOnline /></ParametrizedRoute>} />
              <Route path="/mercado-pago" element={<ParametrizedRoute modulo="mercado_pago"><MercadoPago /></ParametrizedRoute>} />
              <Route path="/tienda-online" element={<ParametrizedRoute modulo="pedidos_online"><TiendaOnline /></ParametrizedRoute>} />
              <Route path="/extintores" element={<ParametrizedRoute modulo="extintores"><Extintores /></ParametrizedRoute>} />
              <Route path="/extintores/ordenes-trabajo" element={<ParametrizedRoute modulo="extintores"><OrdenesTrabajoExtintores /></ParametrizedRoute>} />
              <Route path="/ventas/nueva" element={<ParametrizedRoute modulo="ventas"><NuevaVenta /></ParametrizedRoute>} />
              <Route path="/ventas/:ventaId/editar" element={<ParametrizedRoute modulo="ventas"><EditarVenta /></ParametrizedRoute>} />
              <Route path="/presupuestos" element={<ParametrizedRoute modulo="presupuestos"><Presupuestos /></ParametrizedRoute>} />
              <Route path="/presupuestos/nuevo" element={<ParametrizedRoute modulo="presupuestos"><NuevoPresupuesto /></ParametrizedRoute>} />
              <Route path="/presupuestos/:presupuestoId/editar" element={<ParametrizedRoute modulo="presupuestos"><EditarPresupuesto /></ParametrizedRoute>} />
              <Route path="/caja" element={<ParametrizedRoute modulo="caja"><CajaDiaria /></ParametrizedRoute>} />
              <Route path="/gastos-egresos" element={<ParametrizedRoute modulo="gastos_egresos"><GastosEgresos /></ParametrizedRoute>} />
              <Route path="/cuenta-corriente" element={<ParametrizedRoute modulo="cuenta_corriente"><CuentaCorriente /></ParametrizedRoute>} />
              <Route path="/cuenta-corriente/:clienteId" element={<ParametrizedRoute modulo="cuenta_corriente"><CuentaCorrienteClienteDetalle /></ParametrizedRoute>} />
              <Route path="/cuenta-corriente/nuevo" element={<ParametrizedRoute modulo="cuenta_corriente"><NuevoMovimientoCuentaCorriente /></ParametrizedRoute>} />
              <Route path="/comercio" element={<Comercio />} />
              <Route path="/whatsapp" element={<ParametrizedRoute modulo="whatsapp"><WhatsApp /></ParametrizedRoute>} />
              <Route path="/bancos" element={<ParametrizedRoute modulo="bancos"><Bancos /></ParametrizedRoute>} />
              <Route path="/utilidades" element={<ParametrizedRoute modulo="utilidades"><Navigate to="/utilidades/cotizaciones" replace /></ParametrizedRoute>} />
              {utilidadesSecciones.map(({ vista }) => <Route key={vista} path={`/utilidades/${vista}`} element={<ParametrizedRoute modulo="utilidades"><Utilidades vista={vista} /></ParametrizedRoute>} />)}
              <Route path="/bancos/nuevo" element={<ParametrizedRoute modulo="bancos"><NuevoBanco /></ParametrizedRoute>} />
              <Route path="/tarjetas" element={<ParametrizedRoute modulo="tarjetas"><Tarjetas /></ParametrizedRoute>} />
              <Route path="/tarjetas/nueva" element={<ParametrizedRoute modulo="tarjetas"><NuevaTarjeta /></ParametrizedRoute>} />
              <Route path="/afip" element={<ParametrizedRoute modulo="afip"><Afip /></ParametrizedRoute>} />
              <Route path="/seguridad" element={<ParametrizedRoute modulo="seguridad"><Seguridad /></ParametrizedRoute>} />
              <Route path="/notificaciones" element={<Notificaciones />} />
              <Route path="/admin" element={<AdminComercios />} />
              <Route path="/admin/membresias-landing" element={<AdminMembresiasLanding />} />
              <Route path="/admin/membresias-landing/:comercioId/editar" element={<AdminMembresiasLanding editar />} />
              <Route path="/admin/comercios/:comercioId/editar" element={<AdminComercioEditar />} />
              <Route path="/admin/comercios/externos/nuevo" element={<AdminComercioExterno />} />
              <Route path="/admin/comercios/externos/:externoId" element={<AdminComercioExterno />} />
              <Route path="/admin/comercios/externos/:externoId/editar" element={<AdminComercioExterno />} />
              <Route path="/admin/notificaciones" element={<AdminNotificaciones />} />
              <Route path="/admin/migraciones" element={<AdminMigraciones />} />
              <Route path="/admin/backups" element={<AdminBackups />} />
              <Route path="/admin/backups/restaurar" element={<AdminBackups />} />
              <Route path="/admin/backups/restaurar/:id" element={<AdminBackups />} />
              <Route path="/admin/incidentes" element={<AdminIncidentes />} />
              <Route path="/admin/consultas-landing" element={<AdminConsultasLanding />} />
              <Route path="/admin/referidos" element={<AdminReferidos />} />
              <Route path="/admin/comercios/:comercioId/parametrizacion" element={<AdminComercioParametrizacion />} />
              <Route path="/cheques" element={<ParametrizedRoute modulo="cheques"><Cheques /></ParametrizedRoute>} />
              <Route path="/cheques/nuevo" element={<ParametrizedRoute modulo="cheques"><NuevoCheque /></ParametrizedRoute>} />
              <Route path="/cheques/:id/editar" element={<ParametrizedRoute modulo="cheques"><NuevoCheque /></ParametrizedRoute>} />
              <Route path="/campo" element={<Navigate to="/campo/establecimientos" replace />} />
              <Route path="/apicola" element={<ParametrizedRoute modulo="apicola"><Navigate to="/apicola/resumen" replace /></ParametrizedRoute>} />
              <Route path="/apicola/:vista" element={<ParametrizedRoute modulo="apicola"><Apicola /></ParametrizedRoute>} />
              <Route path="/taller" element={<ParametrizedRoute modulo="taller"><Taller seccion="resumen" /></ParametrizedRoute>} />
              <Route path="/transporte/*" element={<ParametrizedRoute modulo="transporte"><Transporte /></ParametrizedRoute>} />
              <Route path="/restaurante" element={<ParametrizedRoute modulo="restaurante"><Navigate to="/restaurante/pedidos" replace /></ParametrizedRoute>} />
              {restauranteSecciones.map(({ vista }) => <Route key={vista} path={`/restaurante/${vista}`} element={<ParametrizedRoute modulo="restaurante"><Restaurante vista={vista} /></ParametrizedRoute>} />)}
              <Route path="/distribucion" element={<ParametrizedRoute modulo="distribucion"><Navigate to="/distribucion/pedidos" replace /></ParametrizedRoute>} />
              {distribucionSecciones.map(({ vista, url }) => (
                <Route key={url} path={url} element={<ParametrizedRoute modulo="distribucion"><Distribucion vista={vista} /></ParametrizedRoute>} />
              ))}
              <Route path="/taller/vehiculos/nuevo" element={<ParametrizedRoute modulo="taller"><TallerFormulario tipo="vehiculo" /></ParametrizedRoute>} />
              <Route path="/taller/vehiculos/:vehiculoId/editar" element={<ParametrizedRoute modulo="taller"><TallerFormulario tipo="vehiculo" editar /></ParametrizedRoute>} />
              <Route path="/taller/tecnicos/nuevo" element={<ParametrizedRoute modulo="taller"><TallerFormulario tipo="tecnico" /></ParametrizedRoute>} />
              <Route path="/taller/tecnicos/:tecnicoId/editar" element={<ParametrizedRoute modulo="taller"><TallerFormulario tipo="tecnico" editar /></ParametrizedRoute>} />
              <Route path="/taller/ordenes/nueva" element={<ParametrizedRoute modulo="taller"><TallerFormulario tipo="orden" /></ParametrizedRoute>} />
              <Route path="/taller/ordenes/:ordenId/editar" element={<ParametrizedRoute modulo="taller"><TallerFormulario tipo="orden" editar /></ParametrizedRoute>} />
              <Route path="/taller/ordenes/:ordenId/conceptos/nuevo" element={<ParametrizedRoute modulo="taller"><TallerFormulario tipo="concepto" /></ParametrizedRoute>} />
              <Route path="/taller/ordenes/:ordenId/conceptos/:itemId/editar" element={<ParametrizedRoute modulo="taller"><TallerFormulario tipo="concepto" editar /></ParametrizedRoute>} />
              <Route path="/taller/vehiculos" element={<ParametrizedRoute modulo="taller"><Taller seccion="vehiculos" /></ParametrizedRoute>} />
              <Route path="/taller/ordenes" element={<ParametrizedRoute modulo="taller"><Taller seccion="ordenes" /></ParametrizedRoute>} />
              <Route path="/taller/ordenes/:ordenId" element={<ParametrizedRoute modulo="taller"><TallerOrdenDetalle /></ParametrizedRoute>} />
              <Route path="/taller/agenda" element={<ParametrizedRoute modulo="taller"><Taller seccion="agenda" /></ParametrizedRoute>} />
              <Route path="/taller/tecnicos" element={<ParametrizedRoute modulo="taller"><Taller seccion="tecnicos" /></ParametrizedRoute>} />
              <Route path="/campo/establecimientos" element={<ParametrizedRoute modulo="campo"><CampoEstablecimientos /></ParametrizedRoute>} />
              <Route path="/campo/establecimientos/:establecimientoId/lotes" element={<ParametrizedRoute modulo="campo"><CampoLotes /></ParametrizedRoute>} />
              <Route path="/campo/ordenes" element={<ParametrizedRoute modulo="campo"><CampoOrdenes /></ParametrizedRoute>} />
              <Route path="/campo/ordenes/:ordenId" element={<ParametrizedRoute modulo="campo"><CampoOrdenDetalle /></ParametrizedRoute>} />
              <Route path="/campo/ordenes/:ordenId/partes/:parteId" element={<ParametrizedRoute modulo="campo"><CampoParteDetalle /></ParametrizedRoute>} />
              <Route path="/campo/partes-pendientes" element={<ParametrizedRoute modulo="campo"><CampoPartesPendientes /></ParametrizedRoute>} />
              <Route path="/campo/operarios" element={<ParametrizedRoute modulo="campo"><CampoOperarios /></ParametrizedRoute>} />
              <Route path="/campo/operadores" element={<ParametrizedRoute modulo="campo"><CampoOperadores /></ParametrizedRoute>} />
              <Route path="/campo/operadores/:usuarioId/vincular" element={<ParametrizedRoute modulo="campo"><CampoOperadores /></ParametrizedRoute>} />
              <Route path="/campo/maquinarias" element={<ParametrizedRoute modulo="campo"><CampoMaquinarias /></ParametrizedRoute>} />
              <Route path="/campo/tarifas" element={<ParametrizedRoute modulo="campo"><CampoTarifas /></ParametrizedRoute>} />
              <Route path="/campo/insumos" element={<ParametrizedRoute modulo="campo"><CampoInsumos /></ParametrizedRoute>} />
              <Route path="/campo/telemetria" element={<ParametrizedRoute modulo="campo"><CampoTelemetria /></ParametrizedRoute>} />
              <Route path="/campo/telemetria/:importacionId" element={<ParametrizedRoute modulo="campo"><CampoTelemetriaDetalle /></ParametrizedRoute>} />
              <Route path="/listados/clientes" element={<ParametrizedRoute modulo="listados"><ListadoClientes /></ParametrizedRoute>} />
              <Route path="/listados/proveedores" element={<ParametrizedRoute modulo="listados"><ListadoProveedores /></ParametrizedRoute>} />
              <Route path="/listados/productos" element={<ParametrizedRoute modulo="listados"><ListadoProductos /></ParametrizedRoute>} />
              <Route path="/listados/ventas" element={<ParametrizedRoute modulo="listados"><ListadoVentas /></ParametrizedRoute>} />
              <Route path="/listados/caja" element={<ParametrizedRoute modulo="listados"><ListadoCaja /></ParametrizedRoute>} />
              <Route path="/listados/gastos-egresos" element={<ParametrizedRoute modulo="listados"><ListadoGastosEgresos /></ParametrizedRoute>} />
              <Route path="/listados/cuenta-corriente" element={<ParametrizedRoute modulo="listados"><ListadoCuentaCorriente /></ParametrizedRoute>} />
              <Route path="*" element={<NotFound />} />
            </Routes></RestauranteAcceso></AccesoUsuario>}
          </main>
          {!terminalRestaurante && <MembershipReminder comercio={comercio} onVisibilityChange={setMembershipOpen} />}
          <ModalesComunicaciones bloqueado={terminalRestaurante || seleccionRequerida || membershipOpen} />
          <Dialog open={seleccionRequerida} onOpenChange={() => undefined}>
            <DialogContent className="sm:max-w-xl [&>button]:hidden" onEscapeKeyDown={(event) => event.preventDefault()} onInteractOutside={(event) => event.preventDefault()}>
              <DialogHeader>
                <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Building2 className="h-6 w-6" /></div>
                <DialogTitle>Seleccioná un comercio</DialogTitle>
                <DialogDescription>
                  Tu usuario tiene acceso a más de un comercio. Los datos y movimientos que veas pertenecerán únicamente al comercio elegido.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 py-2">
                {comerciosDisponibles.map((item) => {
                  const selecting = selectingComercioId === item.id;
                  return <Button key={item.id} type="button" variant="outline" className="h-auto justify-start p-4 text-left" disabled={Boolean(selectingComercioId)} onClick={() => { setSelectingComercioId(item.id); selectComercio(item.id); }}>
                    <Building2 className="mr-3 h-5 w-5 shrink-0 text-primary" />
                    <span className="min-w-0"><span className="block truncate font-semibold">{item.nombre_comercio}</span><span className="block text-xs font-normal text-muted-foreground">CUIT {item.cuit || "sin informar"}{selecting ? " · Ingresando..." : ""}</span></span>
                  </Button>;
                })}
              </div>
              <p className="text-xs text-muted-foreground">Podrás cambiar el comercio activo posteriormente desde “Mi Comercio”.</p>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </SidebarProvider>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/privacidad" element={<PrivacyPolicy />} />
            <Route path="/terminos" element={<TermsOfService />} />
            <Route path="/eliminacion-de-datos" element={<DataDeletion />} />
            <Route path="/login" element={<Login />} />
            <Route path="/registro-comercio" element={<RegistroComercio />} />
            <Route path="/mi-membresia" element={<MiMembresia />} />
            <Route path="/restaurante-terminal" element={<RestauranteTerminal />} />
            <Route path="/carta/mesa/:qr" element={<RestauranteCarta />} />
            <Route path="/login/:comercioId" element={<Login />} />
            <Route path="/*" element={<LandingMembershipGate><AuthenticatedLayout /></LandingMembershipGate>} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
