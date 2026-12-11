import { tienePermisoDeServicio } from '@crearticulo/agents';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { variable } from './http.ts';

/** Crearticulo vive en su propio schema dentro del proyecto del portal. */
export const SCHEMA = 'crearticulo';

/** Cliente con la cuenta de servicio: no pasa por RLS. Solo para los agentes y el coordinador. */
export function supabaseServicio(): SupabaseClient<any, any, any> {
  return createClient(variable('SUPABASE_URL'), variable('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false },
    db: { schema: SCHEMA },
  });
}

/** Cliente que actúa como el usuario que llamó: pasa por RLS. */
export function supabaseDelUsuario(req: Request): SupabaseClient<any, any, any> {
  return createClient(variable('SUPABASE_URL'), variable('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false },
    db: { schema: SCHEMA },
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
}

/**
 * Las funciones de agente solo aceptan llamadas con permisos de servicio: la
 * clave de servicio exacta o un JWT con rol service_role ya verificado por la
 * pasarela (verify_jwt = true). Una sesión de usuario o la clave pública no
 * pasan.
 */
export function esLlamadaInterna(req: Request): boolean {
  return tienePermisoDeServicio(req.headers.get('Authorization'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
}
