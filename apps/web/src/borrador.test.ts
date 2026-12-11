import { describe, expect, it } from 'vitest';
import { AltaNegocio, describirErroresDelAlta } from '@crearticulo/agents';
import { borradorAAlta, borradorVacio, filaVacia, guardarBorrador, leerBorrador, leerPrecio } from './borrador.ts';

function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('HU01: borrador del formulario', () => {
  it('lo que se guarda se recupera igual', () => {
    const almacen = almacenEnMemoria();
    const borrador = { ...borradorVacio(), nombre: 'Dulce Pacha', productos: [{ ...filaVacia('producto'), nombre: 'Pie de manzana', precio: '48' }] };
    guardarBorrador(almacen, borrador);
    expect(leerBorrador(almacen)).toEqual(borrador);
  });

  it('si el borrador está dañado, empieza vacío', () => {
    const almacen = almacenEnMemoria();
    almacen.setItem('crearticulo:borrador-alta', '{no es json');
    expect(leerBorrador(almacen)).toEqual(borradorVacio());
  });

  it('convierte precios con coma y deja fuera las filas vacías', () => {
    const alta = borradorAAlta({
      ...borradorVacio(),
      nombre: 'Dulce Pacha', frase: 'Postres caseros', rubro: 'Repostería',
      productos: [
        { ...filaVacia('producto'), nombre: 'Pie', precio: '48,50' },
        { ...filaVacia('producto'), nombre: '', precio: '' },
        { ...filaVacia('servicio'), nombre: 'Mesa de postres', precio: '' },
      ],
    });
    const validado = AltaNegocio.parse(alta);
    expect(validado.productos).toEqual([
      { tipo: 'producto', nombre: 'Pie', precio: 48.5, es_comercial: false },
      { tipo: 'servicio', nombre: 'Mesa de postres', precio: null, es_comercial: false },
    ]);
    expect(validado.negocio.branding_previo).toBeUndefined();
  });

  it('incluye el branding previo solo si el dueño lo llenó', () => {
    const alta = borradorAAlta({ ...borradorVacio(), nombre: 'a', frase: 'b', rubro: 'c', colores: ['#8C3B2E'], productos: [{ ...filaVacia('producto'), nombre: 'x', precio: '' }] });
    expect(AltaNegocio.parse(alta).negocio.branding_previo?.colores).toEqual(['#8C3B2E']);
  });
});

describe('Precios y errores del alta en español', () => {
  it('lee los precios como los escribe la gente', () => {
    expect(leerPrecio('75')).toBe(75);
    expect(leerPrecio(' 75,50 ')).toBe(75.5);
    expect(leerPrecio('S/ 75')).toBe(75);
    expect(leerPrecio('S/. 1,250.00')).toBe(1250);
    expect(leerPrecio('1.250,00')).toBe(1250);
    expect(leerPrecio('1,250')).toBe(1250);
    expect(leerPrecio('30 soles')).toBe(30);
    expect(leerPrecio('')).toBeNull();
    expect(leerPrecio('   ')).toBeNull();
    expect(Number.isNaN(leerPrecio('a consultar'))).toBe(true);
  });

  it('un borrador viejo sin tipo se lee como producto', () => {
    const almacen = almacenEnMemoria();
    almacen.setItem('crearticulo:borrador-alta', JSON.stringify({ nombre: 'x', productos: [{ nombre: 'Pie', precio: '5' }] }));
    expect(leerBorrador(almacen).productos).toEqual([{ ...filaVacia('producto'), nombre: 'Pie', precio: '5' }]);
  });

  it('un precio que no es número da un mensaje claro en español, con la fila', () => {
    const alta = borradorAAlta({
      ...borradorVacio(),
      nombre: 'Uñas Carla', frase: 'Manicure a domicilio', rubro: 'Belleza',
      productos: [
        { ...filaVacia('producto'), nombre: 'Esmalte', precio: '30' },
        { ...filaVacia('servicio'), nombre: 'Manicure', precio: 'a consultar' },
      ],
    });
    const lectura = AltaNegocio.safeParse(alta);
    expect(lectura.success).toBe(false);
    const mensajes = describirErroresDelAlta(lectura.error!, alta.productos);
    expect(mensajes).toEqual([
      'Servicio 2 (Manicure), precio: Escribe el precio solo con números, por ejemplo 25.50, o déjalo vacío',
    ]);
    expect(mensajes.join(' ')).not.toMatch(/expected|received|nan/i);
  });

  it('los datos que faltan se piden en español y sin rutas técnicas', () => {
    const alta = borradorAAlta(borradorVacio());
    const lectura = AltaNegocio.safeParse(alta);
    const mensajes = describirErroresDelAlta(lectura.error!, alta.productos);
    expect(mensajes).toEqual([
      'Falta el nombre del negocio',
      'Falta la frase del negocio',
      'Falta el rubro',
      'Agrega al menos un producto o servicio',
    ]);
  });

  it('un texto demasiado largo dice dónde y cuánto admite', () => {
    const alta = borradorAAlta({
      ...borradorVacio(),
      nombre: 'a', frase: 'b', rubro: 'c',
      productos: [{ ...filaVacia('producto'), nombre: 'x'.repeat(81), precio: '' }],
    });
    const lectura = AltaNegocio.safeParse(alta);
    expect(describirErroresDelAlta(lectura.error!, alta.productos)).toEqual([
      `Producto 1 (${'x'.repeat(81)}): El nombre del producto o servicio admite hasta 80 caracteres`,
    ]);
  });
});

