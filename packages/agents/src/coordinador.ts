import { ErrorDeTransicion } from './errores.ts';

/**
 * Máquina de estados del Coordinador. Es pura: recibe el estado de la
 * ejecución y un evento, y devuelve el estado nuevo y las acciones que hay que
 * hacer (encolar un agente, esperar al dueño...). Quien la usa (la Edge
 * Function o el modo demo) ejecuta esas acciones y guarda el estado.
 *
 * Reglas de la iteración 1:
 * - Nada pasa a la estructura del catálogo sin una marca aprobada (HU04).
 * - Rechazar exige un comentario, y el Estratega propone otra versión con ese
 *   comentario (HU05).
 * - Tras 3 rechazos se ofrece editar la marca a mano (HU05).
 * - Un paso que falla se reintenta hasta su máximo de intentos; después la
 *   ejecución queda fallida y se avisa al dueño (US-CRE-12).
 */

export const ETAPAS = [
  'marca',
  'aprobacion_marca',
  'estructura',
  'fichas',
  'imagenes',
  'revision_imagenes',
  'exportacion',
  'terminada',
] as const;
export type Etapa = (typeof ETAPAS)[number];

export type EstadoEjecucion = 'activa' | 'espera_dueno' | 'completada' | 'fallida' | 'cancelada';

export const AGENTES = [
  'estratega',
  'taxonomo',
  'redactor',
  'investigador',
  'disenador',
  'maquetador',
  'community_manager',
  'revisor',
  'buscador',
] as const;
export type Agente = (typeof AGENTES)[number];

export const RECHAZOS_ANTES_DE_EDICION_MANUAL = 3;

export interface EstadoCoordinador {
  etapa: Etapa;
  estado: EstadoEjecucion;
  rechazos_marca: number;
}

export type Evento =
  | { tipo: 'iniciar' }
  | { tipo: 'paso_listo'; agente: Agente }
  | { tipo: 'paso_fallo'; agente: Agente; intentos: number; max_intentos: number; error?: string }
  | { tipo: 'marca_aprobada' }
  | { tipo: 'marca_rechazada'; comentario: string }
  | { tipo: 'pedir_otra_propuesta' }
  | { tipo: 'marca_manual' }
  | { tipo: 'cancelar' };

export type Accion =
  | { tipo: 'encolar'; agente: Agente; feedback?: string }
  | { tipo: 'reintentar'; agente: Agente }
  | { tipo: 'esperar_dueno'; motivo: 'aprobar_marca' }
  | { tipo: 'ofrecer_edicion_manual' }
  | { tipo: 'avisar_fallo'; agente: Agente; error?: string };

export interface Transicion {
  estado: EstadoCoordinador;
  acciones: Accion[];
}

export const ESTADO_INICIAL: EstadoCoordinador = { etapa: 'marca', estado: 'activa', rechazos_marca: 0 };

function exigir(condicion: boolean, mensaje: string): asserts condicion {
  if (!condicion) throw new ErrorDeTransicion(mensaje);
}

export function transicion(actual: EstadoCoordinador | null, evento: Evento): Transicion {
  if (evento.tipo === 'iniciar') {
    exigir(actual === null || ['completada', 'fallida', 'cancelada'].includes(actual.estado),
      'Ya hay una ejecución en curso para este negocio');
    return { estado: { ...ESTADO_INICIAL }, acciones: [{ tipo: 'encolar', agente: 'estratega' }] };
  }

  exigir(actual !== null, 'No hay una ejecución en curso');
  exigir(actual.estado === 'activa' || actual.estado === 'espera_dueno',
    `La ejecución está ${actual.estado} y no admite cambios`);

  switch (evento.tipo) {
    case 'cancelar':
      return { estado: { ...actual, estado: 'cancelada' }, acciones: [] };

    case 'paso_listo':
      if (evento.agente === 'estratega') {
        exigir(actual.etapa === 'marca', 'El Estratega terminó fuera de la etapa de marca');
        return {
          estado: { ...actual, etapa: 'aprobacion_marca', estado: 'espera_dueno' },
          acciones: [{ tipo: 'esperar_dueno', motivo: 'aprobar_marca' }],
        };
      }
      // Las etapas siguientes llegan en la iteración 2.
      throw new ErrorDeTransicion(`Todavía no se coordina al agente ${evento.agente}`);

    case 'paso_fallo':
      exigir(actual.estado === 'activa', 'Llegó un fallo de agente con la ejecución detenida');
      if (evento.intentos < evento.max_intentos) {
        return { estado: actual, acciones: [{ tipo: 'reintentar', agente: evento.agente }] };
      }
      return {
        estado: { ...actual, estado: 'fallida' },
        acciones: [{ tipo: 'avisar_fallo', agente: evento.agente, error: evento.error }],
      };

    case 'marca_aprobada':
      exigir(actual.etapa === 'aprobacion_marca', 'No hay una marca esperando aprobación');
      return {
        estado: { ...actual, etapa: 'estructura', estado: 'activa' },
        acciones: [{ tipo: 'encolar', agente: 'taxonomo' }],
      };

    case 'marca_rechazada': {
      exigir(actual.etapa === 'aprobacion_marca', 'No hay una marca esperando aprobación');
      const comentario = evento.comentario.trim();
      exigir(comentario.length > 0, 'Para pedir cambios hace falta un comentario');
      const rechazos = actual.rechazos_marca + 1;
      if (rechazos >= RECHAZOS_ANTES_DE_EDICION_MANUAL) {
        return {
          estado: { ...actual, rechazos_marca: rechazos, estado: 'espera_dueno' },
          acciones: [{ tipo: 'ofrecer_edicion_manual' }],
        };
      }
      return {
        estado: { ...actual, rechazos_marca: rechazos, etapa: 'marca', estado: 'activa' },
        acciones: [{ tipo: 'encolar', agente: 'estratega', feedback: comentario }],
      };
    }

    case 'pedir_otra_propuesta':
      exigir(actual.etapa === 'aprobacion_marca', 'No hay una marca esperando aprobación');
      return {
        estado: { ...actual, etapa: 'marca', estado: 'activa' },
        acciones: [{ tipo: 'encolar', agente: 'estratega' }],
      };

    case 'marca_manual':
      exigir(actual.etapa === 'aprobacion_marca', 'La marca solo se edita a mano mientras espera aprobación');
      return {
        estado: { ...actual, estado: 'espera_dueno' },
        acciones: [{ tipo: 'esperar_dueno', motivo: 'aprobar_marca' }],
      };
  }
}

export function edicionManualDisponible(estado: EstadoCoordinador): boolean {
  return estado.etapa === 'aprobacion_marca' && estado.rechazos_marca >= RECHAZOS_ANTES_DE_EDICION_MANUAL;
}

/** Guardia para cualquier agente posterior a la marca: sin marca aprobada no se arranca. */
export function puedeArrancarDespuesDeMarca(marcas: { estado: string }[]): boolean {
  return marcas.some((m) => m.estado === 'aprobada');
}

export function versionSiguiente(marcas: { version: number }[]): number {
  return marcas.reduce((max, m) => Math.max(max, m.version), 0) + 1;
}
