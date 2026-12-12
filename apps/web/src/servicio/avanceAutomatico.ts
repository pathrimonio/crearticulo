import type { Situacion } from './tipos.ts';

/**
 * El equipo sigue solo: cuando el coordinador espera al dueño, se da por
 * aprobado lo que el equipo dejó listo y se sigue. El dueño puede cambiar
 * cualquier cosa después, o pedir revisar cada paso antes de seguir.
 */
export type AccionAutomatica =
  | { tipo: 'aprobar_marca'; marcaId: string; clave: string }
  | { tipo: 'fichas_revisadas'; clave: string }
  | { tipo: 'imagenes_revisadas'; clave: string };

/** Qué haría el dueño ahora para que el equipo siga, o null si no hace falta nada. */
export function accionAutomatica(situacion: Situacion): AccionAutomatica | null {
  const ejecucion = situacion.ejecucion;
  if (!ejecucion || ejecucion.estado !== 'espera_dueno') return null;
  // La clave cambia si llegan pasos nuevos (por ejemplo, un producto agregado), para volver a seguir.
  const vuelta = `${ejecucion.etapa}:${situacion.pasos.length}`;
  switch (ejecucion.etapa) {
    case 'aprobacion_marca': {
      const propuesta = [...situacion.marcas]
        .filter((m) => m.estado === 'propuesta')
        .sort((a, b) => b.version - a.version)[0];
      return propuesta ? { tipo: 'aprobar_marca', marcaId: propuesta.id, clave: `marca:${propuesta.id}` } : null;
    }
    case 'fichas':
      return { tipo: 'fichas_revisadas', clave: vuelta };
    case 'revision_imagenes': {
      // Si el Redactor o el Diseñador todavía trabajan en algo (un producto nuevo), se espera a que terminen.
      const enMarcha = situacion.pasos.some((p) => (p.agente === 'disenador' || p.agente === 'redactor')
        && (p.estado === 'en_cola' || p.estado === 'trabajando' || (p.estado === 'fallo' && p.intentos < p.max_intentos)));
      return enMarcha ? null : { tipo: 'imagenes_revisadas', clave: vuelta };
    }
    default:
      return null;
  }
}
