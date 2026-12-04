import { adminClient, authenticatedUser, json, mpFetch, verifySignature } from '../mercadopago-checkout/mercadopago-shared.ts';
import { rpc, cuenta, aplicar, conciliar } from '../_shared/landing-pagos.ts';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';

type Plan = { id: string; nombre: string; mensual: number; modulos: string[] };
const sectoriales = ['taller','transporte','campo','apicola','distribucion','restaurante','extintores'];
function planes(): Plan[] {
  const lista: Plan[] = JSON.parse(Deno.env.get('LANDING_PLANES_JSON') || '[]');
  if (!lista.length || lista.some(p => !/^[a-z_]+$/.test(p.id) || !p.nombre || !Number.isFinite(p.mensual) || p.mensual <= 0 || !Array.isArray(p.modulos) || p.modulos.some(m => !sectoriales.includes(m)))) throw new Error('Planes de contratación aún no configurados');
  return lista;
}
function parametros(plan: Plan) {
  const modulos: Record<string, boolean> = {};
  for (const m of ['caja','clientes','proveedores','productos','ventas','presupuestos','cuenta_corriente','cheques','bancos','tarjetas','afip','seguridad','listados','mercado_pago','gastos_egresos']) modulos[m] = true;
  for (const m of [...sectoriales,'compras','pedidos_online','whatsapp','remitos','utilidades']) modulos[m] = plan.modulos.includes(m);
  return { modulos, funciones: { facturacion_afip: false, multiples_cuit: false, publicacion_tienda_online: false, venta_items_manuales: true, descuentos_recargos: true, impresion_comprobantes: true, exportacion_pdf: true }, inicio: { habilitado: false }, impresion: { formato_comprobante: 'a4' } };
}
function appOrigin() {
  const origin = Deno.env.get('LANDING_APP_URL') || '';
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(origin) && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) throw new Error('Origen de la aplicación no configurado');
  return origin;
}
async function autorizar(db: SupabaseClient, user: string, comercio: string) {
  const { data, error } = await db.from('comercio_usuarios').select('rol').eq('comercio_id', comercio).eq('user_id', user).eq('activo', true).eq('rol', 'admin').eq('solo_restaurante', false).maybeSingle();
  if (error || !data) throw new Error('No tenés permiso para administrar esta membresía');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return json({});
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  if (Deno.env.get('LANDING_REGISTRO_ENABLED') !== 'true') return json({ error: 'Registro público aún no habilitado' }, 503);
  const db = adminClient();
  try {
    const url = new URL(req.url);
    // Webhook separado del flujo autenticado; siempre valida firma y pago remoto.
    if (url.searchParams.get('webhook') === '1') {
      const body = await req.json();
      const id = String(body.data?.id || url.searchParams.get('data.id') || '');
      if (!id || !await verifySignature(req, id, Deno.env.get('MP_CHECKOUT_WEBHOOK_SECRET'))) return json({ error: 'Firma inválida' }, 401);
      const receptor = await cuenta(db);
      const pago = await mpFetch(`/v1/payments/${encodeURIComponent(id)}`, receptor.token);
      const match = /^vortex:landing:([0-9a-f-]{36})$/.exec(pago.external_reference || '');
      if (!match) throw new Error('Referencia inválida');
      await aplicar(db, match[1], pago, receptor.id);
      return json({ recibido: true });
    }
    if (req.headers.get('Origin') && req.headers.get('Origin') !== appOrigin()) return json({ error: 'Origen no autorizado' }, 403);
    const user = await authenticatedUser(req, db);
    if (!user.email_confirmed_at) return json({ error: 'Verificá tu correo para continuar' }, 403);
    const body = await req.json();
    if (body.action === 'planes') return json({ planes: planes() });
    if (body.action === 'registrar') {
      const plan = planes().find(p => p.id === body.plan);
      if (!plan) throw new Error('Plan no disponible');
      const comercioId = await rpc(db, 'landing_registrar', { p_user: user.id, p_datos: body.datos, p_mensual: plan.mensual, p_modulos: parametros(plan), p_plan: plan.id });
      return json({ comercioId });
    }
    if (['admin_listar','admin_ajustar','admin_regularizar'].includes(body.action)) {
      const { data: admin, error } = await db.from('app_admins').select('user_id').eq('user_id', user.id).maybeSingle();
      if (error || !admin) return json({ error: 'Sólo administrador de plataforma' }, 403);
      if (body.action === 'admin_ajustar') await rpc(db, 'landing_admin_ajustar', { p_comercio: body.comercioId, p_mensual: body.mensual, p_prorroga: body.prorroga || null, p_motivo: body.motivo, p_actor: user.id });
      if (body.action === 'admin_regularizar') await rpc(db, 'landing_admin_regularizar', { p_periodo: body.periodoId, p_medio: body.medio, p_motivo: body.motivo, p_actor: user.id });
      const { data, error: listError } = await db.from('landing_membresias').select('*,comercio(nombre_comercio,cuit,activo)').order('created_at', { ascending: false });
      if (listError) throw listError;
      return json({ membresias: await Promise.all((data || []).map(async m => {
        const { data: periodos, error: pError } = await db.from('landing_periodos').select('id,periodo,desde,hasta,vencimiento,tipo,mensual,importe,estado,aprobado_el').eq('comercio_id', m.comercio_id).order('periodo', { ascending: false });
        if (pError) throw pError;
        return { ...m, periodos, estado: await rpc(db, 'landing_estado', { p_comercio: m.comercio_id }) };
      })) });
    }
    if (body.action === 'listar') {
      const { data: accesos, error } = await db.from('comercio_usuarios').select('comercio_id').eq('user_id', user.id).eq('activo', true).eq('rol', 'admin').eq('solo_restaurante', false);
      if (error) throw error;
      if (!accesos?.length) return json({ membresias: [] });
      const { data: membresias, error: mError } = await db.from('landing_membresias').select('*,comercio(nombre_comercio,activo)').in('comercio_id', accesos.map(a => a.comercio_id));
      if (mError) throw mError;
      const result = [];
      for (const m of membresias || []) {
        await rpc(db, 'landing_generar_periodos', { p_comercio: m.comercio_id });
        const { data: periodos, error: pError } = await db.from('landing_periodos').select('id,periodo,desde,hasta,vencimiento,tipo,mensual,importe,estado,aprobado_el').eq('comercio_id', m.comercio_id).order('periodo', { ascending: false });
        if (pError) throw pError;
        result.push({ ...m, periodos, estado: await rpc(db, 'landing_estado', { p_comercio: m.comercio_id }) });
      }
      return json({ membresias: result });
    }
    if (body.action === 'checkout' || body.action === 'conciliar') {
      await autorizar(db, user.id, body.comercioId);
      const { data: periodo, error } = await db.from('landing_periodos').select('*').eq('id', body.periodoId).eq('comercio_id', body.comercioId).single();
      if (error || !periodo) throw new Error('Período no disponible');
      const receptor = await cuenta(db);
      if (periodo.receptor_id) await conciliar(db, periodo, receptor);
      const actual = await rpc(db, 'landing_preparar_checkout', { p_periodo: periodo.id });
      if (!actual) throw new Error('No se pudo comprobar el período');
      if (body.action === 'conciliar' || actual.estado === 'aprobado') return json({ estado: actual.estado });
      if (actual.estado === 'reembolsado' || actual.estado === 'contracargo') throw new Error('Este período requiere revisión administrativa');
      if (actual.estado === 'procesando' || (actual.payment_id && actual.estado === 'pendiente')) return json({ estado: actual.estado });
      // Términos y destinatario se fijan desde el servidor, nunca desde el cliente.
      const { error: fijarError } = await db.from('landing_periodos').update({ receptor_id: receptor.id }).eq('id', periodo.id);
      if (fijarError) throw fijarError;
      const { error: quoteError } = await db.from('landing_cotizaciones').upsert({
        comercio_id: actual.comercio_id, periodo_id: actual.id, periodo: actual.periodo, desde: actual.desde, hasta: actual.hasta,
        importe: actual.importe, cotizado_el: actual.cotizado_el, receptor_id: receptor.id,
      }, { onConflict: 'periodo_id,cotizado_el', ignoreDuplicates: true });
      if (quoteError) throw quoteError;
      const { data: quote, error: getQuoteError } = await db.from('landing_cotizaciones').select('*').eq('periodo_id', actual.id).eq('cotizado_el', actual.cotizado_el).single();
      if (getQuoteError || !quote) throw new Error('No se pudo fijar la cotización');
      if (quote.checkout_url) return json({ checkoutUrl: quote.checkout_url });
      const origin = appOrigin();
      const preference = await mpFetch('/checkout/preferences', receptor.token, {
        method: 'POST', headers: { 'X-Idempotency-Key': `landing-${quote.id}` },
        body: JSON.stringify({
          items: [{ id: quote.id, title: `Vortex Gestión · ${quote.desde} al ${quote.hasta}`, quantity: 1, unit_price: Number(quote.importe), currency_id: 'ARS' }],
          payer: { email: user.email }, external_reference: `vortex:landing:${quote.id}`,
          back_urls: { success: `${origin}/mi-membresia`, pending: `${origin}/mi-membresia`, failure: `${origin}/mi-membresia` },
          notification_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/landing-membresias?webhook=1`,
          expires: true, expiration_date_to: `${actual.cotizado_el}T23:59:59.000-03:00`,
        }),
      });
      if (!/^https:\/\//.test(preference.init_point || '')) throw new Error('Checkout no disponible');
      const { error: saveError } = await db.from('landing_cotizaciones').update({ preference_id: preference.id, checkout_url: preference.init_point }).eq('id', quote.id);
      if (saveError) throw saveError;
      return json({ checkoutUrl: preference.init_point });
    }
    return json({ error: 'Acción no disponible' }, 400);
  } catch (error) {
    console.error('landing-membresias:', error instanceof Error ? error.message : 'Error');
    return json({ error: error instanceof Error ? error.message : 'No se pudo completar la operación' }, 400);
  }
});
