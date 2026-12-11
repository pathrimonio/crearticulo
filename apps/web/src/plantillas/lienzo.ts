import type { Composicion, PropuestaMarca } from '@crearticulo/agents';
import { estiloDeFoto, formatearPrecio, recorteDeFoto, variablesDeMarca } from '@crearticulo/templates';
import type { ProductoGuardado } from '../servicio/tipos.ts';

/**
 * HU10 c2: la imagen cuadrada de un producto en JPG, para redes. Se dibuja en
 * un lienzo con la misma plantilla que PiezaProducto: la foto original con el
 * encuadre, la luz y el color del Diseñador, el fondo de la marca, y el nombre
 * y el precio con las tipografías de la marca.
 */
export const LADO_DEL_JPG = 1080;

export interface ImagenDibujada {
  blob: Blob;
  /** true si la foto no se pudo leer y salió la inicial en su lugar. */
  sin_foto: boolean;
}

function cargarFoto(url: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const imagen = new Image();
    // Las fotos firmadas de Supabase permiten leerlas desde otra página.
    if (!url.startsWith('blob:') && !url.startsWith('data:')) imagen.crossOrigin = 'anonymous';
    imagen.onload = () => resolver(imagen);
    imagen.onerror = () => rechazar(new Error('No se pudo cargar la foto'));
    imagen.src = url;
  });
}

async function cargarTipografias(marca: Pick<PropuestaMarca, 'tipografias'>) {
  if (!('fonts' in document)) return;
  await Promise.all([
    document.fonts.load(`700 48px "${marca.tipografias.titulos}"`),
    document.fonts.load(`600 40px "${marca.tipografias.cuerpo}"`),
  ]).catch(() => undefined);
}

/** Corta el nombre en hasta 2 líneas que entran en el ancho. */
function lineas(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const resultado: string[] = [];
  let actual = '';
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (ctx.measureText(prueba).width <= ancho || !actual) {
      actual = prueba;
    } else {
      resultado.push(actual);
      actual = palabra;
    }
  }
  if (actual) resultado.push(actual);
  if (resultado.length <= 2) return resultado;
  let segunda = resultado[1]!;
  while (segunda.length > 1 && ctx.measureText(`${segunda}…`).width > ancho) segunda = segunda.slice(0, -1);
  return [resultado[0]!, `${segunda.trimEnd()}…`];
}

function aBlob(lienzo: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolver, rechazar) => {
    lienzo.toBlob((blob) => (blob ? resolver(blob) : rechazar(new Error('No se pudo crear la imagen'))), 'image/jpeg', 0.9);
  });
}

function dibujar(
  ctx: CanvasRenderingContext2D,
  lado: number,
  producto: ProductoGuardado,
  composicion: Composicion,
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>,
  moneda: string,
  foto: HTMLImageElement | null,
) {
  const v = variablesDeMarca(marca);
  const color = (nombre: string, respaldo: string) => v[`--${nombre}`] ?? respaldo;
  ctx.fillStyle = color(`color-${composicion.fondo}`, color('color-fondo', '#FFFFFF'));
  ctx.fillRect(0, 0, lado, lado);

  // La caja de la foto: igual que en la pantalla (7% a los lados y arriba, 24% abajo).
  const caja = { x: lado * 0.07, y: lado * 0.07, ancho: lado * 0.86, alto: lado * 0.69 };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(caja.x, caja.y, caja.ancho, caja.alto, lado * 0.01);
  ctx.clip();
  if (foto) {
    const r = recorteDeFoto({ ancho: foto.naturalWidth, alto: foto.naturalHeight }, caja, composicion.encuadre);
    ctx.filter = estiloDeFoto(composicion).filter;
    ctx.drawImage(foto, r.x, r.y, r.ancho, r.alto, caja.x, caja.y, caja.ancho, caja.alto);
    ctx.filter = 'none';
  } else {
    ctx.fillStyle = color('color-secundario', '#EEEEEE');
    ctx.fillRect(caja.x, caja.y, caja.ancho, caja.alto);
    ctx.fillStyle = color('color-sobre-secundario', '#000000');
    ctx.font = `700 ${Math.round(lado * 0.2)}px "${marca.tipografias.titulos}", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(producto.nombre.trim().charAt(0).toUpperCase(), caja.x + caja.ancho / 2, caja.y + caja.alto / 2);
  }
  ctx.restore();

  // El precio, en una etiqueta del color de acento, abajo a la derecha.
  const precio = formatearPrecio(producto.precio, moneda);
  const tamanoPrecio = Math.round(lado * 0.034);
  ctx.font = `600 ${tamanoPrecio}px "${marca.tipografias.cuerpo}", system-ui, sans-serif`;
  const anchoPrecio = ctx.measureText(precio).width + tamanoPrecio * 1.2;
  const altoPrecio = tamanoPrecio * 1.7;
  const xPrecio = lado * 0.93 - anchoPrecio;
  const yPrecio = lado * 0.95 - altoPrecio;
  ctx.fillStyle = color('color-acento', '#000000');
  ctx.beginPath();
  ctx.roundRect(xPrecio, yPrecio, anchoPrecio, altoPrecio, tamanoPrecio * 0.3);
  ctx.fill();
  ctx.fillStyle = color('color-sobre-acento', '#FFFFFF');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(precio, xPrecio + anchoPrecio / 2, yPrecio + altoPrecio / 2);

  // El nombre, a la izquierda, en hasta 2 líneas.
  const tamanoNombre = Math.round(lado * 0.045);
  ctx.font = `700 ${tamanoNombre}px "${marca.tipografias.titulos}", Georgia, serif`;
  ctx.fillStyle = color(`color-sobre-${composicion.fondo}`, color('color-texto', '#000000'));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const partes = lineas(ctx, producto.nombre, xPrecio - lado * 0.09);
  partes.forEach((linea, i) => {
    ctx.fillText(linea, lado * 0.07, lado * 0.95 - (partes.length - 1 - i) * tamanoNombre * 1.15 - tamanoNombre * 0.15);
  });
}

export async function dibujarPieza(
  producto: ProductoGuardado,
  composicion: Composicion,
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>,
  moneda: string,
  lado = LADO_DEL_JPG,
): Promise<ImagenDibujada> {
  await cargarTipografias(marca);
  const enLienzo = (foto: HTMLImageElement | null) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = lado;
    lienzo.height = lado;
    const ctx = lienzo.getContext('2d');
    if (!ctx) throw new Error('Tu navegador no permite crear imágenes');
    dibujar(ctx, lado, producto, composicion, marca, moneda, foto);
    return aBlob(lienzo);
  };

  let foto: HTMLImageElement | null = null;
  if (composicion.origen !== 'sin_foto' && producto.foto_url) {
    foto = await cargarFoto(producto.foto_url).catch(() => null);
  }
  const debiaTenerFoto = composicion.origen !== 'sin_foto' && Boolean(producto.foto_url);
  try {
    return { blob: await enLienzo(foto), sin_foto: debiaTenerFoto && foto === null };
  } catch {
    // Si el navegador no deja leer la foto (permisos de otro sitio), sale con la inicial en un lienzo nuevo.
    return { blob: await enLienzo(null), sin_foto: debiaTenerFoto };
  }
}
