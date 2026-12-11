import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage, type RGB } from 'pdf-lib';
import { colorPorRol, textoLegibleSobre } from '@crearticulo/agents';
import type { CatalogoExportable, ProductoExportable } from './exportable.ts';

/**
 * HU10 c1: el catálogo en PDF, con portada, índice y una sección por
 * categoría, pintado con los colores de la marca. La imagen de cada producto
 * llega ya armada (la misma que el JPG) y el texto va como texto del PDF, así
 * se puede buscar y copiar.
 *
 * Usa las fuentes estándar del PDF (Helvetica), que no hay que incrustar: las
 * letras del español entran todas; lo que no entra (emojis, por ejemplo) se omite.
 */

const ANCHO = 595.28; // A4 en puntos
const ALTO = 841.89;
const MARGEN = 48;
const PRODUCTOS_POR_PAGINA = 3;
const LADO_IMAGEN = 190;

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
  acento: RGB;
  sobreAcento: RGB;
  suave: RGB;
}

function paletaDe(catalogo: CatalogoExportable): Paleta {
  const marca = { paleta: catalogo.marca.paleta };
  const fondo = colorPorRol(marca, 'fondo') ?? '#FFFFFF';
  const texto = colorPorRol(marca, 'texto') ?? textoLegibleSobre(fondo);
  const primario = colorPorRol(marca, 'primario') ?? texto;
  return {
    fondo: color(fondo),
    texto: color(texto),
    primario: color(primario),
    sobrePrimario: color(textoLegibleSobre(primario)),
    acento: color(colorPorRol(marca, 'acento') ?? primario),
    sobreAcento: color(textoLegibleSobre(colorPorRol(marca, 'acento') ?? primario)),
    suave: color(colorPorRol(marca, 'secundario') ?? colorPorRol(marca, 'apoyo') ?? fondo),
  };
}

interface Fuentes {
  normal: PDFFont;
  negrita: PDFFont;
}

function escribir(pagina: PDFPage, lineas: string[], x: number, y: number, fuente: PDFFont, tamano: number, tinta: RGB, interlinea = 1.3): number {
  let cursor = y;
  for (const linea of lineas) {
    pagina.drawText(linea, { x, y: cursor, size: tamano, font: fuente, color: tinta });
    cursor -= tamano * interlinea;
  }
  return cursor;
}

function centrar(pagina: PDFPage, texto: string, y: number, fuente: PDFFont, tamano: number, tinta: RGB) {
  for (const [i, linea] of partirEnLineas(texto, fuente, tamano, ANCHO - 2 * MARGEN).entries()) {
    const ancho = fuente.widthOfTextAtSize(linea, tamano);
    pagina.drawText(linea, { x: (ANCHO - ancho) / 2, y: y - i * tamano * 1.25, size: tamano, font: fuente, color: tinta });
  }
}

function fondo(pagina: PDFPage, paleta: Paleta) {
  pagina.drawRectangle({ x: 0, y: 0, width: ANCHO, height: ALTO, color: paleta.fondo });
}

function piePagina(pagina: PDFPage, numero: number, catalogo: CatalogoExportable, fuentes: Fuentes, paleta: Paleta) {
  const texto = aTextoDelPdf(`${catalogo.negocio.nombre} · ${numero}`);
  const ancho = fuentes.normal.widthOfTextAtSize(texto, 9);
  pagina.drawText(texto, { x: (ANCHO - ancho) / 2, y: 24, size: 9, font: fuentes.normal, color: paleta.texto, opacity: 0.7 });
}

function dibujarPortada(doc: PDFDocument, catalogo: CatalogoExportable, fuentes: Fuentes, paleta: Paleta, fecha: string) {
  const pagina = doc.addPage([ANCHO, ALTO]);
  pagina.drawRectangle({ x: 0, y: 0, width: ANCHO, height: ALTO, color: paleta.primario });
  pagina.drawRectangle({ x: 0, y: 0, width: ANCHO, height: 140, color: paleta.acento });
  centrar(pagina, 'Catálogo', ALTO - 220, fuentes.normal, 18, paleta.sobrePrimario);
  centrar(pagina, catalogo.negocio.nombre, ALTO - 280, fuentes.negrita, 40, paleta.sobrePrimario);
  centrar(pagina, catalogo.negocio.frase, ALTO - 360, fuentes.normal, 16, paleta.sobrePrimario);
  const total = catalogo.secciones.reduce((n, s) => n + s.productos.length, 0);
  centrar(pagina, `${total} ${total === 1 ? 'producto o servicio' : 'productos y servicios'} · ${fecha}`, 80, fuentes.normal, 11, paleta.sobreAcento);
}

function dibujarIndice(pagina: PDFPage, catalogo: CatalogoExportable, paginasDeSeccion: number[], fuentes: Fuentes, paleta: Paleta) {
  fondo(pagina, paleta);
  pagina.drawText('Índice', { x: MARGEN, y: ALTO - MARGEN - 30, size: 28, font: fuentes.negrita, color: paleta.primario });
  let y = ALTO - MARGEN - 80;
  catalogo.secciones.forEach((seccion, i) => {
    const nombre = aTextoDelPdf(seccion.nombre);
    const numero = String(paginasDeSeccion[i]);
    const anchoNumero = fuentes.normal.widthOfTextAtSize(numero, 13);
    pagina.drawText(nombre, { x: MARGEN, y, size: 13, font: fuentes.normal, color: paleta.texto });
    const finNombre = MARGEN + fuentes.normal.widthOfTextAtSize(nombre, 13) + 6;
    pagina.drawLine({
      start: { x: finNombre, y: y + 3 }, end: { x: ANCHO - MARGEN - anchoNumero - 6, y: y + 3 },
      thickness: 0.6, color: paleta.texto, opacity: 0.35, dashArray: [1, 3],
    });
    pagina.drawText(numero, { x: ANCHO - MARGEN - anchoNumero, y, size: 13, font: fuentes.normal, color: paleta.texto });
    y -= 26;
  });
}

