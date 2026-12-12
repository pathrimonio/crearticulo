import { textoDePrecio } from '@crearticulo/agents';
import { todosLosProductos, type CatalogoExportable, type ProductoExportable } from './exportable.ts';

/**
 * US-CRE-16: el Revisor mira el catálogo antes de que el dueño lo comparta.
 * El PDF, las imágenes y la hoja salen del mismo catálogo, así que lo que puede
 * no cuadrar está dentro de los textos: un precio escrito en la descripción que
 * no es el de la ficha, dos productos con el mismo nombre y distinto precio, un
 * dato que el Redactor escribió sin que el dueño lo dijera o una foto que no es
 * suya. No bloquea nada: le dice al dueño qué mirar y dónde.
 */
export type TipoDeObservacion =
  | 'precio_en_texto'
  | 'nombre_repetido'
  | 'por_confirmar'
  | 'imagen_ilustrativa'
  | 'sin_precio'
  | 'sin_contacto';

export interface Observacion {
  tipo: TipoDeObservacion;
  /** 'revisar': puede llevar a un error frente al cliente. 'nota': conviene saberlo. */
  gravedad: 'revisar' | 'nota';
  /** El producto al que se refiere, si es uno. */
  producto_id?: string;
  producto?: string;
  mensaje: string;
}

export interface ContextoDeRevision {
  /** producto_id → cuántos datos por confirmar le quedan. */
  porConfirmar?: Record<string, number>;
  /** Productos cuya foto no es del dueño (la de la marca). */
  ilustrativas?: Iterable<string>;
}

const MONEDA = String.raw`(?:S\/\.?|US\$|USD|PEN|\$|€|EUR)`;
const CIFRA = String.raw`\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const PRECIO_ESCRITO = new RegExp(String.raw`${MONEDA}\s?(${CIFRA})(?![\d])`, 'gi');

/** "1.250,50" → 1250.5; "1,250.50" → 1250.5; "35" → 35; "12,5" → 12.5. */
export function leerCifra(texto: string): number | null {
  const limpio = texto.replace(/\s/g, '');
  const ultimoPunto = limpio.lastIndexOf('.');
  const ultimaComa = limpio.lastIndexOf(',');
  const separador = Math.max(ultimoPunto, ultimaComa);
  let entero = limpio;
  let decimales = '';
  // Es decimal si lo que sigue al último separador son 1 o 2 cifras.
  if (separador >= 0 && limpio.length - separador - 1 <= 2) {
    entero = limpio.slice(0, separador);
    decimales = limpio.slice(separador + 1);
  }
  const numero = Number(`${entero.replace(/[.,]/g, '')}${decimales ? `.${decimales}` : ''}`);
  return Number.isFinite(numero) ? numero : null;
}

/** Los precios escritos en un texto, como números. */
export function preciosEscritos(texto: string): { texto: string; valor: number }[] {
  return [...texto.matchAll(PRECIO_ESCRITO)].flatMap((m) => {
    const valor = leerCifra(m[1] ?? '');
    return valor === null ? [] : [{ texto: m[0].trim(), valor }];
  });
}

const comparable = (nombre: string) => nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function textosDe(p: ProductoExportable): string[] {
  return [p.descripcion, ...p.caracteristicas, p.pie];
}

export function revisarCatalogo(catalogo: CatalogoExportable, contexto: ContextoDeRevision = {}): Observacion[] {
  const productos = todosLosProductos(catalogo);
  const moneda = catalogo.negocio.moneda;
  const observaciones: Observacion[] = [];

  for (const p of productos) {
    const distintos = textosDe(p).flatMap(preciosEscritos).filter((e) => p.precio === null || Math.abs(e.valor - p.precio) > 0.005);
    const primero = distintos[0];
    if (primero) {
      observaciones.push({
        tipo: 'precio_en_texto',
        gravedad: 'revisar',
        producto_id: p.id,
        producto: p.nombre,
        mensaje: p.precio === null
          ? `El texto de ${p.nombre} dice ${primero.texto}, pero en el catálogo sale como “${textoDePrecio(null, moneda)}”.`
          : `El texto de ${p.nombre} dice ${primero.texto}, pero su precio es ${textoDePrecio(p.precio, moneda)}.`,
      });
    }
  }

  const porNombre = new Map<string, ProductoExportable[]>();
  for (const p of productos) porNombre.set(comparable(p.nombre), [...(porNombre.get(comparable(p.nombre)) ?? []), p]);
  for (const repetidos of porNombre.values()) {
    if (repetidos.length < 2) continue;
    const precios = new Set(repetidos.map((p) => p.precio_texto));
    const primero = repetidos[0]!;
    observaciones.push({
      tipo: 'nombre_repetido',
      gravedad: precios.size > 1 ? 'revisar' : 'nota',
      producto_id: primero.id,
      producto: primero.nombre,
      mensaje: precios.size > 1
        ? `Hay ${repetidos.length} productos llamados “${primero.nombre}” con precios distintos (${[...precios].join(' y ')}). Tu cliente no sabrá cuál es cuál.`
        : `Hay ${repetidos.length} productos llamados “${primero.nombre}”. Si son distintos, dales nombres que los diferencien.`,
    });
  }

  for (const p of productos) {
    const cuantos = contexto.porConfirmar?.[p.id] ?? 0;
    if (cuantos > 0) {
      observaciones.push({
        tipo: 'por_confirmar',
        gravedad: 'revisar',
        producto_id: p.id,
        producto: p.nombre,
        mensaje: `La ficha de ${p.nombre} tiene ${cuantos === 1 ? 'un dato' : `${cuantos} datos`} que escribimos sin que tú lo dijeras.`,
      });
    }
  }

  const ilustrativas = new Set(contexto.ilustrativas ?? []);
  for (const p of productos.filter((p) => ilustrativas.has(p.id))) {
    observaciones.push({
      tipo: 'imagen_ilustrativa',
      gravedad: 'nota',
      producto_id: p.id,
      producto: p.nombre,
      mensaje: `La foto de ${p.nombre} no es tuya, la tomamos de internet: sus imágenes y el PDF dicen “Imagen ilustrativa”. Si tienes una foto propia, cámbiala en su ficha.`,
    });
  }

  const sinPrecio = productos.filter((p) => p.precio === null);
  if (sinPrecio.length > 0 && sinPrecio.length < productos.length) {
    observaciones.push({
      tipo: 'sin_precio',
      gravedad: 'nota',
      mensaje: sinPrecio.length === 1
        ? `${sinPrecio[0]!.nombre} sale como “${textoDePrecio(null, moneda)}”, mientras los demás tienen precio.`
        : `${sinPrecio.length} productos salen como “${textoDePrecio(null, moneda)}”, mientras los demás tienen precio.`,
    });
  }

  if (catalogo.negocio.contacto.length === 0) {
    observaciones.push({
      tipo: 'sin_contacto',
      gravedad: 'nota',
      mensaje: 'El catálogo y las imágenes salen sin WhatsApp ni redes: quien las vea no sabrá cómo escribirte.',
    });
  }

  // Primero lo que hay que revisar, y en el orden del catálogo.
  return observaciones.sort((a, b) => (a.gravedad === b.gravedad ? 0 : a.gravedad === 'revisar' ? -1 : 1));
}
