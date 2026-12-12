import { contraste, textoLegibleSobre, type PropuestaMarca } from '@crearticulo/agents';
import { contactoEnUnaLinea, mezclar, type LineaDeContacto } from '@crearticulo/templates';
import {
  FORMATO_DE_PLATAFORMA,
  type Estructura,
  type FormatoDePlataforma,
  type TextosDePieza,
} from '@crearticulo/templates/descargas';
import { ZONA_SEGURA_DE_HISTORIA, caber, cargarImagen, coloresDe, cuerpo, imagenDeBlob, partirTexto, pastilla, sello, titulos, type Colores } from './formatos.ts';

/**
 * US-CRE-22: las piezas de cada plataforma. La pieza de venta sigue lo que
 * usan los negocios en su catálogo de WhatsApp: el logo arriba, el nombre del
 * producto enorme, sus datos clave, la foto al centro, el precio destacado,
 * una llamada a la acción y el teléfono y la dirección abajo. Hay 3
 * estructuras (Oferta, Vibrante y Editorial) y el dueño califica cuál le vende
 * mejor. La foto es siempre la del producto, sin textos dentro: el texto se
 * dibuja encima con las tipografías de la marca.
 */
export interface DatosDePiezaDePlataforma {
  /** La imagen cuadrada del producto, sin nombre ni precio (dibujarPieza con soloImagen). */
  imagen: Blob;
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>;
  negocio: { nombre: string; frase: string };
  logoUrl: string | null | undefined;
  contacto: LineaDeContacto[];
  direccion?: string | null;
  textos: TextosDePieza;
  estructura: Estructura;
}

export interface DatosDePortada {
  /** Hasta 3 imágenes cuadradas de productos, sin textos. */
  imagenes: Blob[];
  marca: Pick<PropuestaMarca, 'paleta' | 'tipografias'>;
  negocio: { nombre: string; frase: string };
  logoUrl: string | null | undefined;
  contacto: LineaDeContacto[];
  direccion?: string | null;
}

interface Rect { x: number; y: number; w: number; h: number }

/** Los colores de cada estructura, sacados de la paleta de la marca. */
interface Tinta {
  fondo: string;
  fondo2: string;
  texto: string;
  suave: string;
  /** La etiqueta del precio. */
  etiqueta: string;
  sobreEtiqueta: string;
  /** La franja o la pastilla de la llamada a la acción. */
  franja: string;
  sobreFranja: string;
}

function tintaDe(estructura: Estructura, c: Colores): Tinta {
  if (estructura === 'oferta') {
    // Un fondo oscuro: el color de texto de la marca si ya es oscuro.
    const oscuro = textoLegibleSobre(c.texto) === '#FFFFFF' ? c.texto : '#16131A';
    const etiqueta = contraste(c.acento, oscuro) >= 3 ? c.acento : c.fondo;
    return {
      fondo: oscuro,
      fondo2: mezclar(oscuro, c.primario, 0.3),
      texto: '#FFFFFF',
      suave: 'rgba(255,255,255,0.78)',
      etiqueta,
      sobreEtiqueta: textoLegibleSobre(etiqueta),
      franja: etiqueta,
      sobreFranja: textoLegibleSobre(etiqueta),
    };
  }
  if (estructura === 'vibrante') {
    const fondo2 = mezclar(c.primario, c.acento, 0.35);
    return {
      fondo: c.primario,
      fondo2,
      texto: c.sobrePrimario,
      suave: c.sobrePrimario,
      etiqueta: c.fondo,
      sobreEtiqueta: c.texto,
      franja: c.fondo,
      sobreFranja: c.texto,
    };
  }
  return {
    fondo: c.fondo,
    fondo2: mezclar(c.fondo, c.primario, 0.08),
    texto: c.texto,
    suave: mezclar(c.texto, c.fondo, 0.28),
    etiqueta: c.acento,
    sobreEtiqueta: c.sobreAcento,
    franja: c.primario,
    sobreFranja: c.sobrePrimario,
  };
}

