import { adminClient, json } from '../mercadopago-checkout/mercadopago-shared.ts';
import { cuenta, conciliar } from '../_shared/landing-pagos.ts';

// Invocación privada por un scheduler, nunca con el JWT de un comercio.
// No se instala ni programa ninguna tarea remota con esta implementación local.
Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const secret = Deno.env.get('LANDING_TAREAS_SECRET');
  if (!secret || req.headers.get('Authorization') !== `Bearer ${secret}`) return json({ error: 'No autorizado' }, 401);
  if (Deno.env.get('LANDING_REGISTRO_ENABLED') !== 'true') return json({ error: 'Aún no habilitado' }, 503);
  const db = adminClient();
  try {
    // Conciliación previa a los avisos; los webhooks siguen siendo la vía inmediata.
    const receptor = await cuenta(db);
    const { data: pendientes, error: pendientesError } = await db.from('landing_periodos').select('id,payment_id').in('estado', ['pendiente','procesando','rechazado']).not('receptor_id', 'is', null).order('conciliado_el', { ascending: true, nullsFirst: true }).limit(100);
    if (pendientesError) throw pendientesError;
    for (const periodo of pendientes || []) {
      await conciliar(db, periodo, receptor);
      const { error: syncError } = await db.from('landing_periodos').update({ conciliado_el: new Date().toISOString() }).eq('id', periodo.id);
      if (syncError) throw syncError;
    }
    const { error } = await db.rpc('landing_preparar_recordatorios');
    if (error) throw error;
    const apiKey = Deno.env.get('LANDING_EMAIL_API_KEY');
    const from = Deno.env.get('LANDING_EMAIL_FROM');
    const origin = Deno.env.get('LANDING_APP_URL');
    if (!apiKey || !from || !origin) throw new Error('Correo transaccional aún no configurado');
    let enviados = 0;
    for (let i = 0; i < 50; i++) {
      const { data: aviso, error: claimError } = await db.rpc('landing_tomar_recordatorio');
      if (claimError) throw claimError;
      if (!aviso?.id) break;
      try {
        const { data: periodo, error: pError } = await db.from('landing_periodos').select('estado,importe,periodo').eq('id', aviso.periodo_id).single();
        if (pError) throw pError;
        if (periodo.estado === 'aprobado' && aviso.tipo !== 'pago_aprobado') {
          const { error: cancelError } = await db.from('landing_recordatorios').update({ estado: 'cancelado' }).eq('id', aviso.id);
          if (cancelError) throw cancelError;
          continue;
        }
        const textos: Record<string, string> = { pago_aprobado: 'Recibimos tu pago de membresía. Consultá tu estado actualizado en Vortex.', disponible: 'Ya está disponible tu membresía mensual.', recordatorio: 'Recordá pagar tu membresía antes del día 10 inclusive.', vence_hoy: 'Tu membresía vence hoy.', gracia: 'Tu membresía está vencida. Tenés plazo de gracia hasta el día 13 inclusive.', suspension_manana: 'Tu gestión se suspenderá mañana si no regularizás el pago.', suspendida: 'Tu gestión está suspendida. Podés ingresar a Mi membresía para regularizar.' };
        const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `vortex-landing-${aviso.id}` }, body: JSON.stringify({ from, to: [aviso.email], subject: 'Vortex · Tu membresía', text: `${textos[aviso.tipo] || 'Consultá el estado de tu membresía.'}\nPeríodo: ${periodo.periodo}\nImporte: ARS ${periodo.importe}\n${origin}/mi-membresia\nSoporte: ms_abella@hotmail.com` }), signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error(`Correo HTTP ${response.status}`);
        const { error: saveError } = await db.from('landing_recordatorios').update({ estado: 'enviado', enviado_el: new Date().toISOString() }).eq('id', aviso.id);
        if (saveError) throw saveError;
        enviados++;
      } catch {
        const { error: retryError } = await db.from('landing_recordatorios').update({ estado: 'error' }).eq('id', aviso.id);
        if (retryError) throw retryError;
      }
    }
    return json({ enviados });
  } catch (error) { return json({ error: error instanceof Error ? error.message : 'No se completó la tarea' }, 500); }
});
