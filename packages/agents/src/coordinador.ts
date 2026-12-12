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
 *
 * Reglas de la iteración 2:
 * - Con la marca aprobada, el Taxónomo ordena el catálogo (HU06).
 * - Después, el Redactor escribe una ficha por producto, cada una en su paso
 *   (N1). Cuando no queda ninguna pendiente, el dueño revisa las fichas.
 * - Cuando el dueño da por revisadas las fichas, sigue la etapa de imágenes.
 *
 * Productos de marca comercial:
 * - Con la marca aprobada, mientras el Taxónomo ordena el catálogo, el
 *   Buscador investiga cada producto marcado como comercial (fotos de la marca
 *   y características). Las fichas empiezan cuando terminaron los dos, para que
 *   el Redactor use lo encontrado. Si no hay productos comerciales, no se
 *   encola nada y todo sigue como antes.
 *
 * Reglas de la iteración 3:
 * - El Diseñador prepara una pieza por producto (HU07). Cuando no queda
 *   ninguna pendiente, el dueño revisa las imágenes (HU09).
 * - En la revisión, el dueño puede pedir otra pieza para un producto con un
 *   comentario; eso pone en cola un paso del Diseñador solo para ese producto
 *   y la ejecución sigue esperando al dueño.
 * - El catálogo solo se arma cuando el dueño decidió todas las piezas y no
 *   queda ninguna rehaciéndose.
 *
 * Productos agregados después:
 * - Desde las fichas, el dueño puede registrar un producto nuevo. Sigue el
 *   mismo camino que los demás: el Redactor escribe su ficha y, si la etapa de
 *   imágenes ya empezó, el Diseñador prepara su pieza.
 * - Si el catálogo ya estaba armado, vuelve a la revisión de imágenes para
 *   que el dueño apruebe la pieza nueva; al terminar, se arma otra vez.
 * - Mientras se arma el catálogo no se agregan productos.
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

export type MotivoDeEspera = 'aprobar_marca' | 'revisar_fichas' | 'revisar_imagenes';

/** Agentes que hacen un paso por cada producto o servicio. */
export const AGENTES_POR_PRODUCTO: Agente[] = ['buscador', 'redactor', 'disenador'];

/**
 * Agentes que trabajan a la vez en la etapa de estructura. Las fichas empiezan
 * cuando no queda ningún paso suyo sin terminar.
 */
export const AGENTES_DE_ESTRUCTURA: Agente[] = ['taxonomo', 'buscador'];

export interface EstadoCoordinador {
  etapa: Etapa;
  estado: EstadoEjecucion;
  rechazos_marca: number;
}

export type Evento =
  | { tipo: 'iniciar' }
  | {
      tipo: 'paso_listo';
      agente: Agente;
      /**
       * Para los agentes que trabajan por producto: cuántos pasos suyos faltan
       * terminar. Para el Taxónomo y el Buscador: cuántos pasos de los dos.
       */
      pendientes?: number;
      /** El producto del paso, para los agentes que trabajan por producto. */
      producto_id?: string | null;
    }
  | { tipo: 'paso_fallo'; agente: Agente; producto_id?: string | null; intentos: number; max_intentos: number; error?: string }
  | { tipo: 'marca_aprobada' }
  | { tipo: 'marca_rechazada'; comentario: string }
  | { tipo: 'pedir_otra_propuesta' }
  | { tipo: 'marca_manual' }
  | { tipo: 'fichas_revisadas' }
  /** El dueño pide otra pieza para un producto (HU09). */
  | { tipo: 'pieza_rehacer'; producto_id: string; comentario: string }
  /** El dueño terminó de revisar las imágenes. */
  | { tipo: 'imagenes_revisadas'; por_decidir: number; rehaciendo: number }
  /** El dueño pide intentar de nuevo lo que falló, sin empezar desde cero. */
  | { tipo: 'reintentar_fallidos' }
  /** El dueño registró un producto nuevo; categoria_id es la sección que eligió, si eligió una. */
  | { tipo: 'producto_agregado'; producto_id: string; categoria_id?: string | null }
  | { tipo: 'cancelar' };

