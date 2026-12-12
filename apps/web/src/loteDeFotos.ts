import { costoDeEscena, montoEnDolares, problemaDeFotoSubida, quedanEscenas, type NivelDeDetalle } from '@crearticulo/agents';
import { leerPrecio } from './borrador.ts';
import type { CategoriaGuardada, EscenaConUrl, PiezaGuardada, ProductoGuardado, ProductoNuevo } from './servicio/tipos.ts';

/**
 * Varios productos de una vez en la conversación con Catalia: la persona
 * manda varias fotos juntas (o pide agregar varios productos en palabras) y
 * Catalia le pregunta por cada uno qué es, a cuánto lo vende, en qué sección
 * va y si tiene un nombre comercial. Después puede darles a varias fotos un
 * mismo estilo de foto de catálogo.
 */

/** Cuántas fotos entran en un lote: más se hace largo de llenar en el celular. */
export const FOTOS_POR_LOTE = 12;

/** Lo que se elige en "¿En qué sección va?" para escribir una sección nueva. */
export const SECCION_NUEVA = 'nueva';
/** Lo que se elige para dejarlo sin sección por ahora. */
export const SIN_SECCION = 'ninguna';

/** Un producto del lote, con lo que la persona va contestando. La foto (el archivo) no se guarda aquí. */
export interface FilaDeLote {
  clave: string;
  tipo: 'producto' | 'servicio';
  /** El nombre del archivo, si vino con foto: sirve para pedirla de nuevo si se recarga la página. */
  foto: string | null;
  nombre: string;
  precio: string;
  notas: string;
  /** El id de una sección, SECCION_NUEVA o SIN_SECCION; vacío: todavía no eligió. */
  seccion: string;
  seccion_nueva: string;
  /** Si sabe el nombre comercial (marca y modelo); null: no contestó, cuenta como que no. */
  comercial: boolean | null;
  marca_modelo: string;
}

export function filaDeLote(clave: string, datos: Partial<Omit<FilaDeLote, 'clave'>> = {}): FilaDeLote {
  return { clave, tipo: 'producto', foto: null, nombre: '', precio: '', notas: '', seccion: '', seccion_nueva: '', comercial: null, marca_modelo: '', ...datos };
}

/** Separa las fotos que se pueden subir de las que no, con el motivo en palabras. */
export function revisarFotosDelLote<T extends { name: string; type: string; size: number }>(archivos: T[]): { aceptadas: T[]; problemas: string[]; sobran: number } {
  const aceptadas: T[] = [];
  const problemas: string[] = [];
  for (const archivo of archivos) {
    const problema = problemaDeFotoSubida(archivo);
    if (problema) problemas.push(`${archivo.name}: ${problema.charAt(0).toLocaleLowerCase('es')}${problema.slice(1)}`);
    else aceptadas.push(archivo);
  }
  return { aceptadas: aceptadas.slice(0, FOTOS_POR_LOTE), problemas, sobran: Math.max(0, aceptadas.length - FOTOS_POR_LOTE) };
}

/** Cómo llamar a una fila en los avisos: su nombre o "la foto 2". */
export function nombreDeFila(fila: FilaDeLote, indice: number): string {
  return fila.nombre.trim() || (fila.foto ? `la foto ${indice + 1}` : `el producto ${indice + 1}`);
}

/** Lo primero que falta en una fila, en palabras de la persona; null si está lista. */
export function problemaDeFila(fila: FilaDeLote, indice: number, conFoto: boolean): string | null {
  const quien = nombreDeFila(fila, indice);
  if (fila.foto && !conFoto) return `Vuelve a elegir la foto de ${quien}: se perdió al recargar la página.`;
  if (!fila.nombre.trim()) return `Escribe qué es ${quien}.`;
  if (fila.nombre.trim().length > 80) return `El nombre de ${quien} admite hasta 80 caracteres.`;
  if (Number.isNaN(leerPrecio(fila.precio))) return `Escribe el precio de ${quien} solo con números, por ejemplo 25.50, o déjalo vacío.`;
  if (!fila.seccion) return `Elige en qué sección va ${quien}.`;
  if (fila.seccion === SECCION_NUEVA && !fila.seccion_nueva.trim()) return `Escribe el nombre de la sección nueva para ${quien}.`;
  if (fila.tipo === 'producto' && fila.comercial && !fila.marca_modelo.trim()) return `Escribe la marca y el modelo de ${quien}, o elige que no lo sabes.`;
  if (fila.marca_modelo.trim().length > 120) return `La marca y el modelo de ${quien} admiten hasta 120 caracteres.`;
  return null;
}

/** Las secciones nuevas que pidió el lote, sin repetir (y sin las que ya existen con ese nombre). */
export function seccionesNuevas(filas: FilaDeLote[], existentes: Pick<CategoriaGuardada, 'nombre'>[]): string[] {
  const ya = new Set(existentes.map((c) => c.nombre.trim().toLocaleLowerCase('es')));
  const nuevas = new Map<string, string>();
  for (const f of filas) {
    if (f.seccion !== SECCION_NUEVA) continue;
    const nombre = f.seccion_nueva.trim().replace(/\s+/g, ' ');
    const clave = nombre.toLocaleLowerCase('es');
    if (nombre && !ya.has(clave) && !nuevas.has(clave)) nuevas.set(clave, nombre);
  }
  return [...nuevas.values()];
}

/** El id de la sección de una fila, con las secciones (incluidas las recién creadas) por nombre. */
export function seccionDeFila(fila: FilaDeLote, secciones: Pick<CategoriaGuardada, 'id' | 'nombre'>[]): string | null {
  if (fila.seccion === SIN_SECCION || !fila.seccion) return null;
  if (fila.seccion !== SECCION_NUEVA) return fila.seccion;
  const buscada = fila.seccion_nueva.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
  return secciones.find((c) => c.nombre.trim().toLocaleLowerCase('es') === buscada)?.id ?? null;
}

/** Una fila lista, como producto nuevo para el servicio. */
export function productoDeFila(fila: FilaDeLote, categoriaId: string | null, foto: File | null): ProductoNuevo {
  const marca = fila.tipo === 'producto' && fila.comercial ? fila.marca_modelo.trim() : '';
  const notas = fila.notas.trim();
  return {
    tipo: fila.tipo,
    nombre: fila.nombre.trim(),
    precio: leerPrecio(fila.precio),
    categoria_id: categoriaId,
    ...(notas ? { notas_dueno: notas } : {}),
    ...(marca ? { marca_modelo: marca } : {}),
    ...(foto ? { foto } : {}),
  };
}

/** Por qué una foto todavía no puede recibir un estilo; null si puede. */
export function motivoSinEstilo(producto: Pick<ProductoGuardado, 'id'>, piezas: Pick<PiezaGuardada, 'producto_id'>[], escenas: Record<string, Pick<EscenaConUrl, 'estado'>[]> | undefined): string | null {
  if (!piezas.some((p) => p.producto_id === producto.id)) return 'Preparando su imagen';
  if (quedanEscenas(escenas?.[producto.id] ?? []) === 0) return 'Ya tiene 3 imágenes con IA';
  return null;
}

/** Lo que cuesta dar un estilo a varias fotos: una escena por foto, al nivel que usa el negocio. */
export function costoDelEstilo(fotos: number, nivel: NivelDeDetalle): string {
  return montoEnDolares(costoDeEscena(nivel) * fotos);
}

/** "1 foto", "3 fotos". */
export function fotos(n: number): string {
  return `${n} ${n === 1 ? 'foto' : 'fotos'}`;
}
