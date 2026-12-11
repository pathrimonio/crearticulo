import { describe, expect, it } from 'vitest';
import { contactoEnUnaLinea, lineasDeContacto, textoDeContacto } from '../src/index.ts';
import { armarCatalogoExportable, construirPdf } from '../src/descargas.ts';
import { catalogoDemo } from '../../agents/test/datos.ts';

describe('US-CRE-15: los contactos del negocio se leen igual en todas las piezas', () => {
  it('limpia usuarios, enlaces y la web', () => {
    expect(textoDeContacto('instagram', 'https://www.instagram.com/dulcevalle/?hl=es')).toBe('@dulcevalle');
    expect(textoDeContacto('instagram', '@@dulcevalle')).toBe('@dulcevalle');
    expect(textoDeContacto('tiktok', 'tiktok.com/@dulce.valle')).toBe('@dulce.valle');
    expect(textoDeContacto('facebook', 'https://m.facebook.com/DulceValle/')).toBe('facebook.com/DulceValle');
    expect(textoDeContacto('facebook', 'Dulce Valle Postres')).toBe('Dulce Valle Postres');
    expect(textoDeContacto('web', 'https://dulcevalle.pe/')).toBe('dulcevalle.pe');
    expect(textoDeContacto('whatsapp', '  999   888 777 ')).toBe('999 888 777');
    expect(textoDeContacto('instagram', '   ')).toBe('');
  });

  it('ordena con WhatsApp primero y deja fuera lo vacío', () => {
    const lineas = lineasDeContacto({ web: 'dulcevalle.pe', instagram: 'dulcevalle', whatsapp: '999 888 777', tiktok: '' });
    expect(lineas.map((l) => l.red)).toEqual(['whatsapp', 'instagram', 'web']);
    expect(contactoEnUnaLinea(lineas)).toBe('WhatsApp 999 888 777 · @dulcevalle · dulcevalle.pe');
    expect(contactoEnUnaLinea(lineas, 2)).toBe('WhatsApp 999 888 777 · @dulcevalle');
    expect(lineasDeContacto(null)).toEqual([]);
  });

  it('el catálogo exportable y el PDF llevan los contactos', async () => {
    const datos = catalogoDemo();
    const catalogo = armarCatalogoExportable({
      ...datos,
      negocio: { ...datos.negocio, redes_sociales: { whatsapp: '999 888 777', instagram: '@dulcevalle' } },
      pies: null,
    });
    expect(catalogo.negocio.contacto.map((l) => l.texto)).toEqual(['999 888 777', '@dulcevalle']);
    for (const estilo of ['editorial', 'vitrina', 'tecnico', 'cercano'] as const) {
      const bytes = await construirPdf({ ...catalogo, marca: { ...catalogo.marca, presentacion: { ...catalogo.marca.presentacion, estilo } } });
      expect(bytes.byteLength).toBeGreaterThan(1000);
    }
  });
});