export type Accion =
  | { tipo: 'encolar'; agente: Agente; feedback?: string }
  /**
   * Un paso por cada producto activo del negocio. Con solo_comerciales, solo
   * para los productos de marca comercial; si no hay ninguno, no se encola nada.
   */
  | { tipo: 'encolar_por_producto'; agente: Agente; solo_comerciales?: boolean }
  /** Un paso para un solo producto, con lo que pidió el dueño o la sección que eligió. */
  | { tipo: 'encolar_producto'; agente: Agente; producto_id: string; feedback?: string; categoria_id?: string }
  | { tipo: 'reintentar'; agente: Agente; producto_id?: string | null }
  /** Vuelve a poner en cola, con los intentos en cero, todos los pasos fallidos de la ejecución. */
  | { tipo: 'reintentar_fallidos' }
  | { tipo: 'esperar_dueno'; motivo: MotivoDeEspera }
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
  if (evento.tipo === 'reintentar_fallidos') {
    exigir(actual.estado === 'fallida', 'No hay nada que reintentar');
    return { estado: { ...actual, estado: 'activa' }, acciones: [{ tipo: 'reintentar_fallidos' }] };
  }
  if (evento.tipo === 'producto_agregado') return agregarProducto(actual, evento);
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
      if (evento.agente === 'taxonomo' || evento.agente === 'buscador') {
        // Una búsqueda que termina tarde (por ejemplo, tras un reintento) ya no cambia nada.
        if (evento.agente === 'buscador' && actual.etapa !== 'estructura') return { estado: actual, acciones: [] };
        exigir(actual.etapa === 'estructura', 'El Taxónomo terminó fuera de la etapa de estructura');
        // Las fichas esperan a que terminen el Taxónomo y todas las búsquedas.
        if ((evento.pendientes ?? 0) > 0) return { estado: actual, acciones: [] };
        return {
          estado: { ...actual, etapa: 'fichas', estado: 'activa' },
          acciones: [{ tipo: 'encolar_por_producto', agente: 'redactor' }],
        };
      }
      if (evento.agente === 'redactor') {
        // La ficha de un producto agregado con las imágenes ya empezadas: sigue su pieza.
        if ((actual.etapa === 'imagenes' || actual.etapa === 'revision_imagenes') && evento.producto_id) {
          return { estado: actual, acciones: [{ tipo: 'encolar_producto', agente: 'disenador', producto_id: evento.producto_id }] };
        }
        exigir(actual.etapa === 'fichas', 'El Redactor terminó fuera de la etapa de fichas');
        // Dos fichas pueden terminar a la vez: la segunda ya no cambia nada.
        if (actual.estado === 'espera_dueno' || (evento.pendientes ?? 0) > 0) return { estado: actual, acciones: [] };
        return {
          estado: { ...actual, estado: 'espera_dueno' },
          acciones: [{ tipo: 'esperar_dueno', motivo: 'revisar_fichas' }],
        };
      }
      if (evento.agente === 'disenador') {
        // Una pieza rehecha durante la revisión no cambia la etapa.
        if (actual.etapa === 'revision_imagenes') return { estado: actual, acciones: [] };
        exigir(actual.etapa === 'imagenes', 'El Diseñador terminó fuera de la etapa de imágenes');
        if ((evento.pendientes ?? 0) > 0) return { estado: actual, acciones: [] };
        return {
          estado: { ...actual, etapa: 'revision_imagenes', estado: 'espera_dueno' },
          acciones: [{ tipo: 'esperar_dueno', motivo: 'revisar_imagenes' }],
        };
      }
      if (evento.agente === 'maquetador') {
        // HU10: con los pies de publicación escritos, el catálogo queda listo para descargar.
        exigir(actual.etapa === 'exportacion', 'El Maquetador terminó fuera de la etapa de exportación');
        return { estado: { ...actual, etapa: 'terminada', estado: 'completada' }, acciones: [] };
      }
      throw new ErrorDeTransicion(`Todavía no se coordina al agente ${evento.agente}`);

    case 'paso_fallo':
      if (actual.etapa === 'revision_imagenes' && (evento.agente === 'disenador' || evento.agente === 'redactor')) {
        // Falló una pieza que el dueño pidió rehacer, o la ficha o la pieza de
        // un producto agregado: se reintenta, y si se agotan los intentos se
        // queda como estaba sin detener la revisión.
        if (evento.intentos < evento.max_intentos && evento.producto_id) {
          return {
            estado: actual,
            acciones: [{ tipo: 'reintentar', agente: evento.agente, producto_id: evento.producto_id }],
          };
        }
        return { estado: actual, acciones: [] };
      }
      exigir(actual.estado === 'activa', 'Llegó un fallo de agente con la ejecución detenida');
      if (evento.intentos < evento.max_intentos) {
        return {
          estado: actual,
          acciones: [evento.producto_id
            ? { tipo: 'reintentar', agente: evento.agente, producto_id: evento.producto_id }
            : { tipo: 'reintentar', agente: evento.agente }],
        };
      }
      return {
        estado: { ...actual, estado: 'fallida' },
        acciones: [{ tipo: 'avisar_fallo', agente: evento.agente, error: evento.error }],
      };

    case 'marca_aprobada':
      exigir(actual.etapa === 'aprobacion_marca', 'No hay una marca esperando aprobación');
      return {
        estado: { ...actual, etapa: 'estructura', estado: 'activa' },
        acciones: [
          { tipo: 'encolar', agente: 'taxonomo' },
          { tipo: 'encolar_por_producto', agente: 'buscador', solo_comerciales: true },
        ],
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

    case 'fichas_revisadas':
      exigir(actual.etapa === 'fichas' && actual.estado === 'espera_dueno',
        'Las fichas todavía se están escribiendo');
      return {
        estado: { ...actual, etapa: 'imagenes', estado: 'activa' },
        acciones: [{ tipo: 'encolar_por_producto', agente: 'disenador' }],
      };

    case 'pieza_rehacer': {
      exigir(actual.etapa === 'revision_imagenes', 'Las imágenes todavía no están listas para revisar');
      const comentario = evento.comentario.trim();
      exigir(comentario.length > 0, 'Para pedir otra imagen hace falta un comentario');
      return {
        estado: actual,
        acciones: [{ tipo: 'encolar_producto', agente: 'disenador', producto_id: evento.producto_id, feedback: comentario }],
      };
    }

    case 'imagenes_revisadas':
      exigir(actual.etapa === 'revision_imagenes' && actual.estado === 'espera_dueno',
        'Las imágenes todavía se están preparando');
      exigir(evento.rehaciendo === 0, 'Todavía se está preparando una imagen que pediste rehacer');
      exigir(evento.por_decidir === 0, 'Falta decidir alguna imagen');
      return {
        estado: { ...actual, etapa: 'exportacion', estado: 'activa' },
        acciones: [{ tipo: 'encolar', agente: 'maquetador' }],
      };

    case 'marca_manual':
      exigir(actual.etapa === 'aprobacion_marca', 'La marca solo se edita a mano mientras espera aprobación');
      return {
        estado: { ...actual, estado: 'espera_dueno' },
        acciones: [{ tipo: 'esperar_dueno', motivo: 'aprobar_marca' }],
      };
  }
}

