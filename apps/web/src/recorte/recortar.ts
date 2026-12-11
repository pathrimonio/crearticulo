import { cajaDelProducto, mascaraPorColorDeFondo } from './rapido.ts';

/**
 * Recorta el producto de su foto en el navegador del dueño, sin servicios de
 * pago. Primero intenta con un modelo de inteligencia artificial abierto
 * (ormbg, licencia Apache 2.0) que se descarga una vez y queda guardado en el
 * navegador; si no se puede cargar, recorta por el color del fondo.
 */

/** El modelo de recorte, de uso comercial libre (Apache 2.0). Pesa unos 45 MB en su versión liviana. */
export const MODELO_DE_RECORTE = 'onnx-community/ormbg-ONNX';
/** Lado máximo del PNG recortado que se guarda. */
const LADO_MAXIMO = 1400;
/** Lado máximo de la foto para el recorte rápido (por color). */
const LADO_RAPIDO = 900;

export type MetodoDeRecorte = 'modelo' | 'rapido';

export interface AvanceDelRecorte {
  /** De 0 a 1 mientras se descarga el modelo; null cuando no se sabe. */
  progreso: number | null;
  texto: string;
}

export interface Recortado {
  png: Blob;
  metodo: MetodoDeRecorte;
  /** Por qué se usó el recorte rápido, si el modelo no se pudo usar. */
  aviso?: string;
}

function cargarImagen(url: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const imagen = new Image();
    if (!url.startsWith('blob:') && !url.startsWith('data:')) imagen.crossOrigin = 'anonymous';
    imagen.onload = () => resolver(imagen);
    imagen.onerror = () => rechazar(new Error('No se pudo abrir la foto'));
    imagen.src = url;
  });
}

function lienzo(ancho: number, alto: number) {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Tu navegador no permite editar imágenes');
  return { c, ctx };
}

const aPng = (c: HTMLCanvasElement) => new Promise<Blob>((resolver, rechazar) =>
  c.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo guardar el recorte'))), 'image/png'));

/** Junta la foto con su transparencia, la corta al tamaño del producto y la achica si hace falta. */
async function armarPng(rgba: Uint8ClampedArray, ancho: number, alto: number): Promise<Blob> {
  const alfa = new Uint8ClampedArray(ancho * alto);
  for (let i = 0; i < alfa.length; i++) alfa[i] = rgba[i * 4 + 3]!;
  const caja = cajaDelProducto(alfa, ancho, alto);
  const completo = lienzo(ancho, alto);
  completo.ctx.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, ancho, alto), 0, 0);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(caja.ancho, caja.alto));
  const final = lienzo(Math.round(caja.ancho * escala), Math.round(caja.alto * escala));
  final.ctx.imageSmoothingQuality = 'high';
  final.ctx.drawImage(completo.c, caja.x, caja.y, caja.ancho, caja.alto, 0, 0, final.c.width, final.c.height);
  return aPng(final.c);
}

/** Recorte por el color del fondo: la máscara se calcula en chico y se aplica a la foto en grande. */
export async function recortarRapido(url: string): Promise<Blob> {
  const foto = await cargarImagen(url);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(foto.naturalWidth, foto.naturalHeight));
  const ancho = Math.round(foto.naturalWidth * escala);
  const alto = Math.round(foto.naturalHeight * escala);
  const grande = lienzo(ancho, alto);
  grande.ctx.drawImage(foto, 0, 0, ancho, alto);

  const chica = Math.min(1, LADO_RAPIDO / Math.max(ancho, alto));
  const [aw, ah] = [Math.max(1, Math.round(ancho * chica)), Math.max(1, Math.round(alto * chica))];
  const muestra = lienzo(aw, ah);
  muestra.ctx.drawImage(grande.c, 0, 0, aw, ah);
  const alfaChica = mascaraPorColorDeFondo(muestra.ctx.getImageData(0, 0, aw, ah).data, aw, ah);

  // La máscara se agranda al tamaño de la foto con el suavizado del navegador.
  const mascara = lienzo(aw, ah);
  const datos = mascara.ctx.createImageData(aw, ah);
  for (let i = 0; i < alfaChica.length; i++) datos.data.set([0, 0, 0, alfaChica[i]!], i * 4);
  mascara.ctx.putImageData(datos, 0, 0);
  grande.ctx.globalCompositeOperation = 'destination-in';
  grande.ctx.imageSmoothingQuality = 'high';
  grande.ctx.drawImage(mascara.c, 0, 0, ancho, alto);
  return armarPng(grande.ctx.getImageData(0, 0, ancho, alto).data, ancho, alto);
}

