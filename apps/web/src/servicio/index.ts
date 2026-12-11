import { crearServicioDemo } from './demo.ts';
import { crearServicioSupabase } from './supabase.ts';
import type { Servicio } from './tipos.ts';

export type { Servicio } from './tipos.ts';

/** Con las variables de Supabase usa el servicio real; sin ellas, el modo demo. */
export function elegirServicio(): Servicio {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const clave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  const forzarDemo = new URLSearchParams(window.location.search).has('demo');
  return url && clave && !forzarDemo ? crearServicioSupabase(url, clave) : crearServicioDemo();
}