/** Lo que pasa al registrar un producto nuevo, según la etapa del catálogo. */
function agregarProducto(actual: EstadoCoordinador, evento: Extract<Evento, { tipo: 'producto_agregado' }>): Transicion {
  exigir(puedeAgregarProductos(actual),
    actual.etapa === 'exportacion' && actual.estado === 'activa'
      ? 'Tu catálogo se está armando. Agrega el producto cuando termine.'
      : 'Todavía no se pueden agregar productos al catálogo');
  const redactor: Accion = {
    tipo: 'encolar_producto',
    agente: 'redactor',
    producto_id: evento.producto_id,
    ...(evento.categoria_id ? { categoria_id: evento.categoria_id } : {}),
  };
  // Con el catálogo armado, la pieza nueva se revisa antes de armarlo otra vez.
  if (actual.etapa === 'terminada') {
    return { estado: { ...actual, etapa: 'revision_imagenes', estado: 'espera_dueno' }, acciones: [redactor] };
  }
  // En la revisión de fichas, la ejecución vuelve a trabajar hasta que esté la ficha nueva.
  if (actual.etapa === 'fichas') return { estado: { ...actual, estado: 'activa' }, acciones: [redactor] };
  return { estado: actual, acciones: [redactor] };
}

/**
 * Desde que el Redactor empieza las fichas, el dueño puede registrar productos
 * nuevos, también con el catálogo ya armado. No mientras se arma ni si algo
 * falló o se canceló.
 */
