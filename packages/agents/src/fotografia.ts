import { z } from 'zod';
import { extraerJson, type ClienteModelo, type ImagenParaModelo } from './estratega.ts';

/**
 * Dirección de fotografía del catálogo. Dos pasos con la clave gratuita de
 * Gemini (texto con visión), para que las escenas con IA se vean como una
 * sola sesión de fotos y el producto no cambie:
 *
 * 1. El director de fotografía mira las fotos de los productos del negocio una
 *    vez y fija un estilo fotográfico para todo el catálogo: fondo, luz,
 *    sombras, encuadre y tonos. Se guarda con la marca aprobada y lo usa cada
 *    escena.
 * 2. La revisión de fidelidad compara la foto original del producto con la
 *    escena generada y avisa al dueño, en palabras simples, si cambió la
 *    forma, el color, los botones, las etiquetas u otro detalle.
 */

const Linea = z.string().trim().min(3).max(220);

export const EstiloFotografico = z.object({
  fondo: Linea,
  luz: Linea,
  sombras: Linea,
  encuadre: Linea,
  /** El tratamiento de color de todas las fotos. */
  tonos: Linea,
  /** Una o dos frases en español para el dueño: cómo se verá su catálogo. */
  descripcion: z.string().trim().min(3).max(240),
});
export type EstiloFotografico = z.infer<typeof EstiloFotografico>;

/** Lo que se guarda con la marca: el estilo y con cuántas fotos se definió. */
export const EstiloFotograficoGuardado = EstiloFotografico.extend({
  fotos: z.number().int().min(0),
  definido_el: z.string(),
});
export type EstiloFotograficoGuardado = z.infer<typeof EstiloFotograficoGuardado>;

/** Hasta cuántas fotos mira el director: una por producto. */
export const FOTOS_PARA_EL_DIRECTOR = 6;
/** Y cuánto pesan juntas como máximo, para no pasar el límite de un pedido a Gemini. */
export const PESO_MAXIMO_PARA_EL_DIRECTOR = 12 * 1024 * 1024;

export const INSTRUCCIONES_DEL_DIRECTOR = `Actúa como director de fotografía especializado en comercio electrónico. Te paso las fotos de los productos de un pequeño negocio (pueden ser fotos caseras) y los datos de su marca. Define un solo estilo fotográfico profesional para su catálogo, para que todas sus fotos nuevas se vean de la misma sesión.

Reglas:
- Fondos elegantes, iluminación de estudio, sombras naturales y una composición consistente.
- El estilo tiene que quedarle bien a todos sus productos y al rubro del negocio, y usar los colores de la marca con sutileza.
- Las características originales de cada producto se mantienen intactas: el estilo cambia la foto, nunca el producto.
- Escribe cada campo en español, como una indicación concreta para un fotógrafo, en una frase: fondo (color, material o tipo de superficie), luz (de dónde viene, dura o suave, temperatura), sombras (cómo caen y qué tan marcadas), encuadre (ángulo, altura de cámara y cuánto aire alrededor) y tonos (tratamiento de color de todas las fotos).
- descripcion: una o dos frases cortas para el dueño, sin términos técnicos, sobre cómo se verá su catálogo.
- No menciones marcas, textos ni logos.

Responde solo con un objeto JSON con las claves fondo, luz, sombras, encuadre, tonos y descripcion. Por ejemplo:
{"fondo":"superficie mate gris cálido que sube en curva hacia una pared lisa del mismo tono","luz":"luz de estudio suave desde arriba a la izquierda, ligeramente cálida","sombras":"sombra natural corta y difusa bajo el producto, sin sombras duras","encuadre":"producto centrado, cámara a la altura del producto en ángulo de tres cuartos, con aire generoso alrededor","tonos":"neutros cálidos, contraste medio y colores fieles","descripcion":"Tus productos van a verse sobre un fondo gris cálido, con luz suave y la misma sombra, como fotos de una sola sesión."}`;

export interface EntradaDelDirector {
  negocio: { nombre: string; rubro: string };
  marca: { estilo: string; paleta: { rol: string; hex: string }[] };
  productos: string[];
  /** Las fotos de los productos, una por producto. Puede no haber ninguna. */
  imagenes: ImagenParaModelo[];
}

export function mensajeDelDirector(entrada: EntradaDelDirector): string {
  const colores = entrada.marca.paleta.map((c) => `${c.rol} ${c.hex}`).join(', ');
  const productos = entrada.productos.slice(0, 20).join(', ');
  return [
    `Negocio: ${entrada.negocio.nombre}, del rubro ${entrada.negocio.rubro}.`,
    `Estilo de la marca: ${entrada.marca.estilo}. Colores: ${colores}.`,
    productos ? `Productos del catálogo: ${productos}.` : '',
    entrada.imagenes.length
      ? `Te paso ${entrada.imagenes.length === 1 ? 'la foto de un producto' : `las fotos de ${entrada.imagenes.length} productos`}.`
      : 'Todavía no hay fotos: define el estilo con el rubro y la marca.',
    'Devuelve el estilo fotográfico en JSON.',
  ].filter(Boolean).join('\n');
}