describe('US-CRE-21: descripción y productos de marca comercial', () => {
  const base = { ...borradorVacio(), nombre: 'Tecno Ana', frase: 'Celulares y accesorios', rubro: 'Tecnología' };

  it('la descripción del dueño va a notas_dueno y una fila con solo descripción no se pierde', () => {
    const alta = borradorAAlta({
      ...base,
      productos: [{ ...filaVacia('producto'), nombre: 'Funda', descripcion: '  Silicona, varios colores  ' }],
    });
    expect(AltaNegocio.parse(alta).productos[0]).toMatchObject({ notas_dueno: 'Silicona, varios colores', es_comercial: false });
    const soloDescripcion = borradorAAlta({ ...base, productos: [{ ...filaVacia('producto'), descripcion: 'algo' }] });
    expect(soloDescripcion.productos).toHaveLength(1);
  });

  it('un producto comercial lleva su marca, modelo y enlace; si se desmarca, no se mandan', () => {
    const fila = {
      ...filaVacia('producto'), nombre: 'Celular', es_comercial: true,
      marca_modelo: 'Samsung Galaxy A15', enlace_oficial: 'https://www.samsung.com/pe/a15/',
    };
    expect(AltaNegocio.parse(borradorAAlta({ ...base, productos: [fila] })).productos[0]).toMatchObject({
      es_comercial: true, marca_modelo: 'Samsung Galaxy A15', enlace_oficial: 'https://www.samsung.com/pe/a15/',
    });
    const desmarcado = AltaNegocio.parse(borradorAAlta({ ...base, productos: [{ ...fila, es_comercial: false }] })).productos[0];
    expect(desmarcado).toMatchObject({ es_comercial: false });
    expect(desmarcado?.marca_modelo).toBeUndefined();
    expect(desmarcado?.enlace_oficial).toBeUndefined();
  });

  it('un servicio nunca sale como comercial', () => {
    const alta = borradorAAlta({ ...base, productos: [{ ...filaVacia('servicio'), nombre: 'Reparación', es_comercial: true }] });
    expect(AltaNegocio.parse(alta).productos[0]?.es_comercial).toBe(false);
  });

  it('un enlace sin https da un mensaje en español con la fila y el campo', () => {
    const alta = borradorAAlta({
      ...base,
      productos: [{ ...filaVacia('producto'), nombre: 'Celular', es_comercial: true, enlace_oficial: 'http://marca.com/a15' }],
    });
    const lectura = AltaNegocio.safeParse(alta);
    expect(describirErroresDelAlta(lectura.error!, alta.productos)).toEqual([
      'Producto 1 (Celular), enlace de la marca: El enlace debe empezar con https://',
    ]);
  });

  it('un borrador viejo sin los campos nuevos se lee con valores vacíos', () => {
    const almacen = almacenEnMemoria();
    almacen.setItem('crearticulo:borrador-alta', JSON.stringify({ productos: [{ tipo: 'servicio', nombre: 'x', precio: '', es_comercial: true }] }));
    expect(leerBorrador(almacen).productos[0]).toEqual({ ...filaVacia('servicio'), nombre: 'x' });
  });
});
