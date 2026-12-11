import { strFromU8, unzipSync } from 'fflate';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { escribirPies, clienteGrabado } from '@crearticulo/agents';
import {
  armarCatalogoExportable,
  aTextoDelPdf,
  construirPdf,
  construirXlsx,
  escaparXml,
  hojasDelCatalogo,
  letraDeColumna,
  nombreDeArchivo,
  paginasPorSeccion,
  piesFaltantes,
  todosLosProductos,
} from '../src/descargas.ts';
import { catalogoDemo, grabadasMaquetador, texto } from '../../agents/test/datos.ts';

async function catalogoConPies() {
  const datos = catalogoDemo();
  const { pies } = await escribirPies(
    (await import('@crearticulo/agents')).construirEntradaMaquetador(datos),
    clienteGrabado([texto(grabadasMaquetador)]),
  );
  return armarCatalogoExportable({ ...datos, pies });
}

describe('HU10 c3: cada producto y cada página tiene su pie de publicación', () => {
  it('con los pies del Maquetador', async () => {
    const catalogo = await catalogoConPies();
    expect(catalogo.origen_de_pies).toBe('agente');
    expect(piesFaltantes(catalogo)).toEqual([]);
    expect(todosLosProductos(catalogo)).toHaveLength(10);
  });

  it('sin pies, o con alguno perdido, se completan con la plantilla', () => {
    const sinPies = armarCatalogoExportable({ ...catalogoDemo(), pies: null });
    expect(sinPies.origen_de_pies).toBe('respaldo');
    expect(piesFaltantes(sinPies)).toEqual([]);

    const incompletos = armarCatalogoExportable({ ...catalogoDemo(), pies: { portada: 'Nuestro catálogo ya está aquí, pide el tuyo', productos: {}, secciones: {}, origen: 'agente' } });
    expect(incompletos.portada.pie).toBe('Nuestro catálogo ya está aquí, pide el tuyo');
    expect(incompletos.origen_de_pies).toBe('respaldo');
    expect(piesFaltantes(incompletos)).toEqual([]);
  });

  it('avisa qué falta si un pie quedó vacío', () => {
    const catalogo = armarCatalogoExportable(catalogoDemo());
    catalogo.secciones[0]!.productos[0]!.pie = ' ';
    expect(piesFaltantes(catalogo)).toEqual(['Torta de chocolate con fudge']);
  });
});

describe('HU10 c2: la hoja de cálculo tiene una fila por ficha', () => {
  it('arma un .xlsx válido con las fichas y los pies de cada página', async () => {
    const catalogo = await catalogoConPies();
    const archivo = construirXlsx(hojasDelCatalogo(catalogo));
    const partes = unzipSync(archivo);
    expect(Object.keys(partes)).toEqual(expect.arrayContaining([
      '[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml',
    ]));
    const hoja = strFromU8(partes['xl/worksheets/sheet1.xml']!);
    // Encabezado + 10 fichas.
    expect(hoja.match(/<row /g)).toHaveLength(11);
    expect(hoja).toContain('Torta de chocolate con fudge');
    expect(hoja).toContain('<v>75</v>');
    expect(hoja).toContain('Consultar');
    const pies = strFromU8(partes['xl/worksheets/sheet2.xml']!);
    expect(pies.match(/<row /g)).toHaveLength(6); // encabezado, portada y 4 secciones
    expect(strFromU8(partes['xl/workbook.xml']!)).toContain('name="Productos y servicios"');
  });

  it('escapa el texto y no rompe el XML con caracteres raros', () => {
    expect(escaparXml('Tortas & <postres> "ricos"\u0001')).toBe('Tortas &amp; &lt;postres&gt; &quot;ricos&quot;');
    const archivo = construirXlsx([{ nombre: 'A/B: prueba', encabezados: ['x'], filas: [['<b>&'], [null], [Number.NaN]] }]);
    const partes = unzipSync(archivo);
    expect(strFromU8(partes['xl/workbook.xml']!)).toContain('name="A B  prueba"');
    expect(strFromU8(partes['xl/worksheets/sheet1.xml']!)).toContain('&lt;b&gt;&amp;');
    expect(letraDeColumna(0)).toBe('A');
    expect(letraDeColumna(25)).toBe('Z');
    expect(letraDeColumna(26)).toBe('AA');
    expect(() => construirXlsx([])).toThrow();
  });
});

