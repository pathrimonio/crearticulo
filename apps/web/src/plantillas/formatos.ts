import type { PropuestaMarca } from '@crearticulo/agents';
import { contactoEnUnaLinea, monograma, variablesDeMarca, type LineaDeContacto } from '@crearticulo/templates';

/**
 * HU08 y US-CRE-15: las piezas para publicar un producto. Parten de la imagen
 * cuadrada del producto (la de lienzo.ts, con su foto, su nombre y su precio) y
 * le suman lo que hace que alguien escriba: el logo del negocio y su WhatsApp
 * y redes. Hay tres medidas, las que piden Instagram, Facebook y WhatsApp.
 */
export const FORMATOS_DE_PIEZA = ['post', 'historia', 'ficha'] as const;
export type FormatoDePieza = (typeof FORMATOS_DE_PIEZA)[number];

export const FORMATO: Record<FormatoDePieza, { nombre: string; detalle: string; ancho: number; alto: number; carpeta: string }> = {
  post: { nombre: 'Post cuadrado', detalle: 'Para el feed de Instagram y Facebook. 1080 × 1080.', ancho: 1080, alto: 1080, carpeta: 'posts' },
  historia: { nombre: 'Historia', detalle: 'Para historias y estados de WhatsApp. 1080 × 1920.', ancho: 1080, alto: 1920, carpeta: 'historias' },
  ficha: { nombre: 'Ficha con detalles', detalle: 'Con descripción y características. 1080 × 1350.', ancho: 1080, alto: 1350, carpeta: 'fichas' },
};

export interface DatosDePieza {
  /** La imagen cuadrada del producto, como sale de dibujarPieza. */
  base: Blob;
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>;
  negocio: { nombre: string; frase: string };
  logoUrl: string | null | undefined;
  contacto: LineaDeContacto[];
  producto: { nombre: string; descripcion: string; caracteristicas: string[] };
}

export function cargarImagen(url: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const imagen = new Image();
    if (!url.startsWith('blob:') && !url.startsWith('data:')) imagen.crossOrigin = 'anonymous';
    imagen.onload = () => resolver(imagen);
    imagen.onerror = () => rechazar(new Error('No se pudo cargar la imagen'));
    imagen.src = url;
  });
}

export async function imagenDeBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await cargarImagen(url);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Parte un texto en las líneas que entran en el ancho; la última lleva "…" si sobra. */
export function partirTexto(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, texto: string, ancho: number, maximo: number): string[] {
  const lineas: string[] = [];
  let actual = '';
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (ctx.measureText(prueba).width <= ancho || !actual) {
      actual = prueba;
    } else {
      lineas.push(actual);
      actual = palabra;
    }
  }
  if (actual) lineas.push(actual);
  if (lineas.length <= maximo) return lineas;
  let ultima = lineas[maximo - 1]!;
  while (ultima.length > 1 && ctx.measureText(`${ultima}…`).width > ancho) ultima = ultima.slice(0, -1);
  return [...lineas.slice(0, maximo - 1), `${ultima.trimEnd()}…`];
}

export interface Colores {
  fondo: string;
  texto: string;
  primario: string;
  sobrePrimario: string;
  primarioLegible: string;
  acento: string;
  sobreAcento: string;
}

export function coloresDe(marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>): Colores {
  const v = variablesDeMarca(marca);
  return {
    fondo: v['--color-fondo'] ?? '#FFFFFF',
    texto: v['--color-texto'] ?? '#1C1917',
    primario: v['--color-primario'] ?? '#1C1917',
    sobrePrimario: v['--color-sobre-primario'] ?? '#FFFFFF',
    primarioLegible: v['--color-primario-legible'] ?? '#1C1917',
    acento: v['--color-acento'] ?? v['--color-primario'] ?? '#1C1917',
    sobreAcento: v['--color-sobre-acento'] ?? '#FFFFFF',
  };
}

export const titulos = (marca: Pick<PropuestaMarca, 'tipografias'>, tamano: number, peso = 700) =>
  `${peso} ${Math.round(tamano)}px "${marca.tipografias.titulos}", Georgia, serif`;
export const cuerpo = (marca: Pick<PropuestaMarca, 'tipografias'>, tamano: number, peso = 500) =>
  `${peso} ${Math.round(tamano)}px "${marca.tipografias.cuerpo}", system-ui, sans-serif`;

