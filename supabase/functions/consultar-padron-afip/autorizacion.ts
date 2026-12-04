import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';
import { assertPermisoUsuario } from '../_shared/usuarios-permisos.ts';

// Acceso exclusivo al padrón del alta pública. No concede permisos fiscales.
export async function autorizarPadronLanding(req: Request, db: SupabaseClient, cuit: string) {
  if (Deno.env.get('LANDING_REGISTRO_ENABLED') !== 'true') throw new Error('Registro público aún no habilitado');
  const comercioId = Deno.env.get('LANDING_ARCA_COMERCIO_ID');
  if (!comercioId) throw new Error('Consulta de padrón aún no configurada');
  const { data, error } = await db.auth.getUser((req.headers.get('Authorization') || '').replace('Bearer ', ''));
  if (error || !data.user?.email_confirmed_at) throw new Error('Verificá tu correo antes de consultar');
  const { data: owners, error: ownerError } = await db.from('comercio_usuarios').select('user_id').eq('comercio_id', comercioId).eq('rol', 'admin').eq('activo', true);
  if (ownerError || !owners?.length) throw new Error('Cuenta de padrón no autorizada');
  const { data: admins, error: adminError } = await db.from('app_admins').select('user_id').in('user_id', owners.map(o => o.user_id));
  if (adminError || !admins?.length) throw new Error('El padrón requiere la cuenta de la plataforma');
  const { data: consultaId, error: limitError } = await db.rpc('landing_consumir_padron', { p_user: data.user.id, p_cuit: cuit });
  if (limitError) throw new Error(limitError.message);
  return { comercioId, consultaId };
}

export async function getAuthorizedComercioId(req: Request, supabase: SupabaseClient, requestedComercioId?: string, altaComercio = false): Promise<string | null> {
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  if (!token) throw new Error('Usuario no autenticado');
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) throw new Error('Sesion invalida');

  if (altaComercio) {
    const { data: admin, error } = await supabase.from('app_admins')
      .select('id').eq('user_id', userData.user.id).maybeSingle();
    if (error || !admin) throw new Error('No tiene permisos de administrador');
    // La consulta usa únicamente una membresía propia del administrador.
    // Nunca tomar certificados de un comercio ajeno para completar un alta.
  }

  let query = supabase.from('comercio_usuarios').select('comercio_id')
    .eq('user_id', userData.user.id).eq('activo', true).eq('solo_restaurante', false);
  if (requestedComercioId) query = query.eq('comercio_id', requestedComercioId);
  const { data, error } = await query;
  if (!error && altaComercio && !requestedComercioId && !data?.length) return null;
  if (error || !data?.length) throw new Error('No tiene acceso al comercio solicitado');
  if (!requestedComercioId && data.length > 1) throw new Error('Debe indicar el comercio para esta consulta');
  await assertPermisoUsuario(supabase,userData.user.id,data[0].comercio_id,'clientes','consultar');
  return data[0].comercio_id;
}
