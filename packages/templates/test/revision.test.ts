import { describe, expect, it } from 'vitest';
import { armarCatalogoExportable, hojasDelCatalogo, leerCifra, preciosEscritos, revisarCatalogo, todosLosProductos } from '../src/descargas.ts';
import { catalogoDemo } from '../../agents/test/datos.ts';

function catalogo(cambiar: (datos: ReturnType<typeof catalogoDemo>) => void = () => undefined) {
  const datos = catalogoDemo();
  cambiar(datos);
  return armarCatalogoExportable({ ...datos, negocio: { ...datos.negocio, redes_sociales: { whatsapp: '999 888 777' } }, pies: null });
}

describe('US-CRE-16: el Revisor mira el catálogo antes de compartirlo', () => {
  it('lee precios escritos en soles, dólares y con separadores', () => {
    expect(leerCifra('35')).toBe(35);
    expect(leerCifra('35.90')).toBe(35.9);
    expect(leerCifra('1,250.50')).toBe(1250.5);
    expect(leerCifra('1.250,50')).toBe(1250.5);
    expect(leerCifra('1.250')).toBe(1250);
    expect(preciosEscritos('Desde S/ 30 o S/.45.50, en dólares US$ 12; pack de 6 unidades').map((p) => p.valor)).toEqual([30, 45.5, 12]);
  });

  it('un catálogo en orden solo deja notas, nada que revisar', () => {
    const observaciones = revisarCatalogo(catalogo());
    expect(observaciones.filter((o) => o.gravedad === 'revisar')).toEqual([]);
  });

  it('avisa cuando la descripción dice un precio distinto al de la ficha', () => {
    const exportable = catalogo((d) => {
      d.fichas[0] = { ...d.fichas[0]!, descripcion: `${d.fichas[0]!.descripcion} Hoy a solo S/ 9.90.` };
    });
    const primero = todosLosProductos(exportable).find((p) => p.id === 'p0')!;
    const observacion = revisarCatalogo(exportable).find((o) => o.tipo === 'precio_en_texto');
    expect(observacion).toMatchObject({ gravedad: 'revisar', producto_id: 'p0' });
    expect(observacion!.mensaje).toContain('S/ 9.90');
    expect(observacion!.mensaje).toContain(primero.precio_texto);
  });

  it('un precio escrito igual al de la ficha no es un problema', () => {
    const exportable = catalogo((d) => {
      const precio = d.productos[0]!.precio ?? 20;
      d.productos[0] = { ...d.productos[0]!, precio };
      d.fichas[0] = { ...d.fichas[0]!, descripcion: `Cuesta S/ ${precio.toFixed(2)}.` };
    });
    expect(revisarCatalogo(exportable).some((o) => o.tipo === 'precio_en_texto')).toBe(false);
  });

  it('avisa de nombres repetidos con precios distintos', () => {
    const exportable = catalogo((d) => {
      d.fichas[1] = { ...d.fichas[1]!, nombre: d.fichas[0]!.nombre.toUpperCase() };
      d.productos[0] = { ...d.productos[0]!, precio: 10 };
      d.productos[1] = { ...d.productos[1]!, precio: 12 };
    });
    expect(revisarCatalogo(exportable).find((o) => o.tipo === 'nombre_repetido')).toMatchObject({ gravedad: 'revisar' });
  });

  it('lista los datos por confirmar y las fotos ilustrativas, y si faltan contactos', () => {
    const datos = catalogoDemo();
    const sinContacto = armarCatalogoExportable({ ...datos, negocio: { ...datos.negocio, redes_sociales: null }, pies: null });
    const observaciones = revisarCatalogo(sinContacto, { porConfirmar: { p1: 2 }, ilustrativas: ['p2'] });
    expect(observaciones.find((o) => o.tipo === 'por_confirmar')).toMatchObject({ producto_id: 'p1', gravedad: 'revisar' });
    expect(observaciones.find((o) => o.tipo === 'por_confirmar')!.mensaje).toContain('2 datos');
    expect(observaciones.find((o) => o.tipo === 'imagen_ilustrativa')).toMatchObject({ producto_id: 'p2', gravedad: 'nota' });
    expect(observaciones.some((o) => o.tipo === 'sin_contacto')).toBe(true);
    // Lo que hay que revisar va primero.
    expect(observaciones[0]!.gravedad).toBe('revisar');
  });

  it('la hoja de cálculo lleva el mismo nombre y precio que el catálogo del PDF', () => {
    const exportable = catalogo();
    const [productos] = hojasDelCatalogo(exportable);
    const filas = productos!.filas.map((f) => [f[1], f[3]]);
    expect(filas).toEqual(todosLosProductos(exportable).map((p) => [p.nombre, p.precio]));
  });
});
