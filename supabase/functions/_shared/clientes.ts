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

/** Las funciones de agente solo aceptan llamadas internas con la clave de servicio. */
export function esLlamadaInterna(req: Request): boolean {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  return token.length > 0 && token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
}
