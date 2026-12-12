import type { Composicion, FondoDeRecorte, PosicionDeRecorte, PropuestaMarca } from '@crearticulo/agents';
import { disenoDeRecorte, estiloDeFoto, formatearPrecio, lineaDelDegradado, recorteDeFoto, variablesDeMarca } from '@crearticulo/templates';
import type { ProductoGuardado } from '../servicio/tipos.ts';
import { CAJA_DEL_RECORTE, SOMBRA_DE_ESCENA } from './Recortado.tsx';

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

/** El fondo de marca de un producto recortado, igual que su CSS (ver disenoDeRecorte). */
function pintarFondoDeRecorte(ctx: CanvasRenderingContext2D, lado: number, fondo: FondoDeRecorte, marca: Pick<PropuestaMarca, 'paleta'>) {
  const { capa } = disenoDeRecorte(fondo, marca);
  if (capa.tipo === 'solido') {
    ctx.fillStyle = capa.color;
  } else if (capa.tipo === 'radial') {
    const [cx, cy] = [lado * 0.5, lado * 0.42];
    const radio = Math.hypot(Math.max(cx, lado - cx), Math.max(cy, lado - cy));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radio);
    g.addColorStop(0, capa.centro);
    g.addColorStop(1, capa.borde);
    ctx.fillStyle = g;
  } else if (capa.tipo === 'lineal') {
    const { x0, y0, x1, y1 } = lineaDelDegradado(lado, lado);
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, capa.desde);
    g.addColorStop(1, capa.hasta);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = capa.pared;
    ctx.fillRect(0, 0, lado, lado * capa.linea);
    ctx.fillStyle = capa.piso;
    ctx.fillRect(0, lado * capa.linea, lado, lado * (1 - capa.linea));
    return;
  }
  ctx.fillRect(0, 0, lado, lado);
}

/** El producto recortado, entero en su caja y apoyado abajo, con una sombra suave. */
/**
 * Dónde se dibuja el producto recortado en un lienzo de `lado` píxeles: cabe
 * justo en su cuadro, apoyado abajo y al centro, y luego se corre y se escala
 * desde ese punto de apoyo como lo dejó el dueño. Es la misma cuenta que hace
 * el navegador con transformacionDelRecorte.
 */
export function rectanguloDelRecorte(lado: number, anchoImagen: number, altoImagen: number, posicion?: PosicionDeRecorte) {
  const caja = { x: lado * CAJA_DEL_RECORTE.x, y: lado * CAJA_DEL_RECORTE.y, ancho: lado * CAJA_DEL_RECORTE.ancho, alto: lado * CAJA_DEL_RECORTE.alto };
  const { x, y, escala } = posicion ?? { x: 0, y: 0, escala: 1 };
  const ajuste = Math.min(caja.ancho / anchoImagen, caja.alto / altoImagen) * escala;
  const [ancho, alto] = [anchoImagen * ajuste, altoImagen * ajuste];
  const centro = caja.x + caja.ancho / 2 + x * caja.ancho;
  const apoyo = caja.y + caja.alto + y * caja.alto;
  return { x: centro - ancho / 2, y: apoyo - alto, ancho, alto };
}

function pintarRecorte(ctx: CanvasRenderingContext2D, lado: number, imagen: HTMLImageElement, sombra: string, filtro: string, posicion?: PosicionDeRecorte) {
  const r = rectanguloDelRecorte(lado, imagen.naturalWidth, imagen.naturalHeight, posicion);
  ctx.save();
  ctx.filter = filtro;
  ctx.shadowColor = sombra;
  ctx.shadowBlur = lado * 0.013;
  ctx.shadowOffsetY = lado * 0.013;
  ctx.drawImage(imagen, r.x, r.y, r.ancho, r.alto);
  ctx.restore();
}

/** El aviso de que la foto no es del dueño, en la esquina de abajo a la derecha de la foto. */
export const TEXTO_ILUSTRATIVA = 'Imagen ilustrativa';

