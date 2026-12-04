import { Banknote, CreditCard, FileText, Flame, Hexagon, Landmark, MessageCircle, Package, ShieldCheck, ShoppingBag, Sprout, Store, Truck, UtensilsCrossed, Wrench } from "lucide-react";

const modules = [
  { name: "Vortex Gestión", audience: "Comercios y negocios", icon: Store, description: "Tu administración en un solo lugar: ventas, compras, stock, clientes, caja y cuenta corriente.", features: "Ventas · Stock · Caja · ARCA" },
  { name: "Vortex Taller", audience: "Talleres y servicios automotores", icon: Wrench, description: "Organizá cada reparación, desde el ingreso del vehículo y el presupuesto hasta la entrega y el cobro.", features: "Vehículos · Órdenes de trabajo · Repuestos · Turnos" },
  { name: "Vortex Restaurante / Delivery", audience: "Restaurantes, bares y delivery", icon: UtensilsCrossed, description: "Conectá el salón, la cocina y el reparto. Seguí pedidos, comandas, entregas, cobros parciales y rendiciones hasta el cierre.", features: "Mesas · Comandas · Cocina · Delivery" },
  { name: "Vortex Distribución", audience: "Distribuidoras y mayoristas", icon: Truck, description: "Coordiná pedidos, preparación y reparto con remitos por cliente. Registrá entregas parciales, devoluciones, cobros y rendiciones.", features: "Pedidos · Repartos · Remitos · Rendiciones" },
  { name: "Vortex Transporte", audience: "Auxilio mecánico y transporte de maquinaria", icon: Truck, description: "Organizá servicios, unidades y choferes. Controlá kilómetros facturables, tarifas, gastos y mantenimiento, con presupuestos y ventas integrados.", features: "Servicios · Kilómetros · Liquidación · Mantenimiento" },
  { name: "Vortex Campo", audience: "Establecimientos y contratistas rurales", icon: Sprout, description: "Planificá órdenes y labores por establecimiento y lote. Registrá partes de trabajo, maquinaria, operarios e insumos; seguí avances, costos y facturación.", features: "Lotes · Labores · Partes · Costos y tarifas" },
  { name: "Vortex Apícola", audience: "Productores y emprendimientos apícolas", icon: Hexagon, description: "Gestioná campañas, apiarios, colmenas, visitas y sanidad. Seguí cosechas, extracciones, lotes de miel y tambores, con control comercial y económico.", features: "Apiarios · Colmenas · Producción · Trazabilidad" },
  { name: "Vortex Extintores", audience: "Servicios y mantenimiento de extintores", icon: Flame, description: "Organizá los extintores de cada cliente, sus órdenes de trabajo y el seguimiento del servicio junto con la administración de tu negocio.", features: "Extintores · Clientes · Órdenes de trabajo" },
];

const tools = [
  { name: "Ventas, presupuestos y ARCA", icon: FileText, description: "Cotizaciones, comprobantes, facturación electrónica y distintos emisores fiscales según la configuración del comercio." },
  { name: "Compras, productos y stock", icon: Package, description: "Proveedores, reposición, recepción, catálogo, precios, etiquetas y remitos de entrada y salida." },
  { name: "Caja y cuenta corriente", icon: Banknote, description: "Clientes, saldos, cobros, apertura y cierre de caja, gastos, egresos y reportes exportables." },
  { name: "Bancos, tarjetas y cheques", icon: Landmark, description: "Cuentas bancarias, transferencias, planes de cuotas, conciliación de tarjetas y seguimiento de la cartera de cheques." },
  { name: "Tienda y pedidos online", icon: ShoppingBag, description: "Publicación de productos y recepción de pedidos de la tienda online conectada a la gestión del comercio." },
  { name: "Mercado Pago", icon: CreditCard, description: "Conectá la cuenta de tu comercio para cobrar con Checkout online o QR y consultar el estado de las operaciones." },
  { name: "WhatsApp Business", icon: MessageCircle, description: "Envío de comprobantes mediante la API oficial, sujeto a la configuración y habilitación de la integración." },
  { name: "Utilidades", icon: Landmark, description: "Consultá cotizaciones BNA y BCRA, Central de Deudores y cheques rechazados o denunciados." },
  { name: "Usuarios y permisos", icon: ShieldCheck, description: "Administrá los accesos de tu equipo desde un solo lugar, con permisos según las tareas de cada persona." },
];

export function LandingModules() {
  return (
    <section id="modulos" aria-labelledby="modulos-title" className="scroll-mt-20 border-b border-slate-800 bg-slate-950 py-20 text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-cyan-300">Un Vortex para tu actividad</p>
          <h2 id="modulos-title" className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Tu negocio tiene su forma de trabajar. Vortex te acompaña.</h2>
          <p className="mt-5 leading-7 text-slate-300">Partí de Vortex Gestión y sumá los módulos que necesita tu rubro. Una misma gestión de clientes, ventas y caja, con herramientas para tu actividad.</p>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {modules.map(module => (
            <article key={module.name} className="flex flex-col rounded-2xl border border-white/15 bg-gradient-to-br from-white/10 to-white/[0.02] p-6 sm:p-7">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-200"><module.icon aria-hidden="true" className="h-6 w-6" /></span>
              <p className="mt-6 text-sm font-medium uppercase tracking-wide text-cyan-200">{module.audience}</p>
              <h3 className="mt-2 text-2xl font-semibold">{module.name}</h3>
              <p className="mt-4 flex-1 leading-7 text-slate-300">{module.description}</p>
              <p className="mt-6 border-t border-white/10 pt-5 text-sm leading-6 text-slate-300">{module.features}</p>
              <a href="#contacto" aria-label={`Consultar por ${module.name}`} className="mt-5 inline-flex min-h-11 items-center gap-2 self-start rounded text-sm font-semibold text-cyan-200 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300">Consultar por este módulo</a>
            </article>
          ))}
        </div>
        <div className="mt-12 border-t border-white/15 pt-10">
          <h3 className="text-2xl font-semibold">Herramientas que acompañan tu gestión</h3>
          <p className="mt-3 max-w-3xl leading-7 text-slate-300">Combiná las funciones administrativas y las integraciones según las necesidades de tu comercio.</p>
          <div className="mt-7 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {tools.map(tool => (
              <div key={tool.name} className="flex gap-3">
                <tool.icon aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-cyan-200" />
                <div>
                  <h4 className="font-semibold">{tool.name}</h4>
                  <p className="mt-2 text-sm leading-6 text-slate-300">{tool.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-8 text-sm leading-6 text-slate-300">Los módulos se habilitan según la actividad de cada comercio. Consultanos para definir la configuración y propuesta para tu negocio.</p>
      </div>
    </section>
  );
}