type Segmentador = (imagen: string) => Promise<{ data: Uint8ClampedArray; width: number; height: number; channels: number }>;
let segmentador: Promise<Segmentador> | null = null;
const oyentes = new Set<(a: AvanceDelRecorte) => void>();

/** Carga el modelo una sola vez por página; el navegador lo guarda para la próxima visita. */
function cargarModelo(): Promise<Segmentador> {
  segmentador ??= (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;
    const descargas = new Map<string, { cargado: number; total: number }>();
    const avisar = (a: AvanceDelRecorte) => { for (const oyente of oyentes) oyente(a); };
    const tubo = await pipeline('background-removal', MODELO_DE_RECORTE, {
      dtype: 'uint8',
      progress_callback: (info: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (info.status !== 'progress' || !info.file || !info.total) return;
        descargas.set(info.file, { cargado: info.loaded ?? 0, total: info.total });
        const [cargado, total] = [...descargas.values()].reduce(([c, t], d) => [c + d.cargado, t + d.total], [0, 0]);
        avisar({ progreso: total ? cargado / total : null, texto: 'Descargando el recorte automático (solo la primera vez)…' });
      },
    });
    return tubo as unknown as Segmentador;
  })();
  segmentador.catch(() => { segmentador = null; });
  return segmentador;
}

export async function recortarConModelo(url: string, alAvanzar?: (a: AvanceDelRecorte) => void): Promise<Blob> {
  if (alAvanzar) oyentes.add(alAvanzar);
  try {
    alAvanzar?.({ progreso: null, texto: 'Preparando el recorte automático…' });
    const tubo = await cargarModelo();
    alAvanzar?.({ progreso: null, texto: 'Separando tu producto del fondo…' });
    const salida = await tubo(url);
    if (salida.channels !== 4) throw new Error('El recorte no devolvió transparencia');
    return await armarPng(new Uint8ClampedArray(salida.data), salida.width, salida.height);
  } finally {
    if (alAvanzar) oyentes.delete(alAvanzar);
  }
}

/**
 * Recorta con el modelo y, si no se puede (sin conexión, navegador antiguo o
 * poca memoria), con el recorte rápido. En modo demo se usa solo el rápido.
 */
export async function recortarProducto(url: string, opciones: { metodo: MetodoDeRecorte; alAvanzar?: (a: AvanceDelRecorte) => void }): Promise<Recortado> {
  if (opciones.metodo === 'modelo') {
    try {
      return { png: await recortarConModelo(url, opciones.alAvanzar), metodo: 'modelo' };
    } catch (e) {
      console.warn('El recorte automático no se pudo usar; se usa el recorte por color', e);
      opciones.alAvanzar?.({ progreso: null, texto: 'Recortando por el color del fondo…' });
      return {
        png: await recortarRapido(url),
        metodo: 'rapido',
        aviso: 'No pudimos usar el recorte automático en este navegador, así que recortamos por el color del fondo. Revisa los bordes.',
      };
    }
  }
  opciones.alAvanzar?.({ progreso: null, texto: 'Recortando por el color del fondo…' });
  return { png: await recortarRapido(url), metodo: 'rapido' };
}
