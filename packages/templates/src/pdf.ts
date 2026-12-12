import {
  appendBezierCurve,
  clip,
  closePath,
  endPath,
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

// ---------------------------------------------------------------------------
// Portada

function dibujarPortada(doc: PDFDocument, l: Lienzo, fecha: string, portada: PDFImage[]) {
  const pagina = doc.addPage([ANCHO, ALTO]);
  const { catalogo, fuentes, paleta } = l;
  const { nombre, frase, rubro } = catalogo.negocio;
  const total = catalogo.secciones.reduce((n, s) => n + s.productos.length, 0);
  const cuenta = `${total} ${total === 1 ? 'producto o servicio' : 'productos y servicios'}`;
  const anchoUtil = ANCHO - 2 * MARGEN;

  if (l.estilo === 'editorial') {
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

  if (l.estilo === 'vitrina') {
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

  if (l.estilo === 'tecnico') {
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
  switch (l.estilo) {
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

/** Cuántos productos por página puede elegir el dueño para su catálogo. */
export const PRODUCTOS_POR_PAGINA = [2, 3, 4] as const;
export type ProductosPorPagina = (typeof PRODUCTOS_POR_PAGINA)[number];

/** Cuántos productos por página pone la presentación que eligió el Estratega. */
export const porPaginaDe = (estilo: EstiloDePresentacion = 'editorial'): ProductosPorPagina => POR_PAGINA[estilo] as ProductosPorPagina;

/**
 * FIA-9: el dueño elige 2, 3 o 4 productos por página. Las fichas toman el
 * dibujo que corresponde a esa cantidad (2 grandes como revista, 3 en lista,
 * 4 en vitrina); la portada, el índice y las aperturas siguen con la
 * presentación de la marca. Si no elige, queda la de la marca.
 */
export function estiloDeLasFichas(estilo: EstiloDePresentacion, porPagina?: ProductosPorPagina | null): EstiloDePresentacion {
  if (!porPagina || POR_PAGINA[estilo] === porPagina) return estilo;
  if (porPagina === 2) return 'editorial';
  if (porPagina === 4) return 'vitrina';
  return 'cercano';
}

/** Las páginas que ocupa cada sección según la presentación: el título va en la primera. */
export function paginasPorSeccion(productos: number, estilo: EstiloDePresentacion = 'editorial'): number {
  return Math.max(1, Math.ceil(productos / POR_PAGINA[estilo]));
}

export interface OpcionesDePdf {
  /** producto_id → la imagen del producto en JPEG, como el JPG de la descarga. */
  imagenes?: Record<string, Uint8Array>;
  /** Para la portada; por defecto, la fecha de hoy. */
  fecha?: string;
  /** El logo del negocio en PNG o JPEG. Si no llega o no se puede leer, el sello lleva las iniciales. */
  logo?: Uint8Array | null;
  /** FIA-9: cuántos productos por página eligió el dueño; sin elegir, los de la presentación de la marca. */
  porPagina?: ProductosPorPagina | null;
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
  const l: Lienzo = {
    catalogo, fuentes: await fuentesDe(doc, catalogo), paleta: paletaDe(catalogo), estilo, logo: await incrustarLogo(doc, opciones.logo),
  };
  const fecha = opciones.fecha ?? new Date().toLocaleDateString('es-PE', { year: 'numeric', month: 'long' });
  const fichas = estiloDeLasFichas(estilo, opciones.porPagina);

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
    numero += paginasPorSeccion(seccion.productos.length, fichas);
  }
  dibujarIndice(indice, l, paginasDeSeccion);
  piePagina(indice, 2, l);

  const porPagina = POR_PAGINA[fichas];
  let numeroDeFicha = 0;
  catalogo.secciones.forEach((seccion, s) => {
    const paginas = paginasPorSeccion(seccion.productos.length, fichas);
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
      const ancho = ANCHO - 2 * MARGEN;
      if (fichas === 'vitrina') {
        const separacion = 14;
        const anchoCaja = (ancho - separacion) / 2;
        const altoCaja = (y - abajo - separacion) / 2;
        deLaPagina.forEach((producto, i) => {
          numeroDeFicha += 1;
          const caja = { x: MARGEN + (i % 2) * (anchoCaja + separacion), y: y - (Math.floor(i / 2) + 1) * altoCaja - Math.floor(i / 2) * separacion, ancho: anchoCaja, alto: altoCaja };
          fichaVitrina(pagina, l, producto, caja, incrustadas.get(producto.id));
        });
      } else {
        const separacion = fichas === 'editorial' ? 30 : 14;
        const alto = (y - abajo - separacion * (porPagina - 1)) / porPagina;
        deLaPagina.forEach((producto, i) => {
          numeroDeFicha += 1;
          const caja = { x: MARGEN, y: y - (i + 1) * alto - i * separacion, ancho, alto };
          const imagen = incrustadas.get(producto.id);
          if (fichas === 'editorial') fichaEditorial(pagina, l, producto, caja, imagen, i % 2 === 1, numeroDeFicha);
          else if (fichas === 'tecnico') fichaTecnica(pagina, l, producto, caja, imagen, numeroDeFicha);
          else fichaCercana(pagina, l, producto, caja, imagen);
        });
      }
      piePagina(pagina, paginasDeSeccion[s]! + p, l);
    }
  });

  return doc.save();
}