function avisoDeIlustrativa(ctx: CanvasRenderingContext2D, lado: number, marca: Pick<PropuestaMarca, 'tipografias'>) {
  const tamano = Math.round(lado * 0.02);
  ctx.save();
  ctx.font = `600 ${tamano}px "${marca.tipografias.cuerpo}", system-ui, sans-serif`;
  const ancho = ctx.measureText(TEXTO_ILUSTRATIVA).width + tamano * 1.2;
  const alto = tamano * 1.8;
  const [derecha, abajo] = [lado * 0.93 - lado * 0.015, lado * 0.76 - lado * 0.015];
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.beginPath();
  ctx.roundRect(derecha - ancho, abajo - alto, ancho, alto, alto / 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(TEXTO_ILUSTRATIVA, derecha - ancho / 2, abajo - alto / 2);
  ctx.restore();
}

/** La escena con IA a sangre, con una sombra abajo para que el nombre y el precio se lean. Igual que en PiezaProducto. */
function pintarEscena(ctx: CanvasRenderingContext2D, lado: number, imagen: HTMLImageElement, conSombra = true) {
  const escala = Math.max(lado / imagen.naturalWidth, lado / imagen.naturalHeight);
  const [ancho, alto] = [imagen.naturalWidth * escala, imagen.naturalHeight * escala];
  ctx.drawImage(imagen, (lado - ancho) / 2, (lado - alto) / 2, ancho, alto);
  if (!conSombra) return;
  const sombra = ctx.createLinearGradient(0, lado * (1 - SOMBRA_DE_ESCENA), 0, lado);
  sombra.addColorStop(0, 'rgba(0,0,0,0)');
  sombra.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = sombra;
  ctx.fillRect(0, lado * (1 - SOMBRA_DE_ESCENA), lado, lado * SOMBRA_DE_ESCENA);
}

function dibujar(
  ctx: CanvasRenderingContext2D,
  lado: number,
  producto: ProductoGuardado,
  composicion: Composicion,
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>,
  moneda: string,
  foto: HTMLImageElement | null,
  recortado: HTMLImageElement | null = null,
  escena: HTMLImageElement | null = null,
  soloImagen = false,
) {
  const v = variablesDeMarca(marca);
  const color = (nombre: string, respaldo: string) => v[`--${nombre}`] ?? respaldo;
  if (escena && composicion.escena) {
    pintarEscena(ctx, lado, escena, !soloImagen);
    if (soloImagen) return;
    dibujarTextos(ctx, lado, producto, marca, moneda, {
      texto: '#FFFFFF',
      etiqueta: color('color-acento', '#000000'),
      sobreEtiqueta: color('color-sobre-acento', '#FFFFFF'),
    });
    return;
  }
  const recorte = recortado && composicion.recorte ? { imagen: recortado, diseno: disenoDeRecorte(composicion.recorte.fondo, marca), fondo: composicion.recorte.fondo } : null;
  if (recorte) {
    pintarFondoDeRecorte(ctx, lado, recorte.fondo, marca);
    pintarRecorte(ctx, lado, recorte.imagen, recorte.diseno.sombra, estiloDeFoto(composicion).filter, composicion.recorte?.posicion);
    if (soloImagen) {
      if (producto.foto_ilustrativa) avisoDeIlustrativa(ctx, lado, marca);
      return;
    }
    dibujarTextos(ctx, lado, producto, marca, moneda, {
      texto: recorte.diseno.textoDeAbajo,
      etiqueta: recorte.fondo === 'color' ? color('color-primario', '#000000') : color('color-acento', '#000000'),
      sobreEtiqueta: recorte.fondo === 'color' ? color('color-sobre-primario', '#FFFFFF') : color('color-sobre-acento', '#FFFFFF'),
    });
    if (producto.foto_ilustrativa) avisoDeIlustrativa(ctx, lado, marca);
    return;
  }
  ctx.fillStyle = color(`color-${composicion.fondo}`, color('color-fondo', '#FFFFFF'));
  ctx.fillRect(0, 0, lado, lado);

  // La caja de la foto: igual que en la pantalla (7% a los lados y arriba, 24% abajo).
  // Solo la imagen: la foto ocupa todo el cuadro.
  const caja = soloImagen
    ? { x: 0, y: 0, ancho: lado, alto: lado }
    : { x: lado * 0.07, y: lado * 0.07, ancho: lado * 0.86, alto: lado * 0.69 };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(caja.x, caja.y, caja.ancho, caja.alto, soloImagen ? 0 : lado * 0.01);
  ctx.clip();
  if (foto) {
    const r = recorteDeFoto({ ancho: foto.naturalWidth, alto: foto.naturalHeight }, caja, composicion.encuadre);
    ctx.filter = estiloDeFoto(composicion).filter;
    ctx.drawImage(foto, r.x, r.y, r.ancho, r.alto, caja.x, caja.y, caja.ancho, caja.alto);
    ctx.filter = 'none';
    if (producto.foto_ilustrativa) avisoDeIlustrativa(ctx, lado, marca);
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
  if (soloImagen) return;

  dibujarTextos(ctx, lado, producto, marca, moneda, {
    texto: color(`color-sobre-${composicion.fondo}`, color('color-texto', '#000000')),
    etiqueta: color('color-acento', '#000000'),
    sobreEtiqueta: color('color-sobre-acento', '#FFFFFF'),
  });
}

/** El nombre a la izquierda y el precio en una etiqueta a la derecha, al pie de la imagen. */
function dibujarTextos(
  ctx: CanvasRenderingContext2D,
  lado: number,
  producto: ProductoGuardado,
  marca: Pick<PropuestaMarca, 'tipografias'>,
  moneda: string,
  colores: { texto: string; etiqueta: string; sobreEtiqueta: string },
) {
  // El precio, en una etiqueta del color de acento, abajo a la derecha.
  const precio = formatearPrecio(producto.precio, moneda);
  const tamanoPrecio = Math.round(lado * 0.034);
  ctx.font = `600 ${tamanoPrecio}px "${marca.tipografias.cuerpo}", system-ui, sans-serif`;
  const anchoPrecio = ctx.measureText(precio).width + tamanoPrecio * 1.2;
  const altoPrecio = tamanoPrecio * 1.7;
  const xPrecio = lado * 0.93 - anchoPrecio;
  const yPrecio = lado * 0.95 - altoPrecio;
  ctx.fillStyle = colores.etiqueta;
  ctx.beginPath();
  ctx.roundRect(xPrecio, yPrecio, anchoPrecio, altoPrecio, tamanoPrecio * 0.3);
  ctx.fill();
  ctx.fillStyle = colores.sobreEtiqueta;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(precio, xPrecio + anchoPrecio / 2, yPrecio + altoPrecio / 2);

  // El nombre, a la izquierda, en hasta 2 líneas.
  const tamanoNombre = Math.round(lado * 0.045);
  ctx.font = `700 ${tamanoNombre}px "${marca.tipografias.titulos}", Georgia, serif`;
  ctx.fillStyle = colores.texto;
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
  recorteUrl: string | null = null,
  escenaUrl: string | null = null,
  /** US-CRE-22: solo el producto, sin nombre ni precio, para las piezas por plataforma. */
  soloImagen = false,
): Promise<ImagenDibujada> {
  await cargarTipografias(marca);
  // Si el dueño eligió una escena con IA, esa es la imagen.
  const escena = composicion.escena && escenaUrl ? await cargarFoto(escenaUrl).catch(() => null) : null;
  // Si el dueño recortó el producto, se dibuja sobre el fondo de marca que eligió.
  const recortado = composicion.recorte && recorteUrl ? await cargarFoto(recorteUrl).catch(() => null) : null;
  const enLienzo = (foto: HTMLImageElement | null) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = lado;
    lienzo.height = lado;
    const ctx = lienzo.getContext('2d');
    if (!ctx) throw new Error('Tu navegador no permite crear imágenes');
    dibujar(ctx, lado, producto, composicion, marca, moneda, foto, foto ? recortado : null, foto ? escena : null, soloImagen);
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

/**
 * El logo del negocio en PNG cuadrado, para el sello del PDF. Pasar por un
 * lienzo lo deja en un formato que el PDF lee, venga como venga, y lo achica
 * si es muy grande. Si no se puede leer, null: el sello lleva las iniciales.
 */
export async function logoEnPng(url: string | null | undefined, ladoMaximo = 512): Promise<Uint8Array | null> {
  if (!url) return null;
  try {
    const imagen = await cargarFoto(url);
    // Cuadrado, tomado del centro: el PDF lo recorta en círculo como una máscara.
    const corte = Math.min(imagen.naturalWidth, imagen.naturalHeight);
    const lado = Math.max(1, Math.round(Math.min(corte, ladoMaximo)));
    const lienzo = document.createElement('canvas');
    lienzo.width = lado;
    lienzo.height = lado;
    lienzo.getContext('2d')!.drawImage(
      imagen, (imagen.naturalWidth - corte) / 2, (imagen.naturalHeight - corte) / 2, corte, corte, 0, 0, lado, lado,
    );
    const blob = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, 'image/png'));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch {
    return null;
  }
}