export interface ResultadoDelDirector {
  estilo: EstiloFotografico;
  llamadas: number;
}

/** El director define el estilo. Si la respuesta no sirve, pide una vez más. */
export async function definirEstiloFotografico(cliente: ClienteModelo, entrada: EntradaDelDirector): Promise<ResultadoDelDirector> {
  let ultimo: unknown = null;
  for (let intento = 1; intento <= 2; intento++) {
    const texto = await cliente.completar({
      sistema: INSTRUCCIONES_DEL_DIRECTOR,
      mensaje: intento === 1
        ? mensajeDelDirector(entrada)
        : 'Tu respuesta anterior no tenía el formato pedido. Devuelve solo el objeto JSON con fondo, luz, sombras, encuadre, tonos y descripcion.',
      maxTokens: 900,
      imagenes: entrada.imagenes,
    });
    try {
      const resultado = EstiloFotografico.safeParse(extraerJson(texto));
      if (resultado.success) return { estilo: resultado.data, llamadas: intento };
      ultimo = resultado.error;
    } catch (e) {
      ultimo = e;
    }
  }
  throw new Error(`El estilo fotográfico no tuvo el formato esperado: ${String((ultimo as Error)?.message ?? ultimo).slice(0, 200)}`);
}

/**
 * El estilo guardado con la marca, si sirve. Se vuelve a definir cuando no hay
 * uno, cuando no se puede leer o cuando se definió sin fotos y ahora hay.
 */
export function estiloFotograficoVigente(guardado: unknown, fotosDisponibles: number): EstiloFotograficoGuardado | null {
  const leido = EstiloFotograficoGuardado.safeParse(guardado);
  if (!leido.success) return null;
  if (leido.data.fotos === 0 && fotosDisponibles > 0) return null;
  return leido.data;
}

/** Una foto de producto, como la guarda la tabla fotos. */
export interface FotoParaElDirector {
  producto_id: string;
  ruta: string;
  tipo: string;
  procedencia?: string | null;
  aprobada?: boolean | null;
  created_at: string;
}

/**
 * Qué fotos mira el director: una por producto, la que subió el dueño antes que
 * una de internet o creada con IA (el estilo sale de sus productos reales), en
 * el orden de los productos y hasta FOTOS_PARA_EL_DIRECTOR.
 */
export function fotosParaElDirector<T extends FotoParaElDirector>(fotos: T[], ordenDeProductos: string[]): T[] {
  const porProducto = new Map<string, T>();
  const porFecha = [...fotos].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const foto of porFecha) {
    const actual = porProducto.get(foto.producto_id);
    const esOriginal = foto.tipo === 'original';
    const sirve = esOriginal || foto.aprobada === true;
    if (!sirve) continue;
    if (!actual || (esOriginal && actual.tipo !== 'original')) porProducto.set(foto.producto_id, foto);
  }
  return ordenDeProductos.map((id) => porProducto.get(id)).filter((f): f is T => Boolean(f)).slice(0, FOTOS_PARA_EL_DIRECTOR);
}

/** Las líneas del estilo fotográfico para las instrucciones de la escena. */
export function lineasDelEstiloFotografico(estilo: EstiloFotografico, conAmbiente: boolean): string {
  const partes = [
    // Con un ambiente del rubro o la idea del dueño, el fondo lo ponen ellos: del estilo quedan luz, sombras, encuadre y tonos.
    conAmbiente ? null : `fondo: ${estilo.fondo}`,
    `luz: ${estilo.luz}`,
    `sombras: ${estilo.sombras}`,
    `encuadre: ${estilo.encuadre}`,
    `tonos: ${estilo.tonos}`,
  ].filter(Boolean);
  return `Sigue el estilo fotográfico de todo el catálogo, para que se vea de la misma sesión de fotos. ${partes.join('; ')}.`;
}

// ---------------------------------------------------------------------------
// Revisión de fidelidad
// ---------------------------------------------------------------------------

export const RevisionDeFidelidad = z.object({
  fiel: z.boolean(),
  /** Lo que cambió del producto, en frases cortas. Vacío si es fiel. */
  cambios: z.array(z.string().trim().min(2).max(140)).max(4).default([]),
  /** El aviso para el dueño, en una o dos frases simples. */
  aviso: z.string().trim().max(240).nullish(),
});
export type RevisionDeFidelidad = z.infer<typeof RevisionDeFidelidad>;