function pintarFondo(ctx: CanvasRenderingContext2D, ancho: number, alto: number, estructura: Estructura, t: Tinta, c: Colores) {
  if (estructura === 'editorial') {
    ctx.fillStyle = t.fondo;
    ctx.fillRect(0, 0, ancho, alto);
    ctx.fillStyle = c.primario;
    ctx.fillRect(0, 0, ancho, Math.max(10, alto * 0.012));
    return;
  }
  const g = estructura === 'oferta' ? ctx.createLinearGradient(0, 0, 0, alto) : ctx.createLinearGradient(0, 0, ancho, alto);
  g.addColorStop(0, t.fondo);
  g.addColorStop(1, t.fondo2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ancho, alto);
  ctx.save();
  if (estructura === 'vibrante') {
    // Círculos grandes y una trama de puntos, como los fondos de oferta de tienda.
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(ancho * 0.92, alto * 0.14, ancho * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ancho * 0.05, alto * 0.86, ancho * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    const paso = ancho * 0.022;
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 5; j += 1) {
        ctx.beginPath();
        ctx.arc(ancho * 0.07 + j * paso, alto * 0.42 + i * paso, ancho * 0.004, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Oferta: una luz diagonal suave detrás del producto.
    const luz = ctx.createRadialGradient(ancho * 0.5, alto * 0.55, 0, ancho * 0.5, alto * 0.55, ancho * 0.6);
    luz.addColorStop(0, 'rgba(255,255,255,0.10)');
    luz.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = luz;
    ctx.fillRect(0, 0, ancho, alto);
  }
  ctx.restore();
}

/** El tamaño más grande (hasta `maximo`) en que el título entra en 2 líneas. */
function tamanoDelTitulo(ctx: CanvasRenderingContext2D, texto: string, ancho: number, marca: DatosDePiezaDePlataforma['marca'], maximo: number, minimo: number): number {
  for (let t = maximo; t > minimo; t -= Math.max(2, maximo * 0.05)) {
    ctx.font = titulos(marca, t, 800);
    const lineas = partirTexto(ctx, texto, ancho, 99);
    const palabraMasLarga = Math.max(...texto.split(/\s+/).map((p) => ctx.measureText(p).width));
    if (lineas.length <= 2 && palabraMasLarga <= ancho) return t;
  }
  return minimo;
}

function imagenConSombra(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, lado: number, radio: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = lado * 0.06;
  ctx.shadowOffsetY = lado * 0.03;
  ctx.beginPath();
  ctx.roundRect(x, y, lado, lado, radio);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, lado, lado, radio);
  ctx.clip();
  ctx.drawImage(img, x, y, lado, lado);
  ctx.restore();
}

function redesCortas(contacto: LineaDeContacto[]): string[] {
  return contacto.filter((l) => l.red === 'instagram' || l.red === 'tiktok' || l.red === 'facebook').slice(0, 2).map((l) => l.texto);
}

/** El precio en una etiqueta con "Precio" arriba. Devuelve su alto. */
function etiquetaDePrecio(ctx: CanvasRenderingContext2D, precio: string, derecha: number, abajo: number, u: number, t: Tinta, marca: DatosDePiezaDePlataforma['marca']) {
  const grande = 64 * u;
  ctx.font = titulos(marca, grande, 800);
  const ancho = Math.max(ctx.measureText(precio).width, 120 * u) + 52 * u;
  const alto = grande * 1.95;
  const [x, y] = [derecha - ancho, abajo - alto];
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = 24 * u;
  ctx.shadowOffsetY = 8 * u;
  ctx.fillStyle = t.etiqueta;
  ctx.beginPath();
  ctx.roundRect(x, y, ancho, alto, 22 * u);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = t.sobreEtiqueta;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = cuerpo(marca, 24 * u, 800);
  ctx.fillText('PRECIO', x + ancho / 2, y + 38 * u);
  ctx.font = titulos(marca, grande, 800);
  ctx.fillText(precio, x + ancho / 2, y + alto - 24 * u);
  return alto;
}

/**
 * La pieza de venta dentro de un rectángulo (todo el lienzo, o la zona segura
 * de una historia). Arriba se reparte de arriba hacia abajo (logo, nombre,
 * datos) y el pie de abajo hacia arriba (contacto, llamada); la foto ocupa lo
 * que queda en medio, cuadrada.
 */
function anuncio(ctx: CanvasRenderingContext2D, r: Rect, d: DatosDePiezaDePlataforma, logo: HTMLImageElement | null, img: HTMLImageElement, t: Tinta, c: Colores) {
  const u = r.w / 1080;
  const m = 64 * u;
  const centrado = d.estructura !== 'editorial';
  const { marca } = d;

  // Cabecera: el sello y el nombre del negocio a la izquierda, sus redes a la derecha.
  const radio = 48 * u;
  let y = r.y + 52 * u;
  sello(ctx, r.x + m + radio, y + radio, radio, logo, d.negocio.nombre, marca, c);
  ctx.fillStyle = t.texto;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = titulos(marca, 32 * u, 700);
  ctx.fillText(caber(ctx, d.negocio.nombre, r.w * 0.45), r.x + m + radio * 2 + 20 * u, y + radio);
  ctx.textAlign = 'right';
  ctx.font = cuerpo(marca, 24 * u, 700);
  ctx.fillStyle = t.suave;
  redesCortas(d.contacto).forEach((texto, i, todas) => {
    ctx.fillText(caber(ctx, texto, r.w * 0.36), r.x + r.w - m, y + radio + (i - (todas.length - 1) / 2) * 32 * u);
  });
  y += radio * 2 + 30 * u;

  // El nombre del producto, enorme y en mayúsculas.
  const anchoTexto = r.w - m * 2;
  const titulo = d.estructura === 'editorial' ? d.textos.titulo : d.textos.titulo.toLocaleUpperCase('es-PE');
  const tamano = tamanoDelTitulo(ctx, titulo, anchoTexto, marca, (d.estructura === 'editorial' ? 84 : 108) * u, 52 * u);
  ctx.font = titulos(marca, tamano, 800);
  ctx.fillStyle = t.texto;
  ctx.textAlign = centrado ? 'center' : 'left';
  ctx.textBaseline = 'alphabetic';
  const xTexto = centrado ? r.x + r.w / 2 : r.x + m;
  for (const linea of partirTexto(ctx, titulo, anchoTexto, 2)) {
    y += tamano * 0.98;
    ctx.fillText(linea, xTexto, y);
  }

  // Los datos clave, en una o dos líneas.
  if (d.textos.datos.length > 0) {
    ctx.font = cuerpo(marca, 34 * u, 700);
    ctx.fillStyle = d.estructura === 'editorial' ? t.suave : t.texto;
    y += 14 * u;
    for (const linea of partirTexto(ctx, d.textos.datos.join(' · '), anchoTexto, 2)) {
      y += 42 * u;
      ctx.fillText(linea, xTexto, y);
    }
  }
  y += 28 * u;

  // El pie, de abajo hacia arriba: dirección, teléfono y la llamada a la acción.
  let abajo = r.y + r.h - 44 * u;
  const whatsapp = d.contacto.find((l) => l.red === 'whatsapp')?.texto;
  const direccion = (d.direccion ?? '').trim();
  const telefono = whatsapp ?? contactoEnUnaLinea(d.contacto.filter((l) => l.red !== 'instagram' && l.red !== 'tiktok' && l.red !== 'facebook'), 1);
  if (d.estructura === 'editorial') {
    const pie = 96 * u;
    ctx.fillStyle = t.franja;
    ctx.fillRect(r.x, r.y + r.h - pie, r.w, pie);
    ctx.fillStyle = t.sobreFranja;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = cuerpo(marca, 30 * u, 700);
    const linea = [contactoEnUnaLinea(d.contacto, 2), direccion].filter(Boolean).join(' · ') || d.negocio.frase;
    ctx.fillText(caber(ctx, linea, r.w - m * 2), r.x + r.w / 2, r.y + r.h - pie / 2);
    abajo = r.y + r.h - pie - 26 * u;
    const alto = 34 * u * 1.9;
    pastilla(ctx, d.textos.llamada, r.x + r.w / 2, abajo - alto, 34 * u, c.primario, c.sobrePrimario, cuerpo(marca, 34 * u, 800), 'center');
    abajo -= alto + 26 * u;
  } else {
    if (direccion) {
      ctx.font = cuerpo(marca, 26 * u, 700);
      ctx.fillStyle = t.suave;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(caber(ctx, direccion.toLocaleUpperCase('es-PE'), r.w * 0.55), r.x + r.w - m, abajo);
      abajo -= 38 * u;
    }
    if (telefono) {
      ctx.font = titulos(marca, 54 * u, 800);
      ctx.fillStyle = t.texto;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(caber(ctx, telefono, r.w * 0.55), r.x + r.w - m, abajo);
      const alto = 26 * u * 1.9;
      pastilla(ctx, 'CONTÁCTANOS', r.x + m, abajo - alto + 4 * u, 26 * u, t.texto, t.fondo, cuerpo(marca, 26 * u, 800), 'left');
      abajo -= 54 * u + 30 * u;
    }
    // La llamada a la acción: una franja inclinada (Oferta) o una frase en mayúsculas (Vibrante).
    const llamada = d.textos.llamada.toLocaleUpperCase('es-PE');
    if (d.estructura === 'oferta') {
      const alto = 92 * u;
      ctx.save();
      ctx.translate(r.x + r.w / 2, abajo - alto / 2);
      ctx.rotate(-0.025);
      ctx.fillStyle = t.franja;
      ctx.fillRect(-r.w / 2 - 20 * u, -alto / 2, r.w + 40 * u, alto);
      ctx.fillStyle = t.sobreFranja;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = titulos(marca, 46 * u, 800);
      ctx.fillText(caber(ctx, llamada, r.w - m * 2), 0, 4 * u);
      ctx.restore();
      abajo -= alto + 22 * u;
    } else {
      const alto = 40 * u * 1.9;
      pastilla(ctx, llamada, r.x + r.w / 2, abajo - alto, 40 * u, t.franja, t.sobreFranja, titulos(marca, 40 * u, 800), 'center');
      abajo -= alto + 22 * u;
    }
  }

  // La foto, cuadrada, en lo que queda entre los textos de arriba y el pie.
  const lado = Math.max(120 * u, Math.min(r.w - m * 2, abajo - y));
  const xImagen = r.x + (r.w - lado) / 2;
  imagenConSombra(ctx, img, xImagen, y, lado, d.estructura === 'editorial' ? 12 * u : 28 * u);
  // El precio, abajo a la derecha de la foto, saliendo un poco de ella.
  etiquetaDePrecio(ctx, d.textos.precio, Math.min(r.x + r.w - m * 0.6, xImagen + lado + 40 * u), y + lado + 18 * u, u, t, marca);
}

/** La novedad u oferta de Google: la foto a la izquierda y los textos a la derecha. */
function publicacion(ctx: CanvasRenderingContext2D, ancho: number, alto: number, d: DatosDePiezaDePlataforma, logo: HTMLImageElement | null, img: HTMLImageElement, t: Tinta, c: Colores) {
  const u = alto / 900;
  const m = 56 * u;
  const lado = alto - m * 2;
  imagenConSombra(ctx, img, m, m, lado, 24 * u);
  const x = m * 2 + lado;
  const anchoTexto = ancho - x - m;
  const { marca } = d;
  const radio = 34 * u;
  sello(ctx, x + radio, m + radio, radio, logo, d.negocio.nombre, marca, c);
  ctx.fillStyle = t.texto;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = titulos(marca, 26 * u, 700);
  ctx.fillText(caber(ctx, d.negocio.nombre, anchoTexto - radio * 2 - 16 * u), x + radio * 2 + 16 * u, m + radio);
  let y = m + radio * 2 + 30 * u;
  const titulo = d.estructura === 'editorial' ? d.textos.titulo : d.textos.titulo.toLocaleUpperCase('es-PE');
  const tamano = tamanoDelTitulo(ctx, titulo, anchoTexto, marca, 64 * u, 34 * u);
  ctx.font = titulos(marca, tamano, 800);
  ctx.textBaseline = 'alphabetic';
  for (const linea of partirTexto(ctx, titulo, anchoTexto, 2)) {
    y += tamano;
    ctx.fillText(linea, x, y);
  }
  ctx.font = cuerpo(marca, 26 * u, 600);
  ctx.fillStyle = d.estructura === 'editorial' ? t.suave : t.texto;
  y += 10 * u;
  for (const linea of partirTexto(ctx, d.textos.datos.join(' · '), anchoTexto, 3)) {
    y += 34 * u;
    ctx.fillText(linea, x, y);
  }
  y += 34 * u;
  const altoPastilla = 30 * u * 1.9;
  pastilla(ctx, d.textos.precio, x, y, 40 * u, t.etiqueta, t.sobreEtiqueta, titulos(marca, 40 * u, 800), 'left');
  y += 40 * u * 1.9 + 24 * u;
  pastilla(ctx, d.textos.llamada, x, y, 30 * u, t.franja, t.sobreFranja, cuerpo(marca, 30 * u, 800), 'left');
  y += altoPastilla + 30 * u;
  ctx.fillStyle = t.texto;
  ctx.font = cuerpo(marca, 26 * u, 700);
  const lineas = [contactoEnUnaLinea(d.contacto, 2), (d.direccion ?? '').trim()].filter(Boolean);
  lineas.forEach((linea, i) => ctx.fillText(caber(ctx, linea, anchoTexto), x, Math.min(alto - m, y + i * 36 * u)));
}

/** La portada de la página de Facebook: la marca a la izquierda y hasta 3 productos a la derecha. */
function portada(ctx: CanvasRenderingContext2D, ancho: number, alto: number, d: DatosDePortada, logo: HTMLImageElement | null, imagenes: HTMLImageElement[], c: Colores) {
  const u = alto / 630;
  const g = ctx.createLinearGradient(0, 0, ancho, alto);
  g.addColorStop(0, c.primario);
  g.addColorStop(1, mezclar(c.primario, c.acento, 0.45));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ancho, alto);
  const m = 70 * u;
  const lado = alto * 0.62;
  const separacion = 28 * u;
  const anchoFotos = imagenes.length > 0 ? imagenes.length * lado + (imagenes.length - 1) * separacion : 0;
  const xFotos = ancho - m - anchoFotos;
  imagenes.forEach((img, i) => imagenConSombra(ctx, img, xFotos + i * (lado + separacion), (alto - lado) / 2, lado, 24 * u));

  const anchoTexto = (imagenes.length > 0 ? xFotos : ancho) - m * 2;
  const radio = 64 * u;
  const { marca } = d;
  sello(ctx, m + radio, alto * 0.3, radio, logo, d.negocio.nombre, marca, c);
  ctx.fillStyle = c.sobrePrimario;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const tamano = tamanoDelTitulo(ctx, d.negocio.nombre, anchoTexto, marca, 76 * u, 40 * u);
  ctx.font = titulos(marca, tamano, 800);
  let y = alto * 0.3 + radio + 30 * u;
  for (const linea of partirTexto(ctx, d.negocio.nombre, anchoTexto, 2)) {
    y += tamano;
    ctx.fillText(linea, m, y);
  }
  ctx.font = cuerpo(marca, 30 * u, 500);
  for (const linea of partirTexto(ctx, d.negocio.frase, anchoTexto, 2)) {
    y += 40 * u;
    ctx.fillText(linea, m, y);
  }
  const contacto = [contactoEnUnaLinea(d.contacto, 2), (d.direccion ?? '').trim()].filter(Boolean).join(' · ');
  if (contacto) {
    ctx.font = cuerpo(marca, 26 * u, 700);
    ctx.fillText(caber(ctx, contacto, anchoTexto), m, Math.min(alto - 40 * u, y + 52 * u));
  }
}

