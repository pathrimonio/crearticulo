import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { armarCatalogoExportable, construirPdf, paginasPorSeccion, porPaginaDe } from '../src/descargas.ts';
import { DISENO, DISENOS_DE_CATALOGO, disenoDelCatalogo, esDiseno, sugerirDisenos } from '../src/disenos.ts';
import { catalogoDemo } from '../../agents/test/datos.ts';

describe('FIA-9: el diseño del catálogo y los productos por página', () => {
  it('sin elegir, sale el diseño de la presentación de la marca con su cantidad', () => {
    expect(disenoDelCatalogo('tecnico')).toMatchObject({ diseno: { id: 'tecnico' }, porPagina: 3 });
    expect(disenoDelCatalogo('vitrina', null, 6)).toMatchObject({ diseno: { id: 'vitrina' }, porPagina: 6 });
    expect(disenoDelCatalogo('editorial', 'carta')).toMatchObject({ diseno: { id: 'carta' }, porPagina: 8 });
    // Una cantidad que el diseño no ofrece vuelve a la del diseño.
    expect(disenoDelCatalogo('editorial', 'carta', 3)).toMatchObject({ porPagina: 8 });
    expect(porPaginaDe('vitrina')).toBe(4);
    expect(esDiseno('mosaico')).toBe(true);
    expect(esDiseno('otro')).toBe(false);
  });

  it('cada diseño ofrece su cantidad por omisión entre sus opciones', () => {
    for (const id of DISENOS_DE_CATALOGO) {
      expect(DISENO[id].porPagina).toContain(DISENO[id].porOmision);
      expect(DISENO[id].id).toBe(id);
    }
  });

  it('sugiere tres diseños distintos: primero el de la marca y luego los del rubro', () => {
    const junio = new Date('2026-06-15T12:00:00');
    const panaderia = sugerirDisenos({ rubro: 'Panadería y pastelería', estilo: 'cercano', fecha: junio });
    expect(panaderia).toHaveLength(3);
    expect(panaderia[0]).toBe('cercano');
    expect(panaderia).toContain('carta');
    expect(panaderia).toContain('bandas');
    expect(new Set(panaderia.map((d) => DISENO[d].pagina)).size).toBe(3);

    const muebles = sugerirDisenos({ rubro: 'Muebles para el hogar', estilo: 'vitrina', fecha: junio });
    expect(muebles[0]).toBe('vitrina');
    expect(muebles).toContain('mosaico');

    // En diciembre, a una tienda de regalos le aparece el de temporada.
    const regalos = sugerirDisenos({ rubro: 'Regalos y detalles', estilo: 'editorial', fecha: new Date('2026-12-12T12:00:00') });
    expect(regalos).toContain('festivo');
    const regalosJunio = sugerirDisenos({ rubro: 'Regalos y detalles', estilo: 'editorial', fecha: junio });
    expect(regalosJunio).not.toContain('festivo');
  });

  it('cada diseño arma el PDF con las páginas que corresponden a cada cantidad', async () => {
    const catalogo = armarCatalogoExportable({ ...catalogoDemo(), pies: null });
    for (const id of DISENOS_DE_CATALOGO) {
      for (const porPagina of DISENO[id].porPagina) {
        const doc = await PDFDocument.load(await construirPdf(catalogo, { diseno: id, porPagina, fecha: 'diciembre de 2026' }));
        const esperadas = 2 + catalogo.secciones.reduce((suma, s) => suma + paginasPorSeccion(s.productos.length, porPagina), 0);
        expect(doc.getPageCount(), `${id} con ${porPagina}`).toBe(esperadas);
      }
    }
  });
});
