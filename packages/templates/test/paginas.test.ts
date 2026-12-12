import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { armarCatalogoExportable, construirPdf, estiloDeLasFichas, paginasPorSeccion, porPaginaDe } from '../src/descargas.ts';
import { catalogoDemo } from '../../agents/test/datos.ts';

describe('FIA-9: el dueño elige cuántos productos van en cada página', () => {
  it('sin elegir, queda la presentación de la marca; al elegir, las fichas toman el dibujo de esa cantidad', () => {
    expect(estiloDeLasFichas('tecnico')).toBe('tecnico');
    expect(estiloDeLasFichas('tecnico', 3)).toBe('tecnico');
    expect(estiloDeLasFichas('cercano', 3)).toBe('cercano');
    expect(estiloDeLasFichas('tecnico', 2)).toBe('editorial');
    expect(estiloDeLasFichas('editorial', 4)).toBe('vitrina');
    expect(estiloDeLasFichas('vitrina', 3)).toBe('cercano');
    expect(porPaginaDe('vitrina')).toBe(4);
    expect(porPaginaDe('editorial')).toBe(2);
  });

  it('el PDF tiene las páginas que corresponden a la cantidad elegida', async () => {
    const catalogo = armarCatalogoExportable({ ...catalogoDemo(), pies: null });
    const conEstilo = { ...catalogo, marca: { ...catalogo.marca, presentacion: { ...catalogo.marca.presentacion, estilo: 'editorial' as const } } };
    for (const porPagina of [2, 3, 4] as const) {
      const doc = await PDFDocument.load(await construirPdf(conEstilo, { porPagina }));
      const esperadas = 2 + catalogo.secciones.reduce((suma, s) => suma + paginasPorSeccion(s.productos.length, estiloDeLasFichas('editorial', porPagina)), 0);
      expect(doc.getPageCount()).toBe(esperadas);
    }
  });
});
