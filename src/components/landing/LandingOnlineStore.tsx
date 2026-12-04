import { CreditCard, Image, PackageCheck, ShoppingBag, ShoppingCart, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

const features = [
  { icon: Image, title: "Tu catálogo en internet", description: "Mostrá tus productos con fotos, descripciones y precios. Elegí desde Gestión cuáles publicar en tu tienda." },
  { icon: ShoppingCart, title: "Carrito de compras", description: "Tus clientes pueden recorrer el catálogo, elegir productos y cantidades y enviar su pedido online." },
  { icon: CreditCard, title: "Cobros con Mercado Pago", description: "Habilitá Checkout con la cuenta de tu comercio para recibir pagos online y consultar su estado desde Vortex." },
  { icon: PackageCheck, title: "Pedidos dentro de Gestión", description: "Consultá los productos solicitados, los datos del cliente y el estado de cada pedido desde tu panel administrativo." },
  { icon: ShoppingBag, title: "Catálogo conectado", description: "Usá los productos de Vortex Gestión para mantener la información comercial de tu tienda y tu negocio en un mismo circuito." },
  { icon: Smartphone, title: "Compras desde el celular", description: "Una tienda adaptable a celular y computadora para que tus clientes puedan conocer tus productos y hacer pedidos." },
];

// Oculto temporalmente por pedido comercial; conservar los accesos para reactivarlo.
const showPublishedStores = false;
const publishedStores = [
  { name: "Euforia Clothing", description: "Tienda de indumentaria con catálogo de productos, talles y colores.", url: "https://euforiaclothing.netlify.app", domain: "euforiaclothing.netlify.app" },
  { name: "Lubricentro Monaco", description: "Tienda de productos para el cuidado y mantenimiento de tu vehículo.", url: "https://lubricentromonaco.netlify.app", domain: "lubricentromonaco.netlify.app" },
];

export function LandingOnlineStore() {
  return (
    <section id="tienda-online" aria-labelledby="tienda-title" className="scroll-mt-20 border-b border-slate-200 bg-gradient-to-br from-cyan-50 via-white to-slate-50 py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-start gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-wide text-cyan-700">Vortex Tienda Online</p>
            <h2 id="tienda-title" className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Tu negocio también vende online.</h2>
            <p className="mt-5 text-lg leading-8 text-slate-600">Sumá una tienda con tu marca y conectá tu catálogo con Vortex Gestión. Tus clientes eligen y hacen su pedido; vos lo administrás desde el sistema que usás todos los días.</p>
            <Button asChild size="lg" className="mt-7 h-auto min-h-11 whitespace-normal bg-cyan-700 text-white hover:bg-cyan-800">
              <a href="#contacto">Consultar por mi tienda online</a>
            </Button>
          </div>
          <div className="rounded-2xl border border-cyan-200 bg-white p-6 shadow-sm sm:p-8">
            <h3 className="text-xl font-semibold text-slate-950">De tu catálogo al pedido</h3>
            <ol className="mt-5 space-y-5 text-slate-600">
              <li><span className="block font-semibold text-cyan-800">Publicá</span><p className="mt-1 leading-7">Elegí los productos y prepará sus fotos, precios y descripciones.</p></li>
              <li><span className="block font-semibold text-cyan-800">Recibí pedidos</span><p className="mt-1 leading-7">El cliente arma su carrito y completa sus datos en la tienda.</p></li>
              <li><span className="block font-semibold text-cyan-800">Gestioná</span><p className="mt-1 leading-7">Revisá el pedido y su pago y acompañá la preparación desde Vortex.</p></li>
            </ol>
          </div>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map(feature => (
            <article key={feature.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <feature.icon aria-hidden="true" className="h-6 w-6 text-cyan-700" />
              <h3 className="mt-4 text-lg font-semibold text-slate-950">{feature.title}</h3>
              <p className="mt-3 leading-7 text-slate-600">{feature.description}</p>
            </article>
          ))}
        </div>
        {showPublishedStores && <div className="mt-12" aria-labelledby="tiendas-publicadas-title">
          <h3 id="tiendas-publicadas-title" className="text-2xl font-semibold text-slate-950">Conocé las tiendas que ya están online</h3>
          <p className="mt-3 leading-7 text-slate-600">Visitá las tiendas de nuestros clientes y conocé cómo presentan sus productos con Vortex.</p>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {publishedStores.map(store => (
              <article key={store.url} className="flex flex-col rounded-2xl border border-cyan-200 bg-white p-6 shadow-sm sm:p-8">
                <ShoppingBag aria-hidden="true" className="h-7 w-7 text-cyan-700" />
                <h4 className="mt-4 text-xl font-semibold text-slate-950">{store.name}</h4>
                <p className="mt-3 flex-1 leading-7 text-slate-600">{store.description}</p>
                <p className="mt-3 break-all text-sm text-slate-500">{store.domain}</p>
                <Button asChild variant="outline" className="mt-6 min-h-11 self-start">
                  <a href={store.url} target="_blank" rel="noopener noreferrer" aria-label={`Visitar tienda de ${store.name} (abre en una pestaña nueva)`}>Visitar tienda</a>
                </Button>
              </article>
            ))}
          </div>
        </div>}
        <p className="mt-7 text-sm leading-6 text-slate-600">La tienda online y los cobros se configuran según cada comercio. Consultanos por la implementación, la conexión con tu gestión y la propuesta comercial.</p>
      </div>
    </section>
  );
}