export function puedeAgregarProductos(estado: EstadoCoordinador | null): boolean {
  if (!estado) return false;
  if (estado.etapa === 'terminada') return estado.estado === 'completada';
  return ['fichas', 'imagenes', 'revision_imagenes'].includes(estado.etapa)
    && (estado.estado === 'activa' || estado.estado === 'espera_dueno');
}

/** Qué espera del dueño la ejecución, si espera algo. */
export function motivoDeEspera(estado: EstadoCoordinador | null): MotivoDeEspera | null {
  if (!estado || estado.estado !== 'espera_dueno') return null;
  if (estado.etapa === 'aprobacion_marca') return 'aprobar_marca';
  if (estado.etapa === 'fichas') return 'revisar_fichas';
  if (estado.etapa === 'revision_imagenes') return 'revisar_imagenes';
  return null;
}

/** Desde la etapa de fichas en adelante, el dueño puede editar fichas y mover productos de sección. */
export function fichasEditables(estado: EstadoCoordinador | null): boolean {
  if (!estado) return false;
  return ETAPAS.indexOf(estado.etapa) >= ETAPAS.indexOf('fichas') && estado.estado !== 'cancelada';
}

/** HU10: los formatos de descarga. El zip junta los JPG de todos los productos. */
export const TIPOS_DE_EXPORTACION = ['pdf', 'jpg', 'xlsx', 'zip'] as const;
export type TipoDeExportacion = (typeof TIPOS_DE_EXPORTACION)[number];

/** Se descarga cuando el Maquetador terminó: el catálogo ya está completo. */
export function puedeExportar(estado: EstadoCoordinador | null): boolean {
  return estado !== null && estado.etapa === 'terminada' && estado.estado === 'completada';
}

/**
 * El dueño puede ajustar a mano los colores, las tipografías, la presentación
 * y el tono de cualquier propuesta mientras espera su aprobación, sin pedir
 * cambios primero (lienzo FIA-2026-6808: "marca ajustable a mano").
 */
export function edicionManualDisponible(estado: EstadoCoordinador): boolean {
  return estado.etapa === 'aprobacion_marca' && estado.estado === 'espera_dueno';
}

/** HU05: tras 3 rechazos ya no se escribe otra propuesta sola; se le ofrece editarla o pedir otra. */
export function edicionOfrecidaTrasRechazos(estado: EstadoCoordinador): boolean {
  return estado.etapa === 'aprobacion_marca' && estado.rechazos_marca >= RECHAZOS_ANTES_DE_EDICION_MANUAL;
}

/** Guardia para cualquier agente posterior a la marca: sin marca aprobada no se arranca. */
export function puedeArrancarDespuesDeMarca(marcas: { estado: string }[]): boolean {
  return marcas.some((m) => m.estado === 'aprobada');
}

export function versionSiguiente(marcas: { version: number }[]): number {
  return marcas.reduce((max, m) => Math.max(max, m.version), 0) + 1;
}
