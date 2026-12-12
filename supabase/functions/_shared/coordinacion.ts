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
export const AGENTES_CON_FUNCION: Agente[] = ['estratega', 'taxonomo', 'buscador', 'redactor', 'disenador', 'maquetador'];

/**
 * Cuántos pasos por producto corren a la vez. Cada paso, al terminar, lanza el
 * siguiente que siga en cola; así 50 productos no llegan juntos al modelo.
 */
export const PASOS_EN_PARALELO = 3;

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
export function invocarAgente(agente: Agente, pasoId: string): void {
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
    case 'encolar_por_producto': {
      let consulta = db
        .from('productos')
        .select('id')
        .eq('negocio_id', ejecucion.negocio_id)
        .eq('estado', 'activo');
      // El Buscador solo trabaja con los productos de marca comercial; si no hay, no se encola nada.
      if (accion.solo_comerciales) consulta = consulta.eq('es_comercial', true);
      const { data: productos, error: e1 } = await consulta.order('orden');
      if (e1) throw e1;
      if (accion.solo_comerciales && (!productos || productos.length === 0)) return;
      if (!productos || productos.length === 0) throw new ErrorDeTransicion('El negocio no tiene productos activos');
      const { data, error } = await db
        .from('pasos_agente')
        .insert(productos.map((p) => ({ ejecucion_id: ejecucion.id, agente: accion.agente, producto_id: p.id, entrada: {} })))
        .select('id');
      if (error) throw error;
      for (const fila of (data ?? []).slice(0, PASOS_EN_PARALELO)) invocarAgente(accion.agente, fila.id);
      return;
    }
    case 'encolar_producto': {
      const { data, error } = await db
        .from('pasos_agente')
        .insert({
          ejecucion_id: ejecucion.id,
          agente: accion.agente,
          producto_id: accion.producto_id,
          entrada: {
            ...(accion.feedback ? { feedback: accion.feedback } : {}),
            ...(accion.categoria_id ? { categoria_id: accion.categoria_id } : {}),
          },
        })
        .select('id')
        .single();
      if (error) throw error;
      invocarAgente(accion.agente, data.id);
      return;
    }
    case 'reintentar': {
      let consulta = db
        .from('pasos_agente')
        .update({ estado: 'en_cola' })
        .eq('ejecucion_id', ejecucion.id)
        .eq('agente', accion.agente)
        .eq('estado', 'fallo');
      if (accion.producto_id) consulta = consulta.eq('producto_id', accion.producto_id);
      const { data, error } = await consulta.select('id');
      if (error) throw error;
      for (const fila of data ?? []) invocarAgente(accion.agente, fila.id);
      return;
    }
    case 'reintentar_fallidos': {
      const { data, error } = await db
        .from('pasos_agente')
        .update({ estado: 'en_cola', intentos: 0, error: null })
        .eq('ejecucion_id', ejecucion.id)
        .eq('estado', 'fallo')
        .select('id');
      if (error) throw error;
      if (data && data.length > 0) await reanudarPasos(db, ejecucion.id);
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

/** Lanza el siguiente paso en cola de un agente por producto, si queda alguno. */
export async function lanzarSiguiente(db: SupabaseClient<any, any, any>, ejecucionId: string, agente: Agente): Promise<void> {
  const { data } = await db
    .from('pasos_agente')
    .select('id')
    .eq('ejecucion_id', ejecucionId)
    .eq('agente', agente)
    .eq('estado', 'en_cola')
    .order('created_at')
    .limit(1);
  const siguiente = data?.[0];
  if (siguiente) invocarAgente(agente, siguiente.id);
}

/**
 * Vuelve a lanzar los pasos que quedaron en cola, por ejemplo los del Taxónomo
 * que esperaban a que existiera su función, o los que se cortaron por un
 * corte de red. Un paso que ya se está trabajando no se toca.
 */
export async function reanudarPasos(db: SupabaseClient<any, any, any>, ejecucionId: string): Promise<number> {
  const { data, error } = await db
    .from('pasos_agente')
    .select('id, agente')
    .eq('ejecucion_id', ejecucionId)
    .eq('estado', 'en_cola')
    .order('created_at');
  if (error) throw error;
  const lanzados = new Map<Agente, number>();
  for (const paso of (data ?? []) as { id: string; agente: Agente }[]) {
    if (!AGENTES_CON_FUNCION.includes(paso.agente)) continue;
    const cuantos = lanzados.get(paso.agente) ?? 0;
    if (cuantos >= PASOS_EN_PARALELO) continue;
    lanzados.set(paso.agente, cuantos + 1);
    invocarAgente(paso.agente, paso.id);
  }
  return [...lanzados.values()].reduce((a, b) => a + b, 0);
}
