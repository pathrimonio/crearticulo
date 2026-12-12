import {
  appendBezierCurve,
  clip,
  closePath,
  degrees,
  endPath,
  lineTo,
  moveTo,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setCharacterSpacing,
  StandardFonts,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from 'pdf-lib';
import { colorPorRol, contraste, textoLegibleSobre, type EstiloDePresentacion } from '@crearticulo/agents';
import type { CatalogoExportable, ProductoExportable } from './exportable.ts';
import { esTipografiaSerif, monograma, numeroDeRevista } from './index.ts';
import { contactoEnUnaLinea } from './contacto.ts';
import { disenoDelCatalogo, type DisenoDeCatalogo, type IdDeDiseno } from './disenos.ts';

/**
 * HU10 c1: el catálogo en PDF, con portada, índice y una sección por
 * categoría, pintado con los colores de la marca y con la presentación que el
 * Estratega eligió para el rubro (editorial, vitrina, ficha técnica o
 * cercana). La imagen de cada producto llega ya armada (la misma que el JPG)
 * y el texto va como texto del PDF, así se puede buscar y copiar.
 *
 * Usa las fuentes estándar del PDF, que no hay que incrustar: Times si la
 * tipografía de la marca tiene remate y Helvetica si no. Las letras del
 * español entran todas; lo que no entra (emojis, por ejemplo) se omite.
 */

const ANCHO = 595.28; // A4 en puntos
const ALTO = 841.89;
const MARGEN = 48;

/** Cuántas fichas entran por página según la presentación. */
const POR_PAGINA: Record<EstiloDePresentacion, number> = { editorial: 2, vitrina: 4, tecnico: 3, cercano: 3 };

/** Los caracteres extra que la codificación WinAnsi de las fuentes estándar sí tiene. */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

export function aTextoDelPdf(texto: string): string {
  let limpio = '';
  for (const letra of texto.normalize('NFC').replace(/[\t\r]/g, ' ')) {
    const codigo = letra.codePointAt(0)!;
    if ((codigo >= 0x20 && codigo <= 0x7e) || (codigo >= 0xa0 && codigo <= 0xff) || WIN_ANSI_EXTRA.has(letra) || letra === '\n') {
      limpio += letra;
    } else {
      // Una letra con tilde que no está (por ejemplo ă) queda sin tilde; lo demás se omite.
      const base = letra.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (base !== letra && /^[\x20-\x7e]+$/.test(base)) limpio += base;
    }
  }
  return limpio.replace(/ {2,}/g, ' ');
}

function color(hex: string): RGB {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Corta el texto en líneas que entran en el ancho. */
export function partirEnLineas(texto: string, fuente: PDFFont, tamano: number, ancho: number): string[] {
  const lineas: string[] = [];
  for (const parrafo of aTextoDelPdf(texto).split('\n')) {
    let actual = '';
    for (const palabra of parrafo.split(' ').filter(Boolean)) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (fuente.widthOfTextAtSize(prueba, tamano) <= ancho) {
        actual = prueba;
        continue;
      }
      if (actual) lineas.push(actual);
      // Una palabra más larga que la línea se corta.
      let resto = palabra;
      while (fuente.widthOfTextAtSize(resto, tamano) > ancho && resto.length > 1) {
        let corte = resto.length - 1;
        while (corte > 1 && fuente.widthOfTextAtSize(resto.slice(0, corte), tamano) > ancho) corte -= 1;
        lineas.push(resto.slice(0, corte));
        resto = resto.slice(corte);
      }
      actual = resto;
    }
    lineas.push(actual);
  }
  return lineas;
}

interface Paleta {
  fondo: RGB;
  texto: RGB;
  primario: RGB;
  sobrePrimario: RGB;
  /** El primario si se lee sobre el fondo; si no, el color de texto. */
  primarioLegible: RGB;
  acento: RGB;
  sobreAcento: RGB;
  suave: RGB;
  sobreSuave: RGB;
}

function paletaDe(catalogo: CatalogoExportable): Paleta {
  const marca = { paleta: catalogo.marca.paleta };
  const fondo = colorPorRol(marca, 'fondo') ?? '#FFFFFF';
  const texto = colorPorRol(marca, 'texto') ?? textoLegibleSobre(fondo);
  const primario = colorPorRol(marca, 'primario') ?? texto;
  const acento = colorPorRol(marca, 'acento') ?? primario;
  const suave = colorPorRol(marca, 'secundario') ?? colorPorRol(marca, 'apoyo') ?? fondo;
  return {
    fondo: color(fondo),
    texto: color(texto),
    primario: color(primario),
    sobrePrimario: color(textoLegibleSobre(primario)),
    primarioLegible: color(contraste(primario, fondo) >= 4.5 ? primario : texto),
    acento: color(acento),
    sobreAcento: color(textoLegibleSobre(acento)),
    suave: color(suave),
    sobreSuave: color(textoLegibleSobre(suave, texto)),
  };
}

interface Fuentes {
  titulos: PDFFont;
  normal: PDFFont;
  negrita: PDFFont;
  cursiva: PDFFont;
}

interface Lienzo {
  catalogo: CatalogoExportable;
  fuentes: Fuentes;
  paleta: Paleta;
  estilo: EstiloDePresentacion;
  /** FIA-9: el diseño del catálogo (portada, páginas y aperturas). */
  diseno: DisenoDeCatalogo;
  /** El logo del negocio, si lo subió al iniciar. Es el sello de la marca; sin él, sus iniciales. */
  logo?: PDFImage;
}

function escribir(pagina: PDFPage, lineas: string[], x: number, y: number, fuente: PDFFont, tamano: number, tinta: RGB, interlinea = 1.3): number {
  let cursor = y;
  for (const linea of lineas) {
    pagina.drawText(linea, { x, y: cursor, size: tamano, font: fuente, color: tinta });
    cursor -= tamano * interlinea;
  }
  return cursor;
}

/** Texto en versalitas espaciadas (antetítulos, rótulos). Devuelve su ancho. */
function espaciado(pagina: PDFPage, texto: string, x: number, y: number, fuente: PDFFont, tamano: number, tinta: RGB, espacio = 1.6): number {
  const limpio = aTextoDelPdf(texto).toUpperCase();
  pagina.pushOperators(setCharacterSpacing(espacio));
  pagina.drawText(limpio, { x, y, size: tamano, font: fuente, color: tinta });
  pagina.pushOperators(setCharacterSpacing(0));
  return fuente.widthOfTextAtSize(limpio, tamano) + espacio * Math.max(0, limpio.length - 1);
}

function centrar(pagina: PDFPage, texto: string, y: number, fuente: PDFFont, tamano: number, tinta: RGB, ancho = ANCHO - 2 * MARGEN, x0 = MARGEN): number {
  const lineas = partirEnLineas(texto, fuente, tamano, ancho);
  for (const [i, linea] of lineas.entries()) {
    const w = fuente.widthOfTextAtSize(linea, tamano);
    pagina.drawText(linea, { x: x0 + (ancho - w) / 2, y: y - i * tamano * 1.2, size: tamano, font: fuente, color: tinta });
  }
  return y - lineas.length * tamano * 1.2;
}

/** El tamaño más grande (hasta `maximo`) con el que el texto entra en `lineas` líneas. */
function tamanoQueEntra(texto: string, fuente: PDFFont, ancho: number, maximo: number, minimo: number, lineas = 2): number {
  for (let t = maximo; t > minimo; t -= 2) {
    if (partirEnLineas(texto, fuente, t, ancho).length <= lineas) return t;
  }
  return minimo;
}

/** Un rectángulo con esquinas redondeadas. (x, y) es la esquina de abajo a la izquierda. */
function rectanguloRedondo(pagina: PDFPage, x: number, y: number, ancho: number, alto: number, radio: number, relleno: RGB) {
  const r = Math.min(radio, ancho / 2, alto / 2);
  const camino = `M ${r} 0 H ${ancho - r} Q ${ancho} 0 ${ancho} ${r} V ${alto - r} Q ${ancho} ${alto} ${ancho - r} ${alto} `
    + `H ${r} Q 0 ${alto} 0 ${alto - r} V ${r} Q 0 0 ${r} 0 Z`;
  pagina.drawSvgPath(camino, { x, y: y + alto, color: relleno, borderWidth: 0 });
}

function fondo(pagina: PDFPage, tinta: RGB) {
  pagina.drawRectangle({ x: 0, y: 0, width: ANCHO, height: ALTO, color: tinta });
}

/** El contorno del sello, para recortar el logo: un círculo (con cuatro curvas) o un cuadrado. */
function trazoDelSello(cx: number, cy: number, r: number, cuadrado: boolean) {
  if (cuadrado) return [rectangle(cx - r, cy - r, 2 * r, 2 * r)];
  const k = r * 0.5523;
  return [
    moveTo(cx + r, cy),
    appendBezierCurve(cx + r, cy + k, cx + k, cy + r, cx, cy + r),
    appendBezierCurve(cx - k, cy + r, cx - r, cy + k, cx - r, cy),
    appendBezierCurve(cx - r, cy - k, cx - k, cy - r, cx, cy - r),
    appendBezierCurve(cx + k, cy - r, cx + r, cy - k, cx + r, cy),
    closePath(),
  ];
}

/**
 * El sello del negocio, en círculo o cuadrado: su logo recortado con esa
 * forma (sobre blanco por si tiene partes transparentes), o sin logo sus
 * iniciales sobre el acento.
 */
function sello(pagina: PDFPage, l: Lienzo, cx: number, cy: number, radio: number, cuadrado = false) {
  if (l.logo) {
    const blanco = rgb(1, 1, 1);
    if (cuadrado) {
      pagina.drawRectangle({ x: cx - radio, y: cy - radio, width: 2 * radio, height: 2 * radio, color: blanco });
    } else {
      pagina.drawCircle({ x: cx, y: cy, size: radio, color: blanco });
    }
    // Máscara: el logo (cuadrado) llena el círculo o el cuadrado y lo que sobra queda fuera.
    pagina.pushOperators(pushGraphicsState(), ...trazoDelSello(cx, cy, radio, cuadrado), clip(), endPath());
    pagina.drawImage(l.logo, { x: cx - radio, y: cy - radio, width: 2 * radio, height: 2 * radio });
    pagina.pushOperators(popGraphicsState());
    return;
  }
  if (cuadrado) {
    pagina.drawRectangle({ x: cx - radio, y: cy - radio, width: 2 * radio, height: 2 * radio, color: l.paleta.acento });
  } else {
    pagina.drawCircle({ x: cx, y: cy, size: radio, color: l.paleta.acento });
  }
  const letras = aTextoDelPdf(monograma(l.catalogo.negocio.nombre));
  const tamano = radio * (letras.length > 1 ? 0.8 : 1.1);
  const ancho = l.fuentes.titulos.widthOfTextAtSize(letras, tamano);
  pagina.drawText(letras, { x: cx - ancho / 2, y: cy - tamano * 0.35, size: tamano, font: l.fuentes.titulos, color: l.paleta.sobreAcento });
}

/** "WhatsApp 999 888 777 · @negocio", o '' si el dueño no dejó contacto. */
function contacto(l: Lienzo, maximo = 3): string {
  return aTextoDelPdf(contactoEnUnaLinea(l.catalogo.negocio.contacto ?? [], maximo));
}

function piePagina(pagina: PDFPage, numero: number, l: Lienzo, tinta = l.paleta.texto) {
  const datos = contacto(l, 2);
  const texto = aTextoDelPdf([l.catalogo.negocio.nombre, datos, String(numero)].filter(Boolean).join(' · '));
  const ancho = l.fuentes.normal.widthOfTextAtSize(texto, 9);
  pagina.drawText(texto, { x: (ANCHO - ancho) / 2, y: 24, size: 9, font: l.fuentes.normal, color: tinta, opacity: 0.7 });
}

/** Dibuja la imagen del producto (o un recuadro con su inicial) en una caja cuadrada. */
function imagenEnCaja(pagina: PDFPage, l: Lienzo, imagen: PDFImage | undefined, nombre: string, x: number, y: number, lado: number) {
  if (imagen) {
    pagina.drawImage(imagen, { x, y, width: lado, height: lado });
    return;
  }
  pagina.drawRectangle({ x, y, width: lado, height: lado, color: l.paleta.suave });
  const inicial = aTextoDelPdf(nombre.trim().charAt(0).toUpperCase()) || '·';
  const tamano = lado * 0.5;
  const ancho = l.fuentes.titulos.widthOfTextAtSize(inicial, tamano);
  pagina.drawText(inicial, { x: x + (lado - ancho) / 2, y: y + lado * 0.32, size: tamano, font: l.fuentes.titulos, color: l.paleta.sobreSuave });
}

/** Texto en versalitas espaciadas, centrado en la página. */
function espaciadoCentrado(pagina: PDFPage, texto: string, y: number, fuente: PDFFont, tamano: number, tinta: RGB, espacio = 1.6) {
  const limpio = aTextoDelPdf(texto).toUpperCase();
  const ancho = fuente.widthOfTextAtSize(limpio, tamano) + espacio * Math.max(0, limpio.length - 1);
  espaciado(pagina, texto, (ANCHO - ancho) / 2, y, fuente, tamano, tinta, espacio);
}

/** Líneas ya cortadas, centradas en el ancho. Devuelve dónde iría la siguiente. */
function centrarLineas(pagina: PDFPage, lineas: string[], y: number, fuente: PDFFont, tamano: number, tinta: RGB, x0 = MARGEN, ancho = ANCHO - 2 * MARGEN, interlinea = 1.2): number {
  for (const [i, linea] of lineas.entries()) {
    const w = fuente.widthOfTextAtSize(linea, tamano);
    pagina.drawText(linea, { x: x0 + (ancho - w) / 2, y: y - i * tamano * interlinea, size: tamano, font: fuente, color: tinta });
  }
  return y - lineas.length * tamano * interlinea;
}

/** El contorno de un rectángulo redondeado, para recortar una imagen. */
function trazoRedondeado(x: number, y: number, ancho: number, alto: number, radio: number) {
  const r = Math.min(radio, ancho / 2, alto / 2);
  const k = r * 0.5523;
  return [
    moveTo(x + r, y),
    lineTo(x + ancho - r, y),
    appendBezierCurve(x + ancho - r + k, y, x + ancho, y + r - k, x + ancho, y + r),
    lineTo(x + ancho, y + alto - r),
    appendBezierCurve(x + ancho, y + alto - r + k, x + ancho - r + k, y + alto, x + ancho - r, y + alto),
    lineTo(x + r, y + alto),
    appendBezierCurve(x + r - k, y + alto, x, y + alto - r + k, x, y + alto - r),
    lineTo(x, y + r),
    appendBezierCurve(x, y + r - k, x + r - k, y, x + r, y),
    closePath(),
  ];
}

/** La imagen del producto con esquinas redondeadas (o un recuadro redondeado con su inicial). */
function imagenRedondeada(pagina: PDFPage, l: Lienzo, imagen: PDFImage | undefined, nombre: string, x: number, y: number, lado: number, radio: number) {
  if (!imagen) {
    rectanguloRedondo(pagina, x, y, lado, lado, radio, l.paleta.fondo);
    const inicial = aTextoDelPdf(nombre.trim().charAt(0).toUpperCase()) || '·';
    const tamano = lado * 0.5;
    const ancho = l.fuentes.titulos.widthOfTextAtSize(inicial, tamano);
    pagina.drawText(inicial, { x: x + (lado - ancho) / 2, y: y + lado * 0.32, size: tamano, font: l.fuentes.titulos, color: l.paleta.primarioLegible });
    return;
  }
  pagina.pushOperators(pushGraphicsState(), ...trazoRedondeado(x, y, lado, lado, radio), clip(), endPath());
  pagina.drawImage(imagen, { x, y, width: lado, height: lado });
  pagina.pushOperators(popGraphicsState());
}

/** Una imagen cuadrada recortada en círculo; sin imagen, un círculo de color. */
function imagenEnCirculo(pagina: PDFPage, imagen: PDFImage | undefined, cx: number, cy: number, radio: number, relleno: RGB, opacidad = 1) {
  if (!imagen) {
    pagina.drawCircle({ x: cx, y: cy, size: radio, color: relleno, opacity: opacidad });
    return;
  }
  pagina.pushOperators(pushGraphicsState(), ...trazoDelSello(cx, cy, radio, false), clip(), endPath());
  pagina.drawImage(imagen, { x: cx - radio, y: cy - radio, width: 2 * radio, height: 2 * radio });
  pagina.pushOperators(popGraphicsState());
}

/** Cubre un rectángulo con una imagen cuadrada, recortando lo que sobra. */
function cubrir(pagina: PDFPage, imagen: PDFImage, x: number, y: number, ancho: number, alto: number) {
  const lado = Math.max(ancho, alto);
  pagina.pushOperators(pushGraphicsState(), rectangle(x, y, ancho, alto), clip(), endPath());
  pagina.drawImage(imagen, { x: x + (ancho - lado) / 2, y: y + (alto - lado) / 2, width: lado, height: lado });
  pagina.pushOperators(popGraphicsState());
}

/** Figuras para adornar: estrella de cinco puntas, rombo y flor. */
function estrella(pagina: PDFPage, cx: number, cy: number, radio: number, tinta: RGB, opacidad = 1) {
  const puntos = Array.from({ length: 10 }, (_, i) => {
    const angulo = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? radio : radio * 0.45;
    return `${(Math.cos(angulo) * r).toFixed(2)} ${(Math.sin(angulo) * r).toFixed(2)}`;
  });
  pagina.drawSvgPath(`M ${puntos.join(' L ')} Z`, { x: cx, y: cy, color: tinta, opacity: opacidad, borderWidth: 0 });
}

function rombo(pagina: PDFPage, cx: number, cy: number, radio: number, tinta: RGB) {
  pagina.drawSvgPath(`M 0 ${-radio} L ${radio * 0.7} 0 L 0 ${radio} L ${-radio * 0.7} 0 Z`, { x: cx, y: cy, color: tinta, borderWidth: 0 });
}

function flor(pagina: PDFPage, cx: number, cy: number, radio: number, petalos: RGB, centro: RGB) {
  for (let i = 0; i < 5; i += 1) {
    const angulo = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    pagina.drawCircle({ x: cx + Math.cos(angulo) * radio * 0.55, y: cy + Math.sin(angulo) * radio * 0.55, size: radio * 0.45, color: petalos });
  }
  pagina.drawCircle({ x: cx, y: cy, size: radio * 0.32, color: centro });
}

const cuentaDe = (catalogo: CatalogoExportable) => {
  const total = catalogo.secciones.reduce((n, s) => n + s.productos.length, 0);
  return `${total} ${total === 1 ? 'producto o servicio' : 'productos y servicios'}`;
};

// ---------------------------------------------------------------------------
// Portada

function dibujarPortada(doc: PDFDocument, l: Lienzo, fecha: string, portada: PDFImage[]) {
  const pagina = doc.addPage([ANCHO, ALTO]);
  const nueva = PORTADAS_NUEVAS[l.diseno.portada as keyof typeof PORTADAS_NUEVAS];
  if (nueva) {
    nueva(pagina, l, fecha, portada);
    return;
  }
  const { catalogo, fuentes, paleta } = l;
  const { nombre, frase, rubro } = catalogo.negocio;
  const total = catalogo.secciones.reduce((n, s) => n + s.productos.length, 0);
  const cuenta = `${total} ${total === 1 ? 'producto o servicio' : 'productos y servicios'}`;
  const anchoUtil = ANCHO - 2 * MARGEN;

  if (l.diseno.portada === 'editorial') {
    fondo(pagina, paleta.primario);
    espaciado(pagina, `Catálogo · ${fecha}`, MARGEN, ALTO - 64, fuentes.negrita, 10, paleta.sobrePrimario, 2.4);
    pagina.drawRectangle({ x: MARGEN, y: ALTO - 76, width: anchoUtil, height: 1, color: paleta.sobrePrimario, opacity: 0.5 });
    const tamano = tamanoQueEntra(nombre, fuentes.titulos, anchoUtil, 64, 30);
    let y = escribir(pagina, partirEnLineas(nombre, fuentes.titulos, tamano, anchoUtil).slice(0, 2), MARGEN, ALTO - 76 - tamano * 1.05, fuentes.titulos, tamano, paleta.sobrePrimario, 1.02);
    y = escribir(pagina, partirEnLineas(frase, fuentes.cursiva, 15, anchoUtil).slice(0, 2), MARGEN, y - 6, fuentes.cursiva, 15, paleta.sobrePrimario);
    const lado = Math.min(360, y - 150);
    const x = (ANCHO - lado) / 2;
    if (portada[0] && lado > 120) {
      pagina.drawRectangle({ x: x + 12, y: 128 - 12, width: lado, height: lado, color: paleta.acento });
      pagina.drawImage(portada[0], { x, y: 128, width: lado, height: lado });
    } else {
      sello(pagina, l, ANCHO / 2, 128 + Math.max(lado, 160) / 2, Math.min(110, Math.max(lado, 160) / 2));
    }
    sello(pagina, l, MARGEN + 26, 66, 26);
    espaciado(pagina, rubro, MARGEN + 66, 72, fuentes.negrita, 9, paleta.sobrePrimario, 1.8);
    pagina.drawText(aTextoDelPdf(cuenta), { x: MARGEN + 66, y: 56, size: 10, font: fuentes.normal, color: paleta.sobrePrimario });
    if (contacto(l)) pagina.drawText(contacto(l), { x: MARGEN + 66, y: 41, size: 10, font: fuentes.negrita, color: paleta.sobrePrimario });
    return;
  }

  if (l.diseno.portada === 'vitrina') {
    fondo(pagina, paleta.fondo);
    pagina.drawRectangle({ x: 0, y: ALTO - 230, width: ANCHO, height: 230, color: paleta.primario });
    espaciado(pagina, 'Catálogo', MARGEN, ALTO - 60, fuentes.negrita, 11, paleta.sobrePrimario, 2.4);
    const tamano = tamanoQueEntra(nombre, fuentes.titulos, anchoUtil, 50, 26);
    const y = escribir(pagina, partirEnLineas(nombre, fuentes.titulos, tamano, anchoUtil).slice(0, 2), MARGEN, ALTO - 70 - tamano, fuentes.titulos, tamano, paleta.sobrePrimario, 1.05);
    escribir(pagina, partirEnLineas(frase, fuentes.normal, 14, anchoUtil).slice(0, 2), MARGEN, y - 4, fuentes.normal, 14, paleta.sobrePrimario);
    const lado = (anchoUtil - 12) / 2;
    const arriba = ALTO - 230 - 24;
    for (let i = 0; i < 4; i += 1) {
      const x = MARGEN + (i % 2) * (lado + 12);
      const yCaja = arriba - (Math.floor(i / 2) + 1) * Math.min(lado, (arriba - 110) / 2) - Math.floor(i / 2) * 12;
      const altoCaja = Math.min(lado, (arriba - 110) / 2);
      if (portada[i]) {
        pagina.drawRectangle({ x, y: yCaja, width: lado, height: altoCaja, color: paleta.suave });
        pagina.drawImage(portada[i]!, { x: x + (lado - altoCaja) / 2, y: yCaja, width: altoCaja, height: altoCaja });
      } else {
        pagina.drawRectangle({ x, y: yCaja, width: lado, height: altoCaja, color: i % 3 === 0 ? paleta.suave : paleta.acento, opacity: 0.6 });
      }
    }
    pagina.drawRectangle({ x: 0, y: 0, width: ANCHO, height: 70, color: paleta.acento });
    const conContacto = Boolean(contacto(l));
    pagina.drawText(aTextoDelPdf(`${cuenta} · ${fecha}`), { x: MARGEN, y: conContacto ? 40 : 30, size: 13, font: fuentes.negrita, color: paleta.sobreAcento });
    if (conContacto) pagina.drawText(contacto(l), { x: MARGEN, y: 20, size: 11, font: fuentes.normal, color: paleta.sobreAcento });
    return;
  }

  if (l.diseno.portada === 'tecnico') {
    fondo(pagina, paleta.fondo);
    const barra = 120;
    pagina.drawRectangle({ x: 0, y: 0, width: barra, height: ALTO, color: paleta.primario });
    sello(pagina, l, barra / 2, ALTO - 90, 34, true);
    const xTexto = barra + 36;
    const ancho = ANCHO - xTexto - MARGEN;
    espaciado(pagina, 'Catálogo de productos y servicios', xTexto, ALTO - 80, fuentes.negrita, 9, paleta.primarioLegible, 2);
    const mayusculas = aTextoDelPdf(nombre).toUpperCase();
    const tamano = tamanoQueEntra(mayusculas, fuentes.titulos, ancho, 44, 22, 3);
    let y = escribir(pagina, partirEnLineas(mayusculas, fuentes.titulos, tamano, ancho).slice(0, 3), xTexto, ALTO - 96 - tamano, fuentes.titulos, tamano, paleta.texto, 1.05);
    pagina.drawRectangle({ x: xTexto, y: y - 4, width: 60, height: 4, color: paleta.acento });
    y = escribir(pagina, partirEnLineas(frase, fuentes.normal, 13, ancho).slice(0, 3), xTexto, y - 28, fuentes.normal, 13, paleta.texto);
    const filas: [string, string][] = [['Rubro', rubro], ['Ítems', String(total)], ['Edición', fecha], ['Marca', `versión ${catalogo.marca.version}`]];
    if (contacto(l, 2)) filas.push(['Contacto', contacto(l, 2)]);
    y -= 18;
    for (const [rotulo, valor] of filas) {
      pagina.drawLine({ start: { x: xTexto, y: y + 14 }, end: { x: ANCHO - MARGEN, y: y + 14 }, thickness: 0.6, color: paleta.texto, opacity: 0.3 });
      espaciado(pagina, rotulo, xTexto, y, fuentes.negrita, 8, paleta.primarioLegible, 1.4);
      pagina.drawText(aTextoDelPdf(valor), { x: xTexto + 90, y, size: 11, font: fuentes.normal, color: paleta.texto });
      y -= 24;
    }
    const lado = Math.min(ancho, y - 70);
    if (portada[0] && lado > 120) {
      pagina.drawImage(portada[0], { x: xTexto, y: y - lado, width: lado, height: lado });
      pagina.drawRectangle({ x: xTexto, y: y - lado, width: lado, height: lado, borderColor: paleta.primario, borderWidth: 2 });
    }
    return;
  }

  // Cercana: una tarjeta amable sobre el color secundario.
  fondo(pagina, paleta.suave);
  const margen = 40;
  rectanguloRedondo(pagina, margen, margen, ANCHO - 2 * margen, ALTO - 2 * margen, 28, paleta.fondo);
  sello(pagina, l, ANCHO / 2, ALTO - 120, 40);
  const anchoTarjeta = ANCHO - 2 * margen - 60;
  const tamano = tamanoQueEntra(nombre, fuentes.titulos, anchoTarjeta, 46, 24);
  let y = centrar(pagina, nombre, ALTO - 200, fuentes.titulos, tamano, paleta.primarioLegible, anchoTarjeta, margen + 30);
  y = centrar(pagina, frase, y - 8, fuentes.cursiva, 15, paleta.texto, anchoTarjeta, margen + 30);
  const lado = Math.min(330, y - 170);
  if (portada[0] && lado > 120) {
    pagina.drawImage(portada[0], { x: (ANCHO - lado) / 2, y: y - 24 - lado, width: lado, height: lado });
  }
  const pastilla = aTextoDelPdf(`${cuenta} · ${fecha}`);
  const anchoPastilla = fuentes.negrita.widthOfTextAtSize(pastilla, 12) + 36;
  rectanguloRedondo(pagina, (ANCHO - anchoPastilla) / 2, 86, anchoPastilla, 30, 15, paleta.primario);
  pagina.drawText(pastilla, { x: (ANCHO - anchoPastilla) / 2 + 18, y: 96, size: 12, font: fuentes.negrita, color: paleta.sobrePrimario });
  if (contacto(l)) centrar(pagina, contacto(l), 64, fuentes.normal, 11, paleta.texto, anchoTarjeta, margen + 30);
}

// Las portadas de los diseños nuevos (FIA-9). Son composiciones propias que
// toman de la marca los colores, la letra, el logo y las fotos.

/** Letras grandes: el nombre enorme sobre el color de la marca, con la foto de fondo apenas visible. */
function portadaLetras(pagina: PDFPage, l: Lienzo, fecha: string, portada: PDFImage[]) {
  const { catalogo, fuentes, paleta } = l;
  const { nombre, frase, rubro } = catalogo.negocio;
  const tinta = paleta.sobrePrimario;
  const anchoUtil = ANCHO - 2 * MARGEN;
  fondo(pagina, paleta.primario);
  if (portada[0]) {
    cubrir(pagina, portada[0], 0, 0, ANCHO, ALTO);
    pagina.drawRectangle({ x: 0, y: 0, width: ANCHO, height: ALTO, color: paleta.primario, opacity: 0.84 });
  }
  espaciado(pagina, `Catálogo · ${fecha}`, MARGEN, ALTO - 70, fuentes.negrita, 10, tinta, 2.4);
  const mayusculas = aTextoDelPdf(nombre).toUpperCase();
  const tamano = tamanoQueEntra(mayusculas, fuentes.titulos, anchoUtil, 104, 34, 3);
  const lineas = partirEnLineas(mayusculas, fuentes.titulos, tamano, anchoUtil).slice(0, 3);
  const primera = ALTO / 2 + ((lineas.length - 1) * tamano * 0.95) / 2 + 40;
  const siguiente = escribir(pagina, lineas, MARGEN, primera, fuentes.titulos, tamano, tinta, 0.95);
  const regla = siguiente + tamano * 0.95 - 24;
  pagina.drawRectangle({ x: MARGEN, y: regla, width: 80, height: 5, color: paleta.acento });
  escribir(pagina, partirEnLineas(frase, fuentes.normal, 15, anchoUtil * 0.85).slice(0, 3), MARGEN, regla - 28, fuentes.normal, 15, tinta);
  pagina.drawLine({ start: { x: MARGEN, y: 112 }, end: { x: ANCHO - MARGEN, y: 112 }, thickness: 0.8, color: tinta, opacity: 0.5 });
  sello(pagina, l, MARGEN + 26, 68, 26);
  espaciado(pagina, rubro, MARGEN + 66, 80, fuentes.negrita, 9, tinta, 1.8);
  pagina.drawText(aTextoDelPdf(cuentaDe(catalogo)), { x: MARGEN + 66, y: 63, size: 11, font: fuentes.normal, color: tinta });
  if (contacto(l)) pagina.drawText(contacto(l), { x: MARGEN + 66, y: 47, size: 10, font: fuentes.negrita, color: tinta });
}

/** Ordenada: el nombre arriba a la izquierda y una foto que ocupa la mitad de abajo. */
function portadaCorporativa(pagina: PDFPage, l: Lienzo, fecha: string, portada: PDFImage[]) {
  const { catalogo, fuentes, paleta } = l;
  const { nombre, frase, rubro } = catalogo.negocio;
  const anchoUtil = ANCHO - 2 * MARGEN;
  const corte = ALTO * 0.45;
  fondo(pagina, paleta.fondo);
  if (portada[0]) {
    cubrir(pagina, portada[0], 0, 0, ANCHO, corte);
  } else {
    pagina.drawRectangle({ x: 0, y: 0, width: ANCHO, height: corte, color: paleta.primario });
    sello(pagina, l, ANCHO / 2, corte / 2 + 30, 80);
  }
  pagina.drawRectangle({ x: 0, y: 0, width: ANCHO, height: 70, color: paleta.primario, opacity: 0.94 });
  const conContacto = Boolean(contacto(l));
  pagina.drawText(aTextoDelPdf(`${cuentaDe(catalogo)} · ${fecha}`), { x: MARGEN, y: conContacto ? 40 : 30, size: 12, font: fuentes.negrita, color: paleta.sobrePrimario });
  if (conContacto) pagina.drawText(contacto(l), { x: MARGEN, y: 22, size: 10, font: fuentes.normal, color: paleta.sobrePrimario });
  // Arriba: el sello, el rubro y tres cuadros de color de la marca.
  sello(pagina, l, MARGEN + 22, ALTO - 70, 22, true);
  espaciado(pagina, rubro, MARGEN + 56, ALTO - 74, fuentes.negrita, 9, paleta.primarioLegible, 1.8);
  [paleta.primario, paleta.acento, paleta.suave].forEach((tinta, i) => {
    pagina.drawRectangle({ x: ANCHO - MARGEN - 18 - i * 24, y: ALTO - 80, width: 18, height: 18, color: tinta });
  });
  espaciado(pagina, 'Catálogo de productos', MARGEN, ALTO - 170, fuentes.negrita, 10, paleta.primarioLegible, 2.2);
  const tamano = tamanoQueEntra(nombre, fuentes.titulos, anchoUtil, 60, 28, 3);
  let y = escribir(pagina, partirEnLineas(nombre, fuentes.titulos, tamano, anchoUtil).slice(0, 3), MARGEN, ALTO - 184 - tamano, fuentes.titulos, tamano, paleta.texto, 1.02);
  pagina.drawRectangle({ x: MARGEN, y: y + tamano * 0.5, width: 60, height: 5, color: paleta.acento });
  y = escribir(pagina, partirEnLineas(frase, fuentes.normal, 14, anchoUtil * 0.8).slice(0, 3), MARGEN, y - 6, fuentes.normal, 14, paleta.texto);
}

/** Entre líneas: el nombre centrado entre dos filetes, con las fotos en círculos alrededor. */
function portadaEntreLineas(pagina: PDFPage, l: Lienzo, fecha: string, portada: PDFImage[]) {
  const { catalogo, fuentes, paleta } = l;
  const { nombre, frase } = catalogo.negocio;
  fondo(pagina, paleta.fondo);
  const circulos: [number, number, number][] = [[120, ALTO - 130, 92], [ANCHO - 110, ALTO - 175, 80], [112, 190, 84], [ANCHO - 124, 160, 96]];
  circulos.forEach(([cx, cy, r], i) => imagenEnCirculo(pagina, portada[i], cx, cy, r, i % 2 === 0 ? paleta.suave : paleta.acento, portada[i] ? 1 : 0.55));
  const ancho = 300;
  const x0 = (ANCHO - ancho) / 2;
  const tamano = tamanoQueEntra(nombre, fuentes.titulos, ancho, 46, 22, 3);
  const lineas = partirEnLineas(nombre, fuentes.titulos, tamano, ancho).slice(0, 3);
  const frases = partirEnLineas(frase, fuentes.cursiva, 13, ancho).slice(0, 3);
  const alto = 40 + lineas.length * tamano * 1.15 + 24 + frases.length * 16;
  let y = ALTO / 2 + alto / 2 + 10;
  pagina.drawLine({ start: { x: x0, y }, end: { x: x0 + ancho, y }, thickness: 1, color: paleta.texto, opacity: 0.7 });
  espaciadoCentrado(pagina, `Catálogo · ${fecha}`, y - 22, fuentes.negrita, 9, paleta.primarioLegible, 2.4);
  y = centrarLineas(pagina, lineas, y - 40 - tamano * 0.8, fuentes.titulos, tamano, paleta.texto, x0, ancho, 1.15);
  const filete = y + tamano * 1.15 - 18;
  pagina.drawLine({ start: { x: x0, y: filete }, end: { x: x0 + ancho, y: filete }, thickness: 1, color: paleta.texto, opacity: 0.7 });
  centrarLineas(pagina, frases, filete - 22, fuentes.cursiva, 13, paleta.texto, x0, ancho, 1.25);
  sello(pagina, l, ANCHO / 2, 116, 22);
  if (contacto(l)) centrarLineas(pagina, [contacto(l)], 70, fuentes.normal, 10, paleta.texto, x0 - 20, ancho + 40);
}

/** Etiqueta alegre: un rótulo redondeado sobre el color suave, con estrellas y flores dibujadas. */
function portadaEtiqueta(pagina: PDFPage, l: Lienzo, fecha: string, portada: PDFImage[]) {
  const { catalogo, fuentes, paleta } = l;
  const { nombre, frase } = catalogo.negocio;
  fondo(pagina, paleta.suave);
  const estrellas: [number, number, number][] = [[72, ALTO - 78, 15], [ANCHO - 96, ALTO - 128, 19], [86, 268, 13], [ANCHO - 66, 318, 16], [ANCHO - 150, ALTO - 300, 9], [58, ALTO - 420, 11], [ANCHO / 2 - 150, 205, 8]];
  estrellas.forEach(([x, y, r], i) => estrella(pagina, x, y, r, i % 2 === 0 ? paleta.acento : paleta.primario));
  const flores: [number, number, number][] = [[ANCHO - 70, ALTO - 58, 17], [66, 150, 19], [ANCHO - 118, 116, 14], [40, ALTO - 250, 12]];
  flores.forEach(([x, y, r], i) => flor(pagina, x, y, r, i % 2 === 0 ? paleta.primario : paleta.fondo, paleta.acento));
  for (const [x, y] of [[150, ALTO - 60], [ANCHO - 190, ALTO - 70], [40, 330], [ANCHO - 40, 210], [150, 130]] as const) {
    pagina.drawCircle({ x, y, size: 4, color: paleta.primario, opacity: 0.6 });
  }
  const x0 = 80;
  const ancho = ANCHO - 2 * x0;
  const tamano = tamanoQueEntra(nombre, fuentes.titulos, ancho - 40, 44, 22, 3);
  const lineas = partirEnLineas(nombre, fuentes.titulos, tamano, ancho - 40).slice(0, 3);
  const frases = partirEnLineas(frase, fuentes.cursiva, 13, ancho - 40).slice(0, 2);
  const arriba = ALTO - 150;
  const alto = 64 + lineas.length * tamano * 1.15 + frases.length * 17 + 18;
  rectanguloRedondo(pagina, x0, arriba - alto, ancho, alto, 40, paleta.fondo);
  sello(pagina, l, ANCHO / 2, arriba, 30);
  espaciadoCentrado(pagina, 'Catálogo', arriba - 46, fuentes.negrita, 9, paleta.primarioLegible, 2.4);
  const y = centrarLineas(pagina, lineas, arriba - 54 - tamano * 0.85, fuentes.titulos, tamano, paleta.primarioLegible, x0 + 20, ancho - 40, 1.15);
  centrarLineas(pagina, frases, y + tamano * 1.15 - tamano * 0.3 - 14, fuentes.cursiva, 13, paleta.texto, x0 + 20, ancho - 40, 1.3);
  const lado = Math.min(280, arriba - alto - 150);
  if (lado > 100) imagenRedondeada(pagina, l, portada[0], nombre, (ANCHO - lado) / 2, arriba - alto - 24 - lado, lado, 28);
  const pastilla = aTextoDelPdf(`${cuentaDe(catalogo)} · ${fecha}`);
  const anchoPastilla = fuentes.negrita.widthOfTextAtSize(pastilla, 12) + 36;
  rectanguloRedondo(pagina, (ANCHO - anchoPastilla) / 2, 82, anchoPastilla, 30, 15, paleta.primario);
  pagina.drawText(pastilla, { x: (ANCHO - anchoPastilla) / 2 + 18, y: 92, size: 12, font: fuentes.negrita, color: paleta.sobrePrimario });
  if (contacto(l)) centrarLineas(pagina, [contacto(l)], 58, fuentes.normal, 10, paleta.sobreSuave);
}

/** De temporada: un borde de figuras alrededor de la página, como una guirnalda. */
function portadaFestiva(pagina: PDFPage, l: Lienzo, fecha: string, portada: PDFImage[]) {
  const { catalogo, fuentes, paleta } = l;
  const { nombre, frase } = catalogo.negocio;
  fondo(pagina, paleta.fondo);
  const borde = 30;
  const paso = 34;
  const posiciones: [number, number][] = [];
  for (let x = borde; x <= ANCHO - borde + 1; x += (ANCHO - 2 * borde) / Math.round((ANCHO - 2 * borde) / paso)) {
    posiciones.push([x, ALTO - borde], [x, borde]);
  }
  const vertical = (ALTO - 2 * borde) / Math.round((ALTO - 2 * borde) / paso);
  for (let y = borde + vertical; y < ALTO - borde - 1; y += vertical) posiciones.push([borde, y], [ANCHO - borde, y]);
  posiciones.forEach(([x, y], i) => {
    const forma = i % 3;
    const tinta = Math.floor(i / 2) % 2 === 0 ? paleta.primario : paleta.acento;
    if (forma === 0) estrella(pagina, x, y, 11, tinta);
    else if (forma === 1) pagina.drawCircle({ x, y, size: 7, color: tinta });
    else rombo(pagina, x, y, 10, tinta);
  });
  pagina.drawRectangle({ x: 56, y: 56, width: ANCHO - 112, height: ALTO - 112, borderColor: paleta.primario, borderWidth: 1, borderOpacity: 0.6 });
  const ancho = ANCHO - 170;
  const x0 = (ANCHO - ancho) / 2;
  espaciadoCentrado(pagina, `Catálogo · ${fecha}`, ALTO - 130, fuentes.negrita, 10, paleta.primarioLegible, 2.4);
  const tamano = tamanoQueEntra(nombre, fuentes.titulos, ancho, 52, 24, 3);
  let y = centrarLineas(pagina, partirEnLineas(nombre, fuentes.titulos, tamano, ancho).slice(0, 3), ALTO - 150 - tamano, fuentes.titulos, tamano, paleta.texto, x0, ancho, 1.1);
  y = centrarLineas(pagina, partirEnLineas(frase, fuentes.cursiva, 14, ancho).slice(0, 2), y + tamano * 1.1 - 32, fuentes.cursiva, 14, paleta.texto, x0, ancho, 1.3);
  const radio = Math.min(150, (y - 210) / 2);
  if (radio > 50) {
    pagina.drawCircle({ x: ANCHO / 2, y: y - 24 - radio, size: radio + 8, color: paleta.acento });
    if (portada[0]) imagenEnCirculo(pagina, portada[0], ANCHO / 2, y - 24 - radio, radio, paleta.suave);
    else sello(pagina, l, ANCHO / 2, y - 24 - radio, radio);
  }
  const pastilla = aTextoDelPdf(cuentaDe(catalogo));
  const anchoPastilla = fuentes.negrita.widthOfTextAtSize(pastilla, 12) + 36;
  rectanguloRedondo(pagina, (ANCHO - anchoPastilla) / 2, 118, anchoPastilla, 30, 15, paleta.primario);
  pagina.drawText(pastilla, { x: (ANCHO - anchoPastilla) / 2 + 18, y: 128, size: 12, font: fuentes.negrita, color: paleta.sobrePrimario });
  if (contacto(l)) centrarLineas(pagina, [contacto(l)], 90, fuentes.normal, 10, paleta.texto, x0, ancho);
}

const PORTADAS_NUEVAS = {
  letras: portadaLetras,
  corporativa: portadaCorporativa,
  entrelineas: portadaEntreLineas,
  etiqueta: portadaEtiqueta,
  festiva: portadaFestiva,
} satisfies Record<string, (pagina: PDFPage, l: Lienzo, fecha: string, portada: PDFImage[]) => void>;

// ---------------------------------------------------------------------------
// Índice

function dibujarIndice(pagina: PDFPage, l: Lienzo, paginasDeSeccion: number[]) {
  const { catalogo, fuentes, paleta } = l;
  fondo(pagina, paleta.fondo);
  const titulo = l.estilo === 'editorial' ? 'Contenido' : 'Índice';
  pagina.drawText(titulo, { x: MARGEN, y: ALTO - MARGEN - 34, size: 34, font: fuentes.titulos, color: paleta.primarioLegible });
  pagina.drawRectangle({ x: MARGEN, y: ALTO - MARGEN - 48, width: 50, height: 3, color: paleta.acento });
  let y = ALTO - MARGEN - 100;
  catalogo.secciones.forEach((seccion, i) => {
    const numero = numeroDeRevista(i + 1);
    pagina.drawText(numero, { x: MARGEN, y, size: 20, font: fuentes.titulos, color: paleta.primarioLegible });
    const nombre = aTextoDelPdf(seccion.nombre);
    const xNombre = MARGEN + 44;
    const pag = String(paginasDeSeccion[i]);
    const anchoPag = fuentes.normal.widthOfTextAtSize(pag, 13);
    pagina.drawText(nombre, { x: xNombre, y, size: 14, font: fuentes.negrita, color: paleta.texto });
    const finNombre = xNombre + fuentes.negrita.widthOfTextAtSize(nombre, 14) + 6;
    pagina.drawLine({
      start: { x: finNombre, y: y + 3 }, end: { x: ANCHO - MARGEN - anchoPag - 6, y: y + 3 },
      thickness: 0.6, color: paleta.texto, opacity: 0.35, dashArray: [1, 3],
    });
    pagina.drawText(pag, { x: ANCHO - MARGEN - anchoPag, y, size: 13, font: fuentes.normal, color: paleta.texto });
    y -= 34;
  });
}

// ---------------------------------------------------------------------------
// Apertura de sección (devuelve dónde empiezan las fichas)

function aperturaDeSeccion(pagina: PDFPage, l: Lienzo, nombre: string, indice: number): number {
  const { fuentes, paleta } = l;
  const numero = numeroDeRevista(indice + 1);
  const texto = aTextoDelPdf(nombre);
  switch (l.diseno.apertura) {
    case 'centrada': {
      const lineaArriba = ALTO - MARGEN - 20;
      pagina.drawLine({ start: { x: MARGEN, y: lineaArriba }, end: { x: ANCHO - MARGEN, y: lineaArriba }, thickness: 0.8, color: paleta.texto, opacity: 0.4 });
      espaciadoCentrado(pagina, `Sección ${numero}`, lineaArriba - 22, fuentes.negrita, 9, paleta.primarioLegible, 2.2);
      const tamano = tamanoQueEntra(texto, fuentes.titulos, ANCHO - 2 * MARGEN, 30, 18, 1);
      centrarLineas(pagina, partirEnLineas(texto, fuentes.titulos, tamano, ANCHO - 2 * MARGEN).slice(0, 1), lineaArriba - 30 - tamano, fuentes.titulos, tamano, paleta.texto);
      const lineaAbajo = lineaArriba - 50 - tamano;
      pagina.drawLine({ start: { x: MARGEN, y: lineaAbajo }, end: { x: ANCHO - MARGEN, y: lineaAbajo }, thickness: 0.8, color: paleta.texto, opacity: 0.4 });
      return lineaAbajo - 18;
    }
    case 'banda': {
      pagina.drawText(numero, { x: MARGEN, y: ALTO - MARGEN - 40, size: 40, font: fuentes.titulos, color: paleta.acento });
      const x = MARGEN + fuentes.titulos.widthOfTextAtSize(numero, 40) + 14;
      const tamano = tamanoQueEntra(texto, fuentes.titulos, ANCHO - MARGEN - x, 28, 16, 1);
      pagina.drawText(partirEnLineas(texto, fuentes.titulos, tamano, ANCHO - MARGEN - x)[0] ?? '', { x, y: ALTO - MARGEN - 34, size: tamano, font: fuentes.titulos, color: paleta.primarioLegible });
      pagina.drawRectangle({ x: MARGEN, y: ALTO - MARGEN - 58, width: ANCHO - 2 * MARGEN, height: 2, color: paleta.primario });
      return ALTO - MARGEN - 76;
    }
    case 'editorial': {
      pagina.drawRectangle({ x: 0, y: ALTO - 150, width: ANCHO, height: 150, color: paleta.primario });
      pagina.drawText(numero, { x: MARGEN, y: ALTO - 118, size: 72, font: fuentes.titulos, color: paleta.acento });
      const x = MARGEN + fuentes.titulos.widthOfTextAtSize(numero, 72) + 18;
      const tamano = tamanoQueEntra(texto, fuentes.titulos, ANCHO - MARGEN - x, 32, 18, 1);
      pagina.drawText(partirEnLineas(texto, fuentes.titulos, tamano, ANCHO - MARGEN - x)[0] ?? '', { x, y: ALTO - 104, size: tamano, font: fuentes.titulos, color: paleta.sobrePrimario });
      return ALTO - 180;
    }
    case 'tecnico': {
      pagina.drawRectangle({ x: 0, y: ALTO - 70, width: ANCHO, height: 70, color: paleta.primario });
      espaciado(pagina, `${numero} · ${nombre}`, MARGEN, ALTO - 44, fuentes.titulos, 16, paleta.sobrePrimario, 1.8);
      pagina.drawRectangle({ x: 0, y: ALTO - 74, width: ANCHO, height: 4, color: paleta.acento });
      return ALTO - 100;
    }
    case 'cercano': {
      rectanguloRedondo(pagina, MARGEN, ALTO - 110, ANCHO - 2 * MARGEN, 66, 33, paleta.suave);
      pagina.drawText(texto, { x: MARGEN + 30, y: ALTO - 86, size: 24, font: fuentes.titulos, color: paleta.sobreSuave });
      return ALTO - 136;
    }
    default: {
      pagina.drawRectangle({ x: 0, y: ALTO - 96, width: ANCHO, height: 96, color: paleta.primario });
      pagina.drawText(texto, { x: MARGEN, y: ALTO - 62, size: 28, font: fuentes.titulos, color: paleta.sobrePrimario });
      return ALTO - 120;
    }
  }
}

// ---------------------------------------------------------------------------
// Fichas

/** Recorta las líneas a las que entran, con puntos suspensivos en la última. */
function recortar(lineas: string[], caben: number): string[] {
  if (caben <= 0) return [];
  if (lineas.length <= caben) return lineas;
  return [...lineas.slice(0, caben - 1), `${lineas[caben - 1] ?? ''}…`];
}

function cuerpoDeFicha(producto: ProductoExportable, fuentes: Fuentes, tamano: number, ancho: number, marcador: (i: number) => string): string[] {
  const descripcion = partirEnLineas(producto.descripcion, fuentes.normal, tamano, ancho);
  const caracteristicas = producto.caracteristicas.flatMap((c, i) => partirEnLineas(`${marcador(i)}${c}`, fuentes.normal, tamano, ancho));
  return [...descripcion, ...(caracteristicas.length ? [''] : []), ...caracteristicas];
}

interface Caja { x: number; y: number; ancho: number; alto: number }

/** Editorial: imagen grande a un lado, el texto del otro, como una página de revista. */
function fichaEditorial(pagina: PDFPage, l: Lienzo, producto: ProductoExportable, caja: Caja, imagen: PDFImage | undefined, invertida: boolean, numero: number) {
  const { fuentes, paleta } = l;
  const lado = Math.min(caja.alto - 10, 250);
  const xImagen = invertida ? caja.x + caja.ancho - lado : caja.x;
  const arriba = caja.y + caja.alto;
  imagenEnCaja(pagina, l, imagen, producto.nombre, xImagen, arriba - lado, lado);
  pagina.drawText(numeroDeRevista(numero), { x: xImagen + 10, y: arriba - 40, size: 30, font: fuentes.titulos, color: rgb(1, 1, 1), opacity: 0.92 });
  const xTexto = invertida ? caja.x : caja.x + lado + 22;
  const ancho = caja.ancho - lado - 22;
  let y = arriba - 12;
  espaciado(pagina, `${producto.seccion}${producto.tipo === 'servicio' ? ' · servicio' : ''}`, xTexto, y, fuentes.negrita, 7.5, paleta.primarioLegible, 1.6);
  y = escribir(pagina, partirEnLineas(producto.nombre, fuentes.titulos, 22, ancho).slice(0, 3), xTexto, y - 26, fuentes.titulos, 22, paleta.texto, 1.08);
  pagina.drawRectangle({ x: xTexto, y: y + 6, width: 40, height: 3, color: paleta.acento });
  const precio = aTextoDelPdf(producto.precio_texto);
  const anchoPrecio = fuentes.titulos.widthOfTextAtSize(precio, 14) + 16;
  pagina.drawRectangle({ x: xTexto, y: y - 22, width: anchoPrecio, height: 22, color: paleta.acento });
  pagina.drawText(precio, { x: xTexto + 8, y: y - 16, size: 14, font: fuentes.titulos, color: paleta.sobreAcento });
  y -= 42;
  const lineas = cuerpoDeFicha(producto, fuentes, 10, ancho, (i) => `${numeroDeRevista(i + 1)}  `);
  escribir(pagina, recortar(lineas, Math.floor((y - caja.y) / 13)), xTexto, y, fuentes.normal, 10, paleta.texto);
}

/** Ficha técnica: un recuadro con referencia, datos en filas y el precio al pie. */
function fichaTecnica(pagina: PDFPage, l: Lienzo, producto: ProductoExportable, caja: Caja, imagen: PDFImage | undefined, numero: number) {
  const { fuentes, paleta } = l;
  const arriba = caja.y + caja.alto;
  pagina.drawRectangle({ x: caja.x, y: caja.y, width: caja.ancho, height: caja.alto, borderColor: paleta.primario, borderWidth: 1.2 });
  pagina.drawRectangle({ x: caja.x, y: arriba - 18, width: caja.ancho, height: 18, color: paleta.primario });
  espaciado(pagina, `Ref. ${numeroDeRevista(numero)} · ${producto.seccion}${producto.tipo === 'servicio' ? ' · servicio' : ''}`, caja.x + 8, arriba - 12.5, fuentes.negrita, 7.5, paleta.sobrePrimario, 1.4);
  const lado = Math.min(caja.alto - 30, 160);
  imagenEnCaja(pagina, l, imagen, producto.nombre, caja.x + 8, arriba - 26 - lado, lado);
  const xTexto = caja.x + lado + 22;
  const ancho = caja.x + caja.ancho - 10 - xTexto;
  let y = escribir(pagina, partirEnLineas(aTextoDelPdf(producto.nombre).toUpperCase(), fuentes.titulos, 14, ancho).slice(0, 2), xTexto, arriba - 38, fuentes.titulos, 14, paleta.texto, 1.1);
  y = escribir(pagina, recortar(partirEnLineas(producto.descripcion, fuentes.normal, 9, ancho), 3), xTexto, y - 2, fuentes.normal, 9, paleta.texto);
  y -= 4;
  const limite = caja.y + 34;
  for (const [i, c] of producto.caracteristicas.entries()) {
    if (y - 12 < limite) break;
    pagina.drawLine({ start: { x: xTexto, y: y + 9 }, end: { x: xTexto + ancho, y: y + 9 }, thickness: 0.5, color: paleta.texto, opacity: 0.25 });
    pagina.drawText(numeroDeRevista(i + 1), { x: xTexto, y, size: 8, font: fuentes.negrita, color: paleta.primarioLegible });
    pagina.drawText(recortar(partirEnLineas(c, fuentes.normal, 9, ancho - 22), 1)[0] ?? '', { x: xTexto + 22, y, size: 9, font: fuentes.normal, color: paleta.texto });
    y -= 13;
  }
  pagina.drawRectangle({ x: xTexto, y: caja.y + 24, width: ancho, height: 2, color: paleta.acento });
  espaciado(pagina, producto.tipo === 'servicio' ? 'Tarifa' : 'Precio', xTexto, caja.y + 10, fuentes.negrita, 7.5, paleta.texto, 1.4);
  const precio = aTextoDelPdf(producto.precio_texto);
  pagina.drawText(precio, { x: xTexto + ancho - fuentes.titulos.widthOfTextAtSize(precio, 13), y: caja.y + 9, size: 13, font: fuentes.titulos, color: paleta.texto });
}

/** Cercana: tarjeta redondeada, beneficios con punto de color y precio en pastilla. */
function fichaCercana(pagina: PDFPage, l: Lienzo, producto: ProductoExportable, caja: Caja, imagen: PDFImage | undefined) {
  const { fuentes, paleta } = l;
  rectanguloRedondo(pagina, caja.x, caja.y, caja.ancho, caja.alto, 18, paleta.suave);
  const lado = Math.min(caja.alto - 24, 190);
  const arriba = caja.y + caja.alto;
  imagenEnCaja(pagina, l, imagen, producto.nombre, caja.x + 12, arriba - 12 - lado, lado);
  const xTexto = caja.x + lado + 30;
  const ancho = caja.x + caja.ancho - 16 - xTexto;
  let y = escribir(pagina, partirEnLineas(producto.nombre, fuentes.titulos, 17, ancho).slice(0, 2), xTexto, arriba - 32, fuentes.titulos, 17, paleta.sobreSuave, 1.1);
  y = escribir(pagina, recortar(partirEnLineas(producto.descripcion, fuentes.normal, 9.5, ancho), 4), xTexto, y - 2, fuentes.normal, 9.5, paleta.sobreSuave);
  y -= 4;
  for (const c of producto.caracteristicas) {
    if (y < caja.y + 46) break;
    pagina.drawCircle({ x: xTexto + 3, y: y + 3, size: 3, color: paleta.acento });
    pagina.drawText(recortar(partirEnLineas(c, fuentes.normal, 9.5, ancho - 12), 1)[0] ?? '', { x: xTexto + 12, y, size: 9.5, font: fuentes.normal, color: paleta.sobreSuave });
    y -= 13;
  }
  const precio = aTextoDelPdf(producto.precio_texto);
  const anchoPrecio = fuentes.negrita.widthOfTextAtSize(precio, 12) + 24;
  rectanguloRedondo(pagina, xTexto, caja.y + 14, anchoPrecio, 22, 11, paleta.primario);
  pagina.drawText(precio, { x: xTexto + 12, y: caja.y + 21, size: 12, font: fuentes.negrita, color: paleta.sobrePrimario });
}

/** Vitrina: tarjeta con la imagen arriba, el nombre y una banda con el precio. */
function fichaVitrina(pagina: PDFPage, l: Lienzo, producto: ProductoExportable, caja: Caja, imagen: PDFImage | undefined) {
  const { fuentes, paleta } = l;
  const arriba = caja.y + caja.alto;
  const banda = 26;
  const alto = Math.min(caja.ancho, caja.alto - 96);
  pagina.drawRectangle({ x: caja.x, y: caja.y, width: caja.ancho, height: caja.alto, borderColor: paleta.texto, borderWidth: 0.4, borderOpacity: 0.25 });
  pagina.drawRectangle({ x: caja.x, y: arriba - alto, width: caja.ancho, height: alto, color: paleta.suave });
  imagenEnCaja(pagina, l, imagen, producto.nombre, caja.x + (caja.ancho - alto) / 2, arriba - alto, alto);
  if (producto.tipo === 'servicio') {
    pagina.drawRectangle({ x: caja.x + 8, y: arriba - 24, width: 58, height: 16, color: paleta.primario });
    espaciado(pagina, 'Servicio', caja.x + 13, arriba - 19, fuentes.negrita, 7, paleta.sobrePrimario, 1);
  }
  const ancho = caja.ancho - 20;
  let y = escribir(pagina, partirEnLineas(producto.nombre, fuentes.titulos, 13, ancho).slice(0, 2), caja.x + 10, arriba - alto - 18, fuentes.titulos, 13, paleta.texto, 1.1);
  const caben = Math.floor((y - (caja.y + banda + 6)) / 11);
  escribir(pagina, recortar(partirEnLineas(producto.descripcion, fuentes.normal, 8.5, ancho), caben), caja.x + 10, y, fuentes.normal, 8.5, paleta.texto);
  pagina.drawRectangle({ x: caja.x, y: caja.y, width: caja.ancho, height: banda, color: paleta.acento });
  const precio = aTextoDelPdf(producto.precio_texto);
  pagina.drawText(precio, { x: caja.x + caja.ancho - 10 - fuentes.titulos.widthOfTextAtSize(precio, 14), y: caja.y + 8, size: 14, font: fuentes.titulos, color: paleta.sobreAcento });
  espaciado(pagina, producto.tipo === 'servicio' ? 'Desde' : 'Precio', caja.x + 10, caja.y + 9, fuentes.negrita, 7, paleta.sobreAcento, 1.2);
}

/** Carta: foto pequeña, nombre y descripción corta, y el precio a la derecha. */
function fichaLista(pagina: PDFPage, l: Lienzo, producto: ProductoExportable, caja: Caja, imagen: PDFImage | undefined) {
  const { fuentes, paleta } = l;
  const arriba = caja.y + caja.alto;
  const lado = Math.min(caja.alto - 14, 70);
  imagenRedondeada(pagina, l, imagen, producto.nombre, caja.x, arriba - lado, lado, 6);
  const xTexto = caja.x + lado + 10;
  const ancho = caja.x + caja.ancho - xTexto;
  const precio = aTextoDelPdf(producto.precio_texto);
  const anchoPrecio = fuentes.titulos.widthOfTextAtSize(precio, 12);
  pagina.drawText(precio, { x: caja.x + caja.ancho - anchoPrecio, y: arriba - 12, size: 12, font: fuentes.titulos, color: paleta.primarioLegible });
  let y = escribir(pagina, partirEnLineas(producto.nombre, fuentes.negrita, 11, ancho - anchoPrecio - 8).slice(0, 2), xTexto, arriba - 12, fuentes.negrita, 11, paleta.texto, 1.15);
  if (producto.tipo === 'servicio') {
    espaciado(pagina, 'Servicio', xTexto, y + 2, fuentes.negrita, 6.5, paleta.primarioLegible, 1);
    y -= 9;
  }
  const caben = Math.min(3, Math.floor((y - caja.y - 8) / 10.5) + 1);
  escribir(pagina, recortar(partirEnLineas(producto.descripcion, fuentes.normal, 8.5, ancho), caben), xTexto, y, fuentes.normal, 8.5, paleta.texto, 1.25);
  pagina.drawLine({ start: { x: caja.x, y: caja.y + 2 }, end: { x: caja.x + caja.ancho, y: caja.y + 2 }, thickness: 0.6, color: paleta.texto, opacity: 0.3, dashArray: [1, 3] });
}

/** Mosaico: tarjeta con el nombre arriba, la foto, unas líneas y el precio en pastilla. */
function fichaTarjeta(pagina: PDFPage, l: Lienzo, producto: ProductoExportable, caja: Caja, imagen: PDFImage | undefined) {
  const { fuentes, paleta } = l;
  const arriba = caja.y + caja.alto;
  pagina.drawRectangle({ x: caja.x, y: caja.y, width: caja.ancho, height: caja.alto, color: paleta.fondo, borderColor: paleta.texto, borderWidth: 0.5, borderOpacity: 0.25 });
  const ancho = caja.ancho - 16;
  let y = escribir(pagina, partirEnLineas(producto.nombre, fuentes.titulos, 11.5, ancho).slice(0, 2), caja.x + 8, arriba - 18, fuentes.titulos, 11.5, paleta.texto, 1.1);
  const lado = Math.max(40, Math.min(ancho, y - caja.y - 66));
  imagenEnCaja(pagina, l, imagen, producto.nombre, caja.x + (caja.ancho - lado) / 2, y - lado + 4, lado);
  y = y - lado - 8;
  const caben = Math.floor((y - (caja.y + 34)) / 10) + 1;
  escribir(pagina, recortar(partirEnLineas(producto.descripcion, fuentes.normal, 8, ancho), caben), caja.x + 8, y, fuentes.normal, 8, paleta.texto, 1.2);
  const precio = aTextoDelPdf(producto.precio_texto);
  const anchoPrecio = fuentes.negrita.widthOfTextAtSize(precio, 10.5) + 20;
  rectanguloRedondo(pagina, caja.x + 8, caja.y + 8, Math.min(anchoPrecio, ancho), 20, 10, paleta.acento);
  pagina.drawText(precio, { x: caja.x + 18, y: caja.y + 14, size: 10.5, font: fuentes.negrita, color: paleta.sobreAcento });
}

/** La banda vertical del mosaico, con el nombre de la sección girado. */
function bandaLateral(pagina: PDFPage, l: Lienzo, nombre: string, x: number, abajo: number, alto: number, ancho: number) {
  const { fuentes, paleta } = l;
  pagina.drawRectangle({ x, y: abajo, width: ancho, height: alto, color: paleta.primario });
  const texto = recortar(partirEnLineas(aTextoDelPdf(nombre).toUpperCase(), fuentes.negrita, 12, alto - 28), 1)[0] ?? '';
  pagina.pushOperators(setCharacterSpacing(2));
  pagina.drawText(texto, { x: x + ancho / 2 + 4, y: abajo + 16, size: 12, font: fuentes.negrita, color: paleta.sobrePrimario, rotate: degrees(90) });
  pagina.pushOperators(setCharacterSpacing(0));
}

/** Bandas: el texto a la izquierda y la foto grande a la derecha, con franjas que alternan. */
function fichaBanda(pagina: PDFPage, l: Lienzo, producto: ProductoExportable, caja: Caja, imagen: PDFImage | undefined, alterna: boolean) {
  const { fuentes, paleta } = l;
  const tinta = alterna ? paleta.sobreSuave : paleta.texto;
  if (alterna) pagina.drawRectangle({ x: 0, y: caja.y, width: ANCHO, height: caja.alto, color: paleta.suave });
  const lado = Math.min(caja.alto - 24, 210);
  imagenRedondeada(pagina, l, imagen, producto.nombre, caja.x + caja.ancho - lado, caja.y + (caja.alto - lado) / 2, lado, 12);
  const ancho = caja.ancho - lado - 26;
  const arriba = caja.y + caja.alto - 22;
  espaciado(pagina, `${producto.seccion}${producto.tipo === 'servicio' ? ' · servicio' : ''}`, caja.x, arriba, fuentes.negrita, 7.5, tinta, 1.6);
  let y = escribir(pagina, partirEnLineas(producto.nombre, fuentes.titulos, 20, ancho).slice(0, 2), caja.x, arriba - 26, fuentes.titulos, 20, tinta, 1.08);
  pagina.drawRectangle({ x: caja.x, y: y + 8, width: 36, height: 3, color: paleta.acento });
  const limite = caja.y + 46;
  const lineas = cuerpoDeFicha(producto, fuentes, 9.5, ancho, () => '· ');
  escribir(pagina, recortar(lineas, Math.floor((y - 6 - limite) / 12.5) + 1), caja.x, y - 8, fuentes.normal, 9.5, tinta, 1.3);
  const precio = aTextoDelPdf(producto.precio_texto);
  const anchoPrecio = fuentes.titulos.widthOfTextAtSize(precio, 15) + 24;
  rectanguloRedondo(pagina, caja.x, caja.y + 14, anchoPrecio, 26, 13, paleta.acento);
  pagina.drawText(precio, { x: caja.x + 12, y: caja.y + 22, size: 15, font: fuentes.titulos, color: paleta.sobreAcento });
}

/** Redondas: tarjeta de bordes suaves con la foto redondeada arriba y el precio en pastilla. */
function fichaRedonda(pagina: PDFPage, l: Lienzo, producto: ProductoExportable, caja: Caja, imagen: PDFImage | undefined) {
  const { fuentes, paleta } = l;
  const arriba = caja.y + caja.alto;
  rectanguloRedondo(pagina, caja.x, caja.y, caja.ancho, caja.alto, 18, paleta.suave);
  const lado = Math.max(40, Math.min(caja.ancho - 24, caja.alto - 92));
  imagenRedondeada(pagina, l, imagen, producto.nombre, caja.x + (caja.ancho - lado) / 2, arriba - 12 - lado, lado, 14);
  if (producto.tipo === 'servicio') {
    rectanguloRedondo(pagina, caja.x + 20, arriba - 32, 62, 16, 8, paleta.primario);
    espaciado(pagina, 'Servicio', caja.x + 27, arriba - 27, fuentes.negrita, 7, paleta.sobrePrimario, 1);
  }
  const ancho = caja.ancho - 28;
  let y = escribir(pagina, partirEnLineas(producto.nombre, fuentes.titulos, 13, ancho).slice(0, 2), caja.x + 14, arriba - lado - 30, fuentes.titulos, 13, paleta.sobreSuave, 1.1);
  const caben = Math.floor((y - (caja.y + 40)) / 10.5) + 1;
  y = escribir(pagina, recortar(partirEnLineas(producto.descripcion, fuentes.normal, 8.5, ancho), caben), caja.x + 14, y, fuentes.normal, 8.5, paleta.sobreSuave, 1.25);
  const precio = aTextoDelPdf(producto.precio_texto);
  const anchoPrecio = fuentes.negrita.widthOfTextAtSize(precio, 11) + 22;
  rectanguloRedondo(pagina, caja.x + 14, caja.y + 12, Math.min(anchoPrecio, ancho), 22, 11, paleta.primario);
  pagina.drawText(precio, { x: caja.x + 25, y: caja.y + 19, size: 11, font: fuentes.negrita, color: paleta.sobrePrimario });
}

/** Cuántos productos por página pone la presentación que eligió el Estratega. */
export const porPaginaDe = (estilo: EstiloDePresentacion = 'editorial'): number => POR_PAGINA[estilo];

/**
 * Las páginas que ocupa cada sección: el título va en la primera. Recibe la
 * presentación de la marca o directamente cuántos productos van por página.
 */
export function paginasPorSeccion(productos: number, estiloOCantidad: EstiloDePresentacion | number = 'editorial'): number {
  const porPagina = typeof estiloOCantidad === 'number' ? estiloOCantidad : POR_PAGINA[estiloOCantidad];
  return Math.max(1, Math.ceil(productos / porPagina));
}

/** Columnas de las páginas en cuadrícula; las demás van una ficha por fila. */
function columnasDe(diseno: DisenoDeCatalogo, porPagina: number): number {
  if (diseno.pagina === 'lista' || diseno.pagina === 'vitrina' || diseno.pagina === 'redondas') return 2;
  if (diseno.pagina === 'tarjetas') return porPagina >= 6 ? 3 : 2;
  return 1;
}

export interface OpcionesDePdf {
  /** producto_id → la imagen del producto en JPEG, como el JPG de la descarga. */
  imagenes?: Record<string, Uint8Array>;
  /** Para la portada; por defecto, la fecha de hoy. */
  fecha?: string;
  /** El logo del negocio en PNG o JPEG. Si no llega o no se puede leer, el sello lleva las iniciales. */
  logo?: Uint8Array | null;
  /** FIA-9: el diseño que eligió el dueño; sin elegir, el de la presentación de la marca. */
  diseno?: IdDeDiseno | null;
  /** FIA-9: cuántos productos por página, si el diseño lo ofrece; si no, los del diseño. */
  porPagina?: number | null;
}

/** Incrusta el logo, sea PNG o JPEG. Un logo que no se puede leer no frena el catálogo. */
async function incrustarLogo(doc: PDFDocument, bytes: Uint8Array | null | undefined): Promise<PDFImage | undefined> {
  if (!bytes || bytes.length === 0) return undefined;
  const esPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  try {
    return esPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch {
    return undefined;
  }
}

async function fuentesDe(doc: PDFDocument, catalogo: CatalogoExportable): Promise<Fuentes> {
  const serifTitulos = esTipografiaSerif(catalogo.marca.tipografias.titulos);
  const serifCuerpo = esTipografiaSerif(catalogo.marca.tipografias.cuerpo);
  return {
    titulos: await doc.embedFont(serifTitulos ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold),
    normal: await doc.embedFont(serifCuerpo ? StandardFonts.TimesRoman : StandardFonts.Helvetica),
    negrita: await doc.embedFont(serifCuerpo ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold),
    cursiva: await doc.embedFont(serifCuerpo ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique),
  };
}

export async function construirPdf(catalogo: CatalogoExportable, opciones: OpcionesDePdf = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(aTextoDelPdf(`Catálogo de ${catalogo.negocio.nombre}`));
  doc.setAuthor(aTextoDelPdf(catalogo.negocio.nombre));
  doc.setCreator('Crearticulo');
  doc.setProducer('Crearticulo');
  doc.setLanguage('es');
  const estilo = catalogo.marca.presentacion?.estilo ?? 'editorial';
  const { diseno, porPagina } = disenoDelCatalogo(estilo, opciones.diseno, opciones.porPagina);
  const l: Lienzo = {
    catalogo, fuentes: await fuentesDe(doc, catalogo), paleta: paletaDe(catalogo), estilo, diseno, logo: await incrustarLogo(doc, opciones.logo),
  };
  const fecha = opciones.fecha ?? new Date().toLocaleDateString('es-PE', { year: 'numeric', month: 'long' });

  const incrustadas = new Map<string, PDFImage>();
  for (const [id, bytes] of Object.entries(opciones.imagenes ?? {})) {
    try {
      incrustadas.set(id, await doc.embedJpg(bytes));
    } catch {
      // Una imagen dañada no frena el catálogo: el producto sale con el recuadro de color.
    }
  }
  const productos = catalogo.secciones.flatMap((s) => s.productos);
  const deLaPortada = productos.map((p) => incrustadas.get(p.id)).filter((i): i is PDFImage => Boolean(i)).slice(0, 4);

  dibujarPortada(doc, l, fecha, deLaPortada);
  const indice = doc.addPage([ANCHO, ALTO]);

  // Portada (1) e índice (2): las secciones empiezan en la página 3.
  const paginasDeSeccion: number[] = [];
  let numero = 3;
  for (const seccion of catalogo.secciones) {
    paginasDeSeccion.push(numero);
    numero += paginasPorSeccion(seccion.productos.length, porPagina);
  }
  dibujarIndice(indice, l, paginasDeSeccion);
  piePagina(indice, 2, l);

  const columnas = columnasDe(diseno, porPagina);
  const filas = Math.ceil(porPagina / columnas);
  let numeroDeFicha = 0;
  catalogo.secciones.forEach((seccion, s) => {
    const paginas = paginasPorSeccion(seccion.productos.length, porPagina);
    for (let p = 0; p < paginas; p += 1) {
      const pagina = doc.addPage([ANCHO, ALTO]);
      fondo(pagina, l.paleta.fondo);
      let y: number;
      if (p === 0) {
        y = aperturaDeSeccion(pagina, l, seccion.nombre, s);
      } else {
        espaciado(pagina, `${seccion.nombre} (continuación)`, MARGEN, ALTO - MARGEN - 10, l.fuentes.negrita, 9, l.paleta.primarioLegible, 1.6);
        y = ALTO - MARGEN - 34;
      }
      const deLaPagina = seccion.productos.slice(p * porPagina, (p + 1) * porPagina);
      const abajo = 48;
      let x0 = MARGEN;
      let ancho = ANCHO - 2 * MARGEN;
      if (diseno.pagina === 'tarjetas') {
        bandaLateral(pagina, l, seccion.nombre, MARGEN, abajo, y - abajo, 32);
        x0 += 46;
        ancho -= 46;
      }
      const separacion = diseno.pagina === 'bandas' ? 0 : diseno.pagina === 'editorial' ? 30 : diseno.pagina === 'lista' ? 18 : 14;
      const altoCaja = (y - abajo - separacion * (filas - 1)) / filas;
      const anchoCaja = (ancho - separacion * (columnas - 1)) / columnas;
      deLaPagina.forEach((producto, i) => {
        numeroDeFicha += 1;
        const columna = i % columnas;
        const fila = Math.floor(i / columnas);
        const caja = { x: x0 + columna * (anchoCaja + separacion), y: y - (fila + 1) * altoCaja - fila * separacion, ancho: anchoCaja, alto: altoCaja };
        const imagen = incrustadas.get(producto.id);
        switch (diseno.pagina) {
          case 'editorial': fichaEditorial(pagina, l, producto, caja, imagen, i % 2 === 1, numeroDeFicha); break;
          case 'tecnico': fichaTecnica(pagina, l, producto, caja, imagen, numeroDeFicha); break;
          case 'cercano': fichaCercana(pagina, l, producto, caja, imagen); break;
          case 'vitrina': fichaVitrina(pagina, l, producto, caja, imagen); break;
          case 'lista': fichaLista(pagina, l, producto, caja, imagen); break;
          case 'tarjetas': fichaTarjeta(pagina, l, producto, caja, imagen); break;
          case 'bandas': fichaBanda(pagina, l, producto, caja, imagen, i % 2 === 1); break;
          case 'redondas': fichaRedonda(pagina, l, producto, caja, imagen); break;
        }
      });
      piePagina(pagina, paginasDeSeccion[s]! + p, l);
    }
  });

  return doc.save();
}