/** El sello del negocio: su logo recortado en círculo o, sin logo, sus iniciales sobre el acento. */
export function sello(ctx: CanvasRenderingContext2D, cx: number, cy: number, radio: number, logo: HTMLImageElement | null, nombre: string, marca: DatosDePieza['marca'], c: Colores) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = radio * 0.25;
  ctx.shadowOffsetY = radio * 0.08;
  ctx.beginPath();
  ctx.arc(cx, cy, radio, 0, Math.PI * 2);
  ctx.fillStyle = logo ? '#FFFFFF' : c.acento;
  ctx.fill();
  ctx.restore();
  if (logo) {
    // Máscara circular: el logo llena el círculo y lo que sobra queda fuera.
    const lado = Math.min(logo.naturalWidth, logo.naturalHeight);
    const [sx, sy] = [(logo.naturalWidth - lado) / 2, (logo.naturalHeight - lado) / 2];
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radio, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, sx, sy, lado, lado, cx - radio, cy - radio, radio * 2, radio * 2);
    ctx.restore();
    return;
  }
  const letras = monograma(nombre);
  ctx.fillStyle = c.sobreAcento;
  ctx.font = titulos(marca, radio * (letras.length > 1 ? 0.8 : 1.1));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letras, cx, cy + radio * 0.04);
}

/** Una pastilla con texto. Devuelve su ancho. `x` es su borde izquierdo, o el derecho si alinear es 'right'. */
export function pastilla(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, tamano: number, fondo: string, tinta: string, fuente: string, alinear: 'left' | 'right' | 'center' = 'left'): number {
  ctx.font = fuente;
  const ancho = ctx.measureText(texto).width + tamano * 1.4;
  const alto = tamano * 1.9;
  const izquierda = alinear === 'right' ? x - ancho : alinear === 'center' ? x - ancho / 2 : x;
  ctx.fillStyle = fondo;
  ctx.beginPath();
  ctx.roundRect(izquierda, y, ancho, alto, alto / 2);
  ctx.fill();
  ctx.fillStyle = tinta;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, izquierda + ancho / 2, y + alto / 2 + tamano * 0.04);
  return ancho;
}

/** Recorta el texto de una línea con "…" hasta que entre en el ancho. */
export function caber(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string {
  if (ctx.measureText(texto).width <= ancho) return texto;
  let corto = texto;
  while (corto.length > 1 && ctx.measureText(`${corto}…`).width > ancho) corto = corto.slice(0, -1);
  return `${corto.trimEnd()}…`;
}

function post(ctx: CanvasRenderingContext2D, base: HTMLImageElement, d: DatosDePieza, logo: HTMLImageElement | null, c: Colores) {
  const lado = 1080;
  // El sello y la pastilla quedan a la misma distancia del borde y centrados en la misma línea.
  const margen = 64;
  const radio = 80;
  const centro = margen + radio;
  ctx.drawImage(base, 0, 0, lado, lado);
  sello(ctx, centro, centro, radio, logo, d.negocio.nombre, d.marca, c);
  const contacto = contactoEnUnaLinea(d.contacto, 1);
  if (contacto) {
    const tamano = 30;
    ctx.font = cuerpo(d.marca, tamano, 700);
    const texto = caber(ctx, contacto, lado - margen * 2 - radio * 2 - 48 - tamano * 1.4);
    pastilla(ctx, texto, lado - margen, centro - (tamano * 1.9) / 2, tamano, c.fondo, c.texto, cuerpo(d.marca, tamano, 700), 'right');
  }
}

/**
 * La historia deja libres el 14 % de arriba y el 20 % de abajo, donde Instagram
 * pone el nombre de la cuenta y la barra para responder: todo lo que se tiene
 * que leer va entre los 269 y los 1536 píxeles.
 */
export const ZONA_SEGURA_DE_HISTORIA = { arriba: 269, abajo: 1536 };

function historia(ctx: CanvasRenderingContext2D, base: HTMLImageElement, d: DatosDePieza, logo: HTMLImageElement | null, c: Colores) {
  const [ancho, alto] = [1080, 1920];
  const { arriba } = ZONA_SEGURA_DE_HISTORIA;
  ctx.fillStyle = c.fondo;
  ctx.fillRect(0, 0, ancho, alto);
  // Fuera de la zona segura solo va color: una franja del primario arriba y abajo.
  ctx.fillStyle = c.primario;
  ctx.fillRect(0, 0, ancho, 18);
  ctx.fillRect(0, alto - 18, ancho, 18);

  sello(ctx, ancho / 2, arriba + 62, 56, logo, d.negocio.nombre, d.marca, c);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = c.primarioLegible;
  ctx.font = titulos(d.marca, 52);
  ctx.fillText(caber(ctx, d.negocio.nombre, ancho - 160), ancho / 2, arriba + 186);
  ctx.fillStyle = c.texto;
  ctx.font = cuerpo(d.marca, 30, 400);
  partirTexto(ctx, d.negocio.frase, ancho - 220, 2).forEach((linea, i) => ctx.fillText(linea, ancho / 2, arriba + 232 + i * 40));

  const lado = 760;
  const yImagen = arriba + 306;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.16)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  ctx.drawImage(base, (ancho - lado) / 2, yImagen, lado, lado);
  ctx.restore();

  const llamada = d.contacto.some((l) => l.red === 'whatsapp') ? 'Pídelo por WhatsApp' : 'Escríbenos para pedirlo';
  const yLlamada = yImagen + lado + 26;
  pastilla(ctx, llamada, ancho / 2, yLlamada, 34, c.primario, c.sobrePrimario, cuerpo(d.marca, 34, 700), 'center');
  ctx.fillStyle = c.texto;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = cuerpo(d.marca, 30, 600);
  const lineas = d.contacto.slice(0, 3).map((l) => (l.red === 'whatsapp' || (l.red === 'facebook' && !l.texto.includes('facebook.com')) ? `${l.etiqueta} ${l.texto}` : l.texto));
  // En dos renglones como máximo: el último termina antes de ZONA_SEGURA_DE_HISTORIA.abajo.
  const renglones = lineas.length > 2 ? [lineas[0]!, lineas.slice(1).join(' · ')] : lineas;
  renglones.forEach((texto, i) => ctx.fillText(caber(ctx, texto, ancho - 160), ancho / 2, yLlamada + 65 + 42 + i * 40));
}

