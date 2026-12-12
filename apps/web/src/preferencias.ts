/**
 * Lo que el dueño elige y conviene recordar entre visitas, en este navegador:
 * si quiere revisar cada paso del equipo, desde qué semana usa el plan semanal
 * y la oferta de la semana que tiene puesta.
 */

import { CANTIDADES_POR_PAGINA, DISENO, esDiseno, type IdDeDiseno } from '@crearticulo/templates';

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const CLAVE_REVISAR_CADA_PASO = 'crearticulo:revisar-cada-paso';

/** Por omisión el equipo sigue solo, sin paradas. */
export function revisaCadaPaso(almacen: Almacen = localStorage): boolean {
  try {
    return almacen.getItem(CLAVE_REVISAR_CADA_PASO) === '1';
  } catch {
    return false;
  }
}

export function guardarRevisarCadaPaso(valor: boolean, almacen: Almacen = localStorage) {
  try {
    if (valor) almacen.setItem(CLAVE_REVISAR_CADA_PASO, '1');
    else almacen.removeItem(CLAVE_REVISAR_CADA_PASO);
  } catch {
    // Sin almacenamiento, la elección dura lo que dure la página.
  }
}

function leer<T>(almacen: Almacen, clave: string): T | null {
  try {
    return JSON.parse(almacen.getItem(clave) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function escribir(almacen: Almacen, clave: string, valor: unknown) {
  try {
    if (valor === null) almacen.removeItem(clave);
    else almacen.setItem(clave, JSON.stringify(valor));
  } catch {
    // Igual que arriba.
  }
}

const fechaLocal = (fecha: Date) => {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
};

/**
 * Qué semana de uso es esta: 0 la primera vez que el dueño ve su plan, 1 la
 * siguiente… Así cada semana el plan empieza en otro producto.
 */
export function semanaDeUso(negocioId: string, lunes: Date, almacen: Almacen = localStorage): number {
  const clave = `crearticulo:primera-semana:${negocioId}`;
  const guardada = leer<string>(almacen, clave);
  const [a, m, d] = (guardada ?? '').split('-').map(Number);
  if (!a || !m || !d) {
    escribir(almacen, clave, fechaLocal(lunes));
    return 0;
  }
  const primera = new Date(a, m - 1, d);
  const dias = Math.round((lunes.getTime() - primera.getTime()) / 86_400_000);
  return Math.max(0, Math.floor(dias / 7));
}

export interface OfertaGuardada {
  producto_id: string;
  precio: number;
  /** El precio que tenía antes de la oferta, para volver a él. */
  antes: number | null;
  /** AAAA-MM-DD: el domingo en que termina. */
  hasta: string;
}

export function leerOferta(negocioId: string, almacen: Almacen = localStorage): OfertaGuardada | null {
  const oferta = leer<OfertaGuardada>(almacen, `crearticulo:oferta:${negocioId}`);
  if (!oferta || typeof oferta.producto_id !== 'string' || typeof oferta.precio !== 'number') return null;
  return oferta;
}

/** La oferta ya pasó su domingo. */
export const ofertaVencida = (oferta: OfertaGuardada, hoy = new Date()) => oferta.hasta < fechaLocal(hoy);

export function guardarOferta(negocioId: string, oferta: OfertaGuardada | null, almacen: Almacen = localStorage) {
  escribir(almacen, `crearticulo:oferta:${negocioId}`, oferta);
}

/** El domingo de la semana de `hoy`, en que termina una oferta puesta hoy. */
export function domingoDe(hoy: Date): string {
  const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  fecha.setDate(fecha.getDate() + ((7 - fecha.getDay()) % 7));
  return fechaLocal(fecha);
}

/** Lo que el dueño puede pedir que su equipo le entregue (FIA-9). */
export const ENTREGABLES = ['pdf', 'posts', 'historias', 'fichas', 'excel', 'plan'] as const;
export type Entregable = (typeof ENTREGABLES)[number];

/** 0: los que pone el diseño; si no, cuántos productos van en cada página del PDF. */
export type PaginasDelCatalogo = number;

export interface EleccionDeEntregas {
  entregables: Entregable[];
  /** El diseño del catálogo en PDF; null: el que el equipo eligió para la marca. */
  diseno: IdDeDiseno | null;
  paginas: PaginasDelCatalogo;
}

/** Lo que recibe quien no elige nada: lo de siempre (catálogo, posts, historias y plan). */
export const ENTREGAS_POR_OMISION: EleccionDeEntregas = { entregables: ['pdf', 'posts', 'historias', 'plan'], diseno: null, paginas: 0 };

/** El pedido todavía no tiene negocio: lo elegido espera aquí hasta que se crea. */
export const NEGOCIO_NUEVO = 'nuevo';

const claveDeEntregas = (negocioId: string) => `crearticulo:entregas:${negocioId}`;

/** Limpia lo leído: solo entregables conocidos, sin repetir, y al menos uno. */
export function normalizarEntregas(valor: unknown): EleccionDeEntregas {
  const v = (valor ?? {}) as Partial<EleccionDeEntregas>;
  const lista = Array.isArray(v.entregables) ? v.entregables : [];
  const entregables = ENTREGABLES.filter((e) => lista.includes(e));
  const diseno = esDiseno(v.diseno) ? v.diseno : null;
  // Sin diseño elegido vale cualquier cantidad que algún diseño ofrezca; con diseño, solo las suyas.
  const permitidas = diseno ? DISENO[diseno].porPagina : CANTIDADES_POR_PAGINA;
  const paginas = typeof v.paginas === 'number' && permitidas.includes(v.paginas) ? v.paginas : 0;
  return { entregables: entregables.length > 0 ? entregables : [...ENTREGAS_POR_OMISION.entregables], diseno, paginas };
}

export function leerEntregas(negocioId: string, almacen: Almacen = localStorage): EleccionDeEntregas {
  const guardada = leer<EleccionDeEntregas>(almacen, claveDeEntregas(negocioId));
  return guardada ? normalizarEntregas(guardada) : { ...ENTREGAS_POR_OMISION, entregables: [...ENTREGAS_POR_OMISION.entregables] };
}

export function guardarEntregas(negocioId: string, eleccion: EleccionDeEntregas, almacen: Almacen = localStorage) {
  escribir(almacen, claveDeEntregas(negocioId), normalizarEntregas(eleccion));
}

/** Al crear el negocio, lo elegido en el pedido pasa a ser suyo. */
export function pasarEntregasAlNegocio(negocioId: string, almacen: Almacen = localStorage) {
  const pendiente = leer<EleccionDeEntregas>(almacen, claveDeEntregas(NEGOCIO_NUEVO));
  if (pendiente) guardarEntregas(negocioId, pendiente, almacen);
  escribir(almacen, claveDeEntregas(NEGOCIO_NUEVO), null);
}