function dibujarProducto(pagina: PDFPage, producto: ProductoExportable, y: number, imagen: PDFImage | undefined, fuentes: Fuentes, paleta: Paleta) {
  const xTexto = MARGEN + LADO_IMAGEN + 20;
  const anchoTexto = ANCHO - MARGEN - xTexto;
  if (imagen) {
    pagina.drawImage(imagen, { x: MARGEN, y: y - LADO_IMAGEN, width: LADO_IMAGEN, height: LADO_IMAGEN });
  } else {
    pagina.drawRectangle({ x: MARGEN, y: y - LADO_IMAGEN, width: LADO_IMAGEN, height: LADO_IMAGEN, color: paleta.suave });
  }
  let cursor = y - 18;
  cursor = escribir(pagina, partirEnLineas(producto.nombre, fuentes.negrita, 16, anchoTexto).slice(0, 2), xTexto, cursor, fuentes.negrita, 16, paleta.texto);
  cursor = escribir(pagina, [aTextoDelPdf(producto.precio_texto)], xTexto, cursor - 2, fuentes.negrita, 13, paleta.primario);
  cursor -= 4;
  const disponibles = Math.max(1, Math.floor((cursor - (y - LADO_IMAGEN)) / (10 * 1.3)));
  const descripcion = partirEnLineas(producto.descripcion, fuentes.normal, 10, anchoTexto);
  const caracteristicas = producto.caracteristicas.flatMap((c) => partirEnLineas(`• ${c}`, fuentes.normal, 10, anchoTexto));
  let lineas = [...descripcion, ...(caracteristicas.length ? [''] : []), ...caracteristicas];
  if (lineas.length > disponibles) lineas = [...lineas.slice(0, disponibles - 1), `${lineas[disponibles - 1] ?? ''}…`];
  escribir(pagina, lineas, xTexto, cursor, fuentes.normal, 10, paleta.texto);
}

/** Las páginas que ocupa cada sección: el título va en la primera. */
export function paginasPorSeccion(productos: number): number {
  return Math.max(1, Math.ceil(productos / PRODUCTOS_POR_PAGINA));
}

export interface OpcionesDePdf {
  /** producto_id → la imagen del producto en JPEG, como el JPG de la descarga. */
  imagenes?: Record<string, Uint8Array>;
  /** Para la portada; por defecto, la fecha de hoy. */
  fecha?: string;
}

export async function construirPdf(catalogo: CatalogoExportable, opciones: OpcionesDePdf = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(aTextoDelPdf(`Catálogo de ${catalogo.negocio.nombre}`));
  doc.setAuthor(aTextoDelPdf(catalogo.negocio.nombre));
  doc.setCreator('Crearticulo');
  doc.setProducer('Crearticulo');
  doc.setLanguage('es');
  const fuentes: Fuentes = {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    negrita: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const paleta = paletaDe(catalogo);
  const fecha = opciones.fecha ?? new Date().toLocaleDateString('es-PE', { year: 'numeric', month: 'long' });

  dibujarPortada(doc, catalogo, fuentes, paleta, fecha);
  const indice = doc.addPage([ANCHO, ALTO]);

  // Portada (1) e índice (2): las secciones empiezan en la página 3.
  const paginasDeSeccion: number[] = [];
  let numero = 3;
  for (const seccion of catalogo.secciones) {
    paginasDeSeccion.push(numero);
    numero += paginasPorSeccion(seccion.productos.length);
  }
  dibujarIndice(indice, catalogo, paginasDeSeccion, fuentes, paleta);
  piePagina(indice, 2, catalogo, fuentes, paleta);

  const incrustadas = new Map<string, PDFImage>();
  for (const [id, bytes] of Object.entries(opciones.imagenes ?? {})) {
    try {
      incrustadas.set(id, await doc.embedJpg(bytes));
    } catch {
      // Una imagen dañada no frena el catálogo: el producto sale con el recuadro de color.
    }
  }

  catalogo.secciones.forEach((seccion, s) => {
    const paginas = paginasPorSeccion(seccion.productos.length);
    for (let p = 0; p < paginas; p += 1) {
      const pagina = doc.addPage([ANCHO, ALTO]);
      fondo(pagina, paleta);
      let y = ALTO - MARGEN;
      if (p === 0) {
        pagina.drawRectangle({ x: 0, y: ALTO - 110, width: ANCHO, height: 110, color: paleta.primario });
        pagina.drawText(aTextoDelPdf(seccion.nombre), { x: MARGEN, y: ALTO - 70, size: 26, font: fuentes.negrita, color: paleta.sobrePrimario });
        y = ALTO - 140;
      } else {
        pagina.drawText(aTextoDelPdf(`${seccion.nombre} (continuación)`), { x: MARGEN, y: ALTO - MARGEN - 10, size: 12, font: fuentes.negrita, color: paleta.primario });
        y = ALTO - MARGEN - 40;
      }
      const productos = seccion.productos.slice(p * PRODUCTOS_POR_PAGINA, (p + 1) * PRODUCTOS_POR_PAGINA);
      const espacio = (y - 50) / PRODUCTOS_POR_PAGINA;
      productos.forEach((producto, i) => {
        dibujarProducto(pagina, producto, y - i * espacio, incrustadas.get(producto.id), fuentes, paleta);
      });
      piePagina(pagina, paginasDeSeccion[s]! + p, catalogo, fuentes, paleta);
    }
  });

  return doc.save();
}