describe('HU10 c1: el PDF tiene portada, índice y una sección por categoría', () => {
  it('cuenta las páginas: portada, índice y las de cada sección', async () => {
    const catalogo = await catalogoConPies();
    const bytes = await construirPdf(catalogo, { fecha: 'diciembre de 2026' });
    const pdf = await PDFDocument.load(bytes);
    const esperadas = 2 + catalogo.secciones.reduce((n, s) => n + paginasPorSeccion(s.productos.length), 0);
    expect(pdf.getPageCount()).toBe(esperadas);
    expect(pdf.getTitle()).toBe('Catálogo de Dulce Pacha');
    expect(paginasPorSeccion(0)).toBe(1);
    expect(paginasPorSeccion(4)).toBe(2);
  });

  it('incrusta la imagen de cada producto y aguanta una imagen dañada', async () => {
    const catalogo = await catalogoConPies();
    // Un JPEG de 1x1 píxel.
    const jpeg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), (c) => c.charCodeAt(0));
    const conImagen = await construirPdf(catalogo, { imagenes: { p0: jpeg, p1: new Uint8Array([1, 2, 3]) } });
    const sinImagen = await construirPdf(catalogo);
    expect(conImagen.length).toBeGreaterThan(sinImagen.length);
  });

  it('el sello lleva el logo del negocio y, si no se puede leer, sus iniciales', async () => {
    const catalogo = await catalogoConPies();
    // Un PNG de 1x1 píxel.
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
    const imagenesDeLaPortada = async (bytes: Uint8Array) => {
      const pdf = await PDFDocument.load(bytes);
      const recursos = pdf.getPage(0).node.Resources();
      return recursos?.lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length ?? 0;
    };
    for (const estilo of ['editorial', 'tecnico', 'cercano'] as const) {
      const conEstilo = { ...catalogo, marca: { ...catalogo.marca, presentacion: { ...catalogo.marca.presentacion!, estilo } } };
      const conLogo = await construirPdf(conEstilo, { logo: png });
      const sinLogo = await construirPdf(conEstilo);
      const logoDanado = await construirPdf(conEstilo, { logo: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]) });
      expect(await imagenesDeLaPortada(conLogo), estilo).toBeGreaterThan(0);
      expect(await imagenesDeLaPortada(sinLogo), estilo).toBe(0);
      expect(await imagenesDeLaPortada(logoDanado), estilo).toBe(0);
    }
  });

  it('el texto se adapta a las fuentes del PDF sin perder las letras del español', () => {
    expect(aTextoDelPdf('Año: ¿lúcuma? ¡Sí! S/ 58.00 – “rico” 🎂')).toBe('Año: ¿lúcuma? ¡Sí! S/ 58.00 – “rico” ');
    expect(aTextoDelPdf('Brașov 漢字')).toBe('Brasov ');
  });
});

describe('HU10: nombres de archivo', () => {
  it('sin tildes ni espacios', () => {
    expect(nombreDeArchivo('Dulce Pacha', 'pdf')).toBe('catalogo-dulce-pacha.pdf');
    expect(nombreDeArchivo('Café & Té', 'jpg', 'Torta de lúcuma')).toBe('catalogo-cafe-te-torta-de-lucuma.jpg');
    expect(nombreDeArchivo('🎂', 'zip')).toBe('catalogo-negocio.zip');
  });
});

describe('HU10: el JPG usa el mismo encuadre que la pantalla', () => {
  it('sin zoom y centrado, recorta el centro de una foto apaisada', async () => {
    const { recorteDeFoto } = await import('../src/index.ts');
    const r = recorteDeFoto({ ancho: 2000, alto: 1000 }, { ancho: 500, alto: 500 }, { centro_x: 0.5, centro_y: 0.5, zoom: 1 });
    expect(r).toEqual({ x: 500, y: 0, ancho: 1000, alto: 1000 });
  });

  it('con el encuadre a la izquierda y zoom 2, toma un cuarto desde el borde', async () => {
    const { recorteDeFoto } = await import('../src/index.ts');
    const r = recorteDeFoto({ ancho: 2000, alto: 1000 }, { ancho: 500, alto: 500 }, { centro_x: 0, centro_y: 0.5, zoom: 2 });
    expect(r.x).toBeCloseTo(0);
    expect(r.ancho).toBeCloseTo(500);
    expect(r.y).toBeCloseTo(250);
    expect(r.alto).toBeCloseTo(500);
  });
});
