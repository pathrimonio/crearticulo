import { describe, expect, it } from 'vitest';
import { AltaNegocio, validarFoto, FOTO_TAMANO_MAXIMO } from '../src/index.ts';
import { demo } from './datos.ts';

describe('HU01: alta de negocio y productos', () => {
  it('acepta el negocio de demo con 10 productos y pone PEN por defecto', () => {
    const alta = AltaNegocio.parse({ ...demo, negocio: { ...demo.negocio, moneda: undefined } });
    expect(alta.productos).toHaveLength(10);
    expect(alta.negocio.moneda).toBe('PEN');
  });

  it('pide nombre, frase y rubro', () => {
    const resultado = AltaNegocio.safeParse({
      negocio: { nombre: 'Dulce Pacha', frase: '   ', rubro: '' },
      productos: [{ nombre: 'Torta' }],
    });
    expect(resultado.success).toBe(false);
    const mensajes = resultado.error!.issues.map((i) => i.message);
    expect(mensajes).toContain('Falta la frase del negocio');
    expect(mensajes).toContain('Falta el rubro');
  });

  it('pide al menos 1 producto con nombre, y el precio es opcional', () => {
    const sinProductos = AltaNegocio.safeParse({ negocio: demo.negocio, productos: [] });
    expect(sinProductos.success).toBe(false);
    expect(sinProductos.error!.issues[0]!.message).toBe('Agrega al menos un producto o servicio');

    const sinPrecio = AltaNegocio.safeParse({ negocio: demo.negocio, productos: [{ nombre: 'Torta' }] });
    expect(sinPrecio.success).toBe(true);
  });

  it('rechaza precios negativos', () => {
    const resultado = AltaNegocio.safeParse({ negocio: demo.negocio, productos: [{ nombre: 'Torta', precio: -1 }] });
    expect(resultado.success).toBe(false);
  });

  it('guarda el branding previo si el dueño lo trae', () => {
    const alta = AltaNegocio.parse({
      negocio: { ...demo.negocio, branding_previo: { colores: ['#8C3B2E'], notas: 'Mi logo es una cuchara' } },
      productos: demo.productos,
    });
    expect(alta.negocio.branding_previo?.colores).toEqual(['#8C3B2E']);
  });
});

describe('HU01: fotos JPG, PNG y HEIC de hasta 10 MB', () => {
  it('acepta JPG, PNG y HEIC', () => {
    expect(validarFoto({ name: 'torta.jpg', type: 'image/jpeg', size: 2_000_000 })).toBeNull();
    expect(validarFoto({ name: 'pie.PNG', type: 'image/png', size: 500_000 })).toBeNull();
    expect(validarFoto({ name: 'IMG_0001.HEIC', type: 'image/heic', size: 3_000_000 })).toBeNull();
  });

  it('acepta HEIC aunque el navegador no diga el tipo', () => {
    expect(validarFoto({ name: 'IMG_0002.heic', type: '', size: 3_000_000 })).toBeNull();
  });

  it('rechaza otros formatos y archivos de más de 10 MB', () => {
    expect(validarFoto({ name: 'anim.gif', type: 'image/gif', size: 1000 })).toMatch(/JPG, PNG o HEIC/);
    expect(validarFoto({ name: 'grande.jpg', type: 'image/jpeg', size: FOTO_TAMANO_MAXIMO + 1 })).toMatch(/10 MB/);
    expect(validarFoto({ name: 'vacia.jpg', type: 'image/jpeg', size: 0 })).toMatch(/vacío/);
  });
});