export const INSTRUCCIONES_DE_FIDELIDAD = `Revisas fotos de productos antes de que un pequeño negocio las use para vender. Te paso dos imágenes: la primera es la foto original del producto y la segunda es una foto nueva hecha con inteligencia artificial, que pone ese producto en otra escena.

Compara solo el producto. Que cambien el fondo, la luz, el ángulo, el tamaño en la foto o los objetos de alrededor está bien y no cuenta.

Cuenta como cambio del producto: otra forma o proporciones, otros colores, botones, piezas o accesorios que faltan, sobran o se movieron, etiquetas, letras, números o logos del producto que cambiaron, desaparecieron o se volvieron ilegibles, otro material o acabado, o un producto que aparece repetido.

Reglas:
- fiel: true si el producto se ve igual; false si cambió algo que un cliente notaría.
- cambios: hasta 4 frases cortas en español, una por cambio. Vacío si es fiel.
- aviso: si no es fiel, una o dos frases simples para el dueño, sin términos técnicos, que digan qué revisar antes de usarla. Si es fiel, null.

Responde solo con un objeto JSON con las claves fiel, cambios y aviso. Por ejemplo:
{"fiel":false,"cambios":["La tapa pasó de negra a gris","Falta la etiqueta del frente"],"aviso":"Revisa esta imagen antes de usarla: la tapa salió gris y no aparece la etiqueta del frente."}`;

/** Normaliza la respuesta: un producto fiel no lleva aviso, y uno que cambió siempre lleva uno. */
export function normalizarRevision(revision: RevisionDeFidelidad): RevisionDeFidelidad {
  if (revision.fiel) return { fiel: true, cambios: [], aviso: null };
  const aviso = revision.aviso?.trim()
    || (revision.cambios.length
      ? `Revisa esta imagen antes de usarla: ${revision.cambios.map((c) => c.replace(/\.$/, '')).join('; ').toLocaleLowerCase('es')}.`
      : 'Revisa esta imagen antes de usarla: el producto puede verse distinto al real.');
  return { fiel: false, cambios: revision.cambios, aviso: aviso.slice(0, 240) };
}

/** Compara la foto original con la escena. Si la respuesta no sirve, pide una vez más. */
export async function revisarFidelidad(
  cliente: ClienteModelo,
  entrada: { producto: { nombre: string; tipo: 'producto' | 'servicio' }; original: ImagenParaModelo; generada: ImagenParaModelo },
): Promise<{ revision: RevisionDeFidelidad; llamadas: number }> {
  let ultimo: unknown = null;
  for (let intento = 1; intento <= 2; intento++) {
    const texto = await cliente.completar({
      sistema: INSTRUCCIONES_DE_FIDELIDAD,
      mensaje: intento === 1
        ? `El ${entrada.producto.tipo} es "${entrada.producto.nombre}". La primera imagen es la original y la segunda la nueva. Devuelve la revisión en JSON.`
        : 'Tu respuesta anterior no tenía el formato pedido. Devuelve solo el objeto JSON con fiel, cambios y aviso.',
      maxTokens: 600,
      imagenes: [entrada.original, entrada.generada],
    });
    try {
      const resultado = RevisionDeFidelidad.safeParse(extraerJson(texto));
      if (resultado.success) return { revision: normalizarRevision(resultado.data), llamadas: intento };
      ultimo = resultado.error;
    } catch (e) {
      ultimo = e;
    }
  }
  throw new Error(`La revisión de fidelidad no tuvo el formato esperado: ${String((ultimo as Error)?.message ?? ultimo).slice(0, 200)}`);
}

// ---------------------------------------------------------------------------
// Primera escena aprobada
// ---------------------------------------------------------------------------

/** Una escena del negocio, con lo necesario para saber si el dueño la aprobó. */
export interface EscenaDelNegocio {
  id: string;
  producto_id: string;
  ruta: string | null;
  estado: string;
  created_at: string;
}

/**
 * La primera escena que el dueño aprobó (la usó en una imagen del catálogo o
 * como foto de un producto), de otro producto: sirve de referencia de estilo
 * para las escenas que siguen, así todo el catálogo se ve coherente.
 */
export function primeraEscenaAprobada<T extends EscenaDelNegocio>(
  escenas: T[],
  aprobadas: { ids: Iterable<string>; rutas: Iterable<string> },
  productoActual: string,
): T | null {
  const ids = new Set(aprobadas.ids);
  const rutas = new Set(aprobadas.rutas);
  return [...escenas]
    .filter((e) => e.estado === 'lista' && e.ruta && e.producto_id !== productoActual && (ids.has(e.id) || rutas.has(e.ruta)))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0] ?? null;
}
