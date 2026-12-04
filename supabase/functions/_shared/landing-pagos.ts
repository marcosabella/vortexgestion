import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';
import { credential, mpFetch } from '../mercadopago-checkout/mercadopago-shared.ts';

export async function rpc(db: SupabaseClient, name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}
export async function cuenta(db: SupabaseClient) {
  const comercio = Deno.env.get('LANDING_RECEPTOR_COMERCIO_ID');
  if (!comercio) throw new Error('Cuenta de cobro aún no configurada');
  const cred = await credential(db, comercio);
  const owner = await mpFetch('/users/me', cred.access_token);
  if (String(owner.email || '').toLowerCase() !== 'ms_abella@hotmail.com') throw new Error('La cuenta receptora no coincide con la cuenta autorizada');
  return { token: cred.access_token as string, id: String(owner.id) };
}
const estados: Record<string, string> = { approved: 'aprobado', pending: 'pendiente', in_process: 'procesando', rejected: 'rechazado', cancelled: 'cancelado', refunded: 'reembolsado', charged_back: 'contracargo' };
export async function aplicar(db: SupabaseClient, cotizacion: string, pago: Record<string, unknown>, receptor: string) {
  if (String(pago.collector_id) !== receptor || pago.external_reference !== `vortex:landing:${cotizacion}` || !estados[String(pago.status)] || pago.live_mode !== true) throw new Error('Pago o receptor no corresponde a la membresía');
  await rpc(db, 'landing_aplicar_pago', { p_cotizacion: cotizacion, p_payment: String(pago.id), p_estado: estados[String(pago.status)], p_receptor: receptor, p_importe: pago.transaction_amount, p_moneda: pago.currency_id });
}
export async function conciliar(db: SupabaseClient, periodo: { id: string; payment_id?: string | null }, receptor: { token: string; id: string }) {
  const { data: quotes, error } = await db.from('landing_cotizaciones').select('id').eq('periodo_id', periodo.id);
  if (error) throw error;
  if (periodo.payment_id) {
    const pago = await mpFetch(`/v1/payments/${encodeURIComponent(periodo.payment_id)}`, receptor.token);
    const quote = quotes?.find(q => pago.external_reference === `vortex:landing:${q.id}`);
    if (!quote) throw new Error('El pago no pertenece al período');
    await aplicar(db, quote.id, pago, receptor.id);
    if (['approved', 'refunded', 'charged_back', 'in_process', 'pending'].includes(pago.status)) return;
  }
  for (const quote of quotes || []) {
    const response = await mpFetch(`/v1/payments/search?external_reference=${encodeURIComponent(`vortex:landing:${quote.id}`)}&sort=date_created&criteria=desc`, receptor.token);
    const results = response.results || [];
    const pago = results.find((p: { status: string }) => p.status === 'approved') || results[0];
    if (pago) await aplicar(db, quote.id, pago, receptor.id);
  }
}