function aBlob(lienzo: HTMLCanvasElement, tipo: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<Blob> {
  return new Promise((resolver, rechazar) => {
    lienzo.toBlob((blob) => (blob ? resolver(blob) : rechazar(new Error('No se pudo crear la imagen'))), tipo, 0.92);
  });
}

function nuevoLienzo(ancho: number, alto: number) {
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no permite crear imágenes');
  return { lienzo, ctx };
}

/** Con un logo de otro sitio sin permiso el lienzo queda bloqueado: se rehace con las iniciales. */
async function conLogoOIniciales(logoUrl: string | null | undefined, dibujar: (logo: HTMLImageElement | null) => Promise<Blob>): Promise<Blob> {
  const logo = logoUrl ? await cargarImagen(logoUrl).catch(() => null) : null;
  try {
    return await dibujar(logo);
  } catch (e) {
    if (!logo) throw e;
    return dibujar(null);
  }
}

/** Dibuja una pieza de producto en el formato de plataforma pedido. */
export async function dibujarFormatoDePlataforma(formato: FormatoDePlataforma, d: DatosDePiezaDePlataforma): Promise<Blob> {
  const { ancho, alto, dibujo } = FORMATO_DE_PLATAFORMA[formato];
  const img = await imagenDeBlob(d.imagen);
  const c = coloresDe(d.marca);
  if (dibujo === 'limpia') {
    const { lienzo, ctx } = nuevoLienzo(ancho, alto);
    ctx.drawImage(img, 0, 0, ancho, alto);
    return aBlob(lienzo);
  }
  if (dibujo === 'portada') throw new Error('La portada se arma con dibujarPortada');
  const t = tintaDe(d.estructura, c);
  return conLogoOIniciales(d.logoUrl, async (logo) => {
    const { lienzo, ctx } = nuevoLienzo(ancho, alto);
    pintarFondo(ctx, ancho, alto, d.estructura, t, c);
    if (dibujo === 'publicacion') {
      publicacion(ctx, ancho, alto, d, logo, img, t, c);
    } else if (dibujo === 'historia') {
      // Todo lo que se lee va dentro de la zona segura de las historias.
      const { arriba, abajo } = ZONA_SEGURA_DE_HISTORIA;
      anuncio(ctx, { x: 0, y: arriba, w: ancho, h: abajo - arriba }, d, logo, img, t, c);
    } else {
      anuncio(ctx, { x: 0, y: 0, w: ancho, h: alto }, d, logo, img, t, c);
    }
    return aBlob(lienzo);
  });
}

export async function dibujarPortada(d: DatosDePortada): Promise<Blob> {
  const { ancho, alto } = FORMATO_DE_PLATAFORMA['fb-portada'];
  const imagenes = await Promise.all(d.imagenes.slice(0, 3).map(imagenDeBlob));
  const c = coloresDe(d.marca);
  return conLogoOIniciales(d.logoUrl, async (logo) => {
    const { lienzo, ctx } = nuevoLienzo(ancho, alto);
    portada(ctx, ancho, alto, d, logo, imagenes, c);
    // PNG: Facebook recomienda PNG cuando la portada lleva logo o texto.
    return aBlob(lienzo, 'image/png');
  });
}

/** La extensión del archivo de cada formato. */
export function extensionDe(formato: FormatoDePlataforma): 'jpg' | 'png' {
  return formato === 'fb-portada' ? 'png' : 'jpg';
}
