import type { SupabaseClient } from '@supabase/supabase-js';
import { AGENTES_DE_ESTRUCTURA, ErrorDeAgente, ErrorDeTransicion, type Agente } from '@crearticulo/agents';
import { aplicarEvento, lanzarSiguiente } from './coordinacion.ts';
import { error, json } from './http.ts';

/** El paso que un agente tomó para trabajar. */
export interface PasoTomado {
  id: string;
  ejecucion_id: string;
  negocio_id: string;
  producto_id: string | null;
  intentos: number;
  max_intentos: number;
}

/**
 * Toma un paso en cola para el agente: lo marca "trabajando" solo si nadie lo
 * tomó antes. Devuelve el paso o la respuesta HTTP para cortar.
 */
export async function tomarPaso(
  db: SupabaseClient<any, any, any>,
  pasoId: string,
  agente: Agente,
): Promise<{ paso: PasoTomado } | { respuesta: Response }> {
  const { data: paso, error: errorPaso } = await db
    .from('pasos_agente')
    .select('id, ejecucion_id, agente, producto_id, estado, intentos, max_intentos, ejecuciones(negocio_id)')
    .eq('id', pasoId)
    .single();
  if (errorPaso || !paso) return { respuesta: error('No encontré el paso', 404) };
  if (paso.agente !== agente) return { respuesta: error(`Este paso no es del agente ${agente}`) };
  if (paso.estado !== 'en_cola') return { respuesta: json({ ok: true, ignorado: `el paso está ${paso.estado}` }) };

  const intentos = paso.intentos + 1;
  const { data: tomado } = await db
    .from('pasos_agente')
    .update({ estado: 'trabajando', intentos, iniciado_at: new Date().toISOString(), error: null })
    .eq('id', pasoId)
    .eq('estado', 'en_cola')
    .select('id');
  if (!tomado || tomado.length === 0) return { respuesta: json({ ok: true, ignorado: 'otro proceso tomó el paso' }) };

  return {
    paso: {
      id: paso.id,
      ejecucion_id: paso.ejecucion_id,
      negocio_id: (paso.ejecuciones as unknown as { negocio_id: string }).negocio_id,
      producto_id: paso.producto_id,
      intentos,
      max_intentos: paso.max_intentos,
    },
  };
}

/**
 * Cuántos pasos del agente en esta ejecución no terminaron todavía. El
 * Taxónomo y el Buscador se cuentan juntos: las fichas esperan a los dos.
 */
async function pendientesDe(db: SupabaseClient<any, any, any>, ejecucionId: string, agente: Agente): Promise<number> {
  const agentes = AGENTES_DE_ESTRUCTURA.includes(agente) ? AGENTES_DE_ESTRUCTURA : [agente];
  const { count, error: e } = await db
    .from('pasos_agente')
    .select('id', { count: 'exact', head: true })
    .eq('ejecucion_id', ejecucionId)
    .in('agente', agentes)
    .neq('estado', 'listo');
  if (e) throw e;
  return count ?? 0;
}

/** Cierra el paso como listo, avisa al coordinador y, si es por producto, lanza el siguiente. */
export async function terminarPaso(
  db: SupabaseClient<any, any, any>,
  paso: PasoTomado,
  agente: Agente,
  salida: Record<string, unknown>,
): Promise<void> {
  const { error: e } = await db
    .from('pasos_agente')
    .update({ estado: 'listo', salida, terminado_at: new Date().toISOString() })
    .eq('id', paso.id);
  if (e) throw e;
  const porProducto = paso.producto_id !== null;
  const cuentaPendientes = porProducto || AGENTES_DE_ESTRUCTURA.includes(agente);
  try {
    await aplicarEvento(db, paso.negocio_id, {
      tipo: 'paso_listo',
      agente,
      ...(cuentaPendientes ? { pendientes: await pendientesDe(db, paso.ejecucion_id, agente) } : {}),
      ...(porProducto ? { producto_id: paso.producto_id } : {}),
    });
  } catch (err) {
    // Si dos pasos terminan a la vez, el segundo puede encontrar el estado ya
    // cambiado. Su trabajo quedó guardado: no es un fallo del agente.
    if (!(err instanceof ErrorDeTransicion)) throw err;
    console.warn(`El coordinador no avanzó tras ${agente}: ${err.message}`);
  }
  if (porProducto) await lanzarSiguiente(db, paso.ejecucion_id, agente);
}

/** Cierra el paso como fallido y deja que el coordinador decida si reintenta. */
export async function fallarPaso(
  db: SupabaseClient<any, any, any>,
  paso: PasoTomado,
  agente: Agente,
  e: unknown,
  mensajeGeneral: string,
): Promise<Response> {
  const mensaje = e instanceof ErrorDeAgente ? e.message : mensajeGeneral;
  console.error(`${agente} falló`, e);
  await db
    .from('pasos_agente')
    .update({
      estado: 'fallo',
      error: mensaje,
      salida: e instanceof ErrorDeAgente ? { codigo: e.codigo, detalle: e.detalle } : null,
      terminado_at: new Date().toISOString(),
    })
    .eq('id', paso.id);
  await aplicarEvento(db, paso.negocio_id, {
    tipo: 'paso_fallo',
    agente,
    producto_id: paso.producto_id,
    intentos: paso.intentos,
    max_intentos: paso.max_intentos,
    error: mensaje,
  }).catch((err) => console.error('No se pudo registrar el fallo en el coordinador', err));
  // Un producto que falló del todo no debe frenar a los demás de la cola.
  if (paso.producto_id !== null) await lanzarSiguiente(db, paso.ejecucion_id, agente).catch(() => undefined);
  return json({ ok: false, error: mensaje }, 500);
}
