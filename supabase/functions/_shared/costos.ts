import {
  COSTOS_REVISADOS_EL,
  costoDeTextoGemini,
  type ServicioDeApi,
  type TipoDeLlamada,
  type UsoDeModelo,
} from '@crearticulo/agents';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Lo que identifica a quién se le anota el costo. */
export interface DuenoDelCosto {
  negocio_id: string;
  producto_id?: string | null;
  paso_id?: string | null;
  agente: string;
}

export interface FilaDeCosto extends DuenoDelCosto {
  servicio: ServicioDeApi;
  tipo: TipoDeLlamada;
  modelo?: string | null;
  tokens_entrada?: number | null;
  tokens_salida?: number | null;
  imagenes?: number | null;
  creditos?: number | null;
  costo_usd: number | null;
  /** Hecha con la clave gratuita de Gemini: no cuesta. */
  gratuita?: boolean;
}

/**
 * Anota una llamada en crearticulo.costos_api. Nunca lanza: si no se puede
 * guardar, se avisa en el registro de la función y el agente sigue.
 */
export async function registrarCosto(db: SupabaseClient<any, any, any>, fila: FilaDeCosto): Promise<void> {
  try {
    const { error } = await db.from('costos_api').insert({
      negocio_id: fila.negocio_id,
      producto_id: fila.producto_id ?? null,
      paso_id: fila.paso_id ?? null,
      agente: fila.agente,
      servicio: fila.servicio,
      tipo: fila.tipo,
      modelo: fila.modelo ?? null,
      tokens_entrada: fila.tokens_entrada ?? null,
      tokens_salida: fila.tokens_salida ?? null,
      imagenes: fila.imagenes ?? null,
      creditos: fila.creditos ?? null,
      costo_usd: fila.gratuita ? 0 : fila.costo_usd,
      gratuita: fila.gratuita ?? false,
      precios_del: COSTOS_REVISADOS_EL,
    });
    if (error) console.error('No se pudo anotar el costo', error.message);
  } catch (e) {
    console.error('No se pudo anotar el costo', (e as Error).message);
  }
}

/** Para pasar a clienteModelo: anota cada llamada de texto a Gemini con su costo (0 si fue con la clave gratuita). */
export function anotadorDeCostos(db: SupabaseClient<any, any, any>, dueno: DuenoDelCosto): (uso: UsoDeModelo) => Promise<void> {
  return (uso) => registrarCosto(db, {
    ...dueno,
    servicio: 'gemini',
    tipo: 'texto',
    modelo: uso.modelo,
    tokens_entrada: uso.tokens_entrada,
    tokens_salida: uso.tokens_salida,
    costo_usd: uso.gratuita ? 0 : costoDeTextoGemini(uso),
    gratuita: uso.gratuita ?? false,
  });
}

/** El anotador de un paso de agente: el negocio, el producto y el paso salen del paso. */
export function costosDelPaso(
  db: SupabaseClient<any, any, any>,
  paso: { id: string; negocio_id: string; producto_id?: string | null },
  agente: string,
): (uso: UsoDeModelo) => Promise<void> {
  return anotadorDeCostos(db, { negocio_id: paso.negocio_id, producto_id: paso.producto_id ?? null, paso_id: paso.id, agente });
}