function ficha(ctx: CanvasRenderingContext2D, base: HTMLImageElement, d: DatosDePieza, logo: HTMLImageElement | null, c: Colores) {
  const [ancho, alto] = [1080, 1350];
  const margen = 110;
  ctx.fillStyle = c.fondo;
  ctx.fillRect(0, 0, ancho, alto);
  // El sello arranca en el mismo margen que el texto de abajo.
  const radio = 46;
  sello(ctx, margen + radio, 74, radio, logo, d.negocio.nombre, d.marca, c);
  ctx.fillStyle = c.texto;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = titulos(d.marca, 40);
  const xNombre = margen + radio * 2 + 24;
  ctx.fillText(caber(ctx, d.negocio.nombre, ancho - margen - xNombre), xNombre, 76);
  const lado = 820;
  ctx.drawImage(base, (ancho - lado) / 2, 140, lado, lado);

  ctx.textBaseline = 'alphabetic';
  let y = 1010;
  ctx.fillStyle = c.texto;
  ctx.font = cuerpo(d.marca, 30, 400);
  for (const linea of partirTexto(ctx, d.producto.descripcion, ancho - margen * 2, 2)) {
    ctx.fillText(linea, margen, y);
    y += 40;
  }
  y += 8;
  ctx.font = cuerpo(d.marca, 27, 500);
  for (const caracteristica of d.producto.caracteristicas.slice(0, 3)) {
    ctx.fillStyle = c.acento;
    ctx.beginPath();
    ctx.arc(margen + 8, y - 9, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.texto;
    ctx.fillText(caber(ctx, caracteristica, ancho - margen * 2 - 30), margen + 28, y);
    y += 36;
  }

  const pie = 92;
  ctx.fillStyle = c.primario;
  ctx.fillRect(0, alto - pie, ancho, pie);
  ctx.fillStyle = c.sobrePrimario;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = cuerpo(d.marca, 30, 700);
  const contacto = contactoEnUnaLinea(d.contacto, 3) || d.negocio.frase;
  ctx.fillText(caber(ctx, contacto, ancho - 120), ancho / 2, alto - pie / 2);
}

const DIBUJO: Record<FormatoDePieza, typeof post> = { post, historia, ficha };

function aBlob(lienzo: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolver, rechazar) => {
    lienzo.toBlob((blob) => (blob ? resolver(blob) : rechazar(new Error('No se pudo crear la imagen'))), 'image/jpeg', 0.9);
  });
}

/** Dibuja la pieza del formato pedido. Si el logo no se deja leer, sale con las iniciales. */
export async function dibujarFormato(formato: FormatoDePieza, datos: DatosDePieza): Promise<Blob> {
  const base = await imagenDeBlob(datos.base);
  const logo = datos.logoUrl ? await cargarImagen(datos.logoUrl).catch(() => null) : null;
  const { ancho, alto } = FORMATO[formato];
  const c = coloresDe(datos.marca);
  const enLienzo = (conLogo: HTMLImageElement | null) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    const ctx = lienzo.getContext('2d');
    if (!ctx) throw new Error('Tu navegador no permite crear imágenes');
    DIBUJO[formato](ctx, base, datos, conLogo, c);
    return aBlob(lienzo);
  };
  try {
    return await enLienzo(logo);
  } catch (e) {
    // Un logo de otro sitio sin permiso deja el lienzo bloqueado: se rehace con las iniciales.
    if (!logo) throw e;
    return enLienzo(null);
  }
}
