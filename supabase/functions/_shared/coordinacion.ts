import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ErrorDeTransicion,
  puedeArrancarDespuesDeMarca,
  transicion,
  type Accion,
  type Agente,
  type EstadoCoordinador,
  type Evento,
} from '@crearticulo/agents';
import { variable } from './http.ts';

/** Agentes que ya tienen su función desplegada. Los demás quedan en cola hasta su iteración. */
const AGENTES_CON_FUNCION: Agente[] = ['estratega'];

/** Las funciones llevan el prefijo crearticulo- para no chocar con las del portal. */
const funcionDe = (agente: Agente) => `crearticulo-${agente}`;

interface FilaEjecucion extends EstadoCoordinador {
  id: string;
  negocio_id: string;
}

export async function ultimaEjecucion(db: SupabaseClient<any, any, any>, negocioId: string): Promise<FilaEjecucion | null> {
  const { data, error } = await db
    .from('ejecuciones')
    .select('id, negocio_id, etapa, estado, rechazos_marca')
    .eq('negocio_id', negocioId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as FilaEjecucion | null;
}

/** Lanza la función del agente sin esperar a que termine. */
function invocarAgente(agente: Agente, pasoId: string): void {
  if (!AGENTES_CON_FUNCION.includes(agente)) return;
  const llamada = fetch(`${variable('SUPABASE_URL')}/functions/v1/${funcionDe(agente)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${variable('SUPABASE_SERVICE_ROLE_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ paso_id: pasoId }),
  }).catch((e) => console.error(`No se pudo lanzar al agente ${agente}`, e));
  // En Supabase, waitUntil deja terminar la llamada después de responder.
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
  runtime?.waitUntil(llamada);
}

async function ejecutarAccion(db: SupabaseClient<any, any, any>, ejecucion: FilaEjecucion, accion: Accion): Promise<void> {
  switch (accion.tipo) {
    case 'encolar': {
      if (accion.agente !== 'estratega') {
        const { data: marcas, error } = await db.from('marcas').select('estado').eq('negocio_id', ejecucion.negocio_id);
        if (error) throw error;
        if (!puedeArrancarDespuesDeMarca(marcas ?? [])) {
          throw new ErrorDeTransicion('No hay una marca aprobada: el siguiente agente no puede empezar');
        }
      }
      const { data, error } = await db
        .from('pasos_agente')
        .insert({ ejecucion_id: ejecucion.id, agente: accion.agente, entrada: accion.feedback ? { feedback: accion.feedback } : {} })
        .select('id')
        .single();
      if (error) throw error;
      invocarAgente(accion.agente, data.id);
      return;
    }
    case 'reintentar': {
      const { data, error } = await db
        .from('pasos_agente')
        .update({ estado: 'en_cola' })
        .eq('ejecucion_id', ejecucion.id)
        .eq('agente', accion.agente)
        .eq('estado', 'fallo')
        .select('id');
      if (error) throw error;
      for (const fila of data ?? []) invocarAgente(accion.agente, fila.id);
      return;
    }
    // Esperar al dueño, ofrecer edición manual y avisar del fallo se ven en la
    // web a partir del estado de la ejecución: no hay nada más que escribir.
    case 'esperar_dueno':
    case 'ofrecer_edicion_manual':
    case 'avisar_fallo':
      return;
  }
}

/**
 * Aplica un evento: calcula la transición, guarda el estado nuevo solo si
 * nadie lo cambió mientras tanto, y ejecuta las acciones.
 */
export async function aplicarEvento(db: SupabaseClient<any, any, any>, negocioId: string, evento: Evento): Promise<EstadoCoordinador> {
  const actual = await ultimaEjecucion(db, negocioId);
  const vivo = actual && (actual.estado === 'activa' || actual.estado === 'espera_dueno') ? actual : null;
  const { estado, acciones } = transicion(evento.tipo === 'iniciar' ? vivo : actual, evento);

  let ejecucion: FilaEjecucion;
  if (evento.tipo === 'iniciar') {
    const { data, error } = await db
      .from('ejecuciones')
      .insert({ negocio_id: negocioId, ...estado })
      .select('id, negocio_id, etapa, estado, rechazos_marca')
      .single();
    if (error) throw error;
    ejecucion = data as FilaEjecucion;
  } else {
    const previo = actual!;
    const { data, error } = await db
      .from('ejecuciones')
      .update(estado)
      .eq('id', previo.id)
      .eq('etapa', previo.etapa)
      .eq('estado', previo.estado)
      .eq('rechazos_marca', previo.rechazos_marca)
      .select('id, negocio_id, etapa, estado, rechazos_marca');
    if (error) throw error;
    if (!data || data.length === 0) {
      throw new ErrorDeTransicion('El estado cambió mientras se procesaba el pedido; vuelve a intentarlo');
    }
    ejecucion = data[0] as FilaEjecucion;
  }

  for (const accion of acciones) await ejecutarAccion(db, ejecucion, accion);
  return estado;
}
