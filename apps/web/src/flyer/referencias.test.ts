import { describe, expect, it } from 'vitest';
import { RecetaDeFlyer } from '@crearticulo/agents';
import { armarDiseno, MEDIDA_DE_FLYER, type CapaForma, type CapaTexto, type DatosDelFlyer } from './diseno.ts';
import { disenoDesdeReceta, familiaDelRubro, firmaDeReceta, leerReceta, recetaDesdeDiseno, REFERENCIAS, referenciasDelRubro, type Receta } from './referencias.ts';

const datos: DatosDelFlyer = {
  negocio: { nombre: 'Grupo Tecno', frase: 'Tecnología al mejor precio', moneda: 'PEN', tieneLogo: true },
  marca: {
    paleta: [
      { hex: '#F28C1B', rol: 'primario', nombre: 'Naranja' },
      { hex: '#FFD23F', rol: 'acento', nombre: 'Amarillo' },
      { hex: '#FFFFFF', rol: 'fondo', nombre: 'Blanco' },
      { hex: '#1C1917', rol: 'texto', nombre: 'Carbón' },
    ],
    tipografias: { titulos: 'Montserrat', cuerpo: 'Montserrat' },
  },
  producto: { nombre: 'Placa madre A88', precio: 155, caracteristicas: ['Socket FM2+', '2 ranuras DDR3'] },
  contacto: { whatsapp: '924 215 320', instagram: '@grupotecno', direccion: 'Jr. Alfonso Ugarte 493' },
};

const textos = (capas: { tipo: string }[]) => capas.filter((c): c is CapaTexto => c.tipo === 'texto');
const formas = (capas: { tipo: string }[]) => capas.filter((c): c is CapaForma => c.tipo === 'forma');

const oferta: Receta = {
  plantilla: 'columna',
  fondo: { tono: 'oscuro', estilo: 'degradado' },
  posiciones: {
    titulo: { x: 0.06, y: 0.07, ancho: 0.6, alto: 0.16 },
    producto: { x: 0.42, y: 0.26, ancho: 0.54, alto: 0.5 },
    precio: { x: 0.9, y: 0.6, ancho: 0.34, alto: 0.15 },
  },
  decoraciones: [{ figura: 'diagonal', x: 0, y: 0.82, ancho: 1, alto: 0.18 }],
  precio: 'estallido',
  letras: { titulo: 'condensada', mayusculas: true },
};

describe('referencias de diseño por rubro', () => {
  it('reconoce el rubro por sus palabras, con o sin tildes', () => {
    expect(familiaDelRubro('Venta de computadoras y accesorios')).toBe('tecnologia');
    expect(familiaDelRubro('Cevichería')).toBe('comida');
    expect(familiaDelRubro('Pastelería y postres')).toBe('reposteria');
    expect(familiaDelRubro('Salón de belleza')).toBe('belleza');
    expect(familiaDelRubro(null, 'Polo de algodón')).toBe('moda');
    expect(familiaDelRubro('Algo distinto')).toBe('general');
  });

  it('ofrece primero las referencias del rubro y completa con las demás', () => {
    const comida = referenciasDelRubro('comida');
    expect(comida).toHaveLength(4);
    expect(comida[0]!.id).toBe(REFERENCIAS.find((r) => r.para.includes('comida'))!.id);
    expect(new Set(comida.map((r) => r.id)).size).toBe(4);
  });

  it('cada referencia propia es una receta válida y arma un flyer en las tres medidas', () => {
    for (const r of REFERENCIAS) {
      expect(RecetaDeFlyer.safeParse({ ...r.receta, descripcion: r.detalle }).success, r.id).toBe(true);
      for (const formato of ['post', 'ficha', 'historia'] as const) {
        const { diseno } = disenoDesdeReceta(r.receta, formato, datos, { conFondo: true });
        expect(diseno.formato).toBe(formato);
        expect(diseno.capas[0]!.tipo).toBe('fondo');
        expect(textos(diseno.capas).find((t) => t.rol === 'titulo')?.texto).toBe('Placa madre A88');
      }
    }
  });
});

describe('flyer desde una receta', () => {
  it('usa los colores de la marca, no los de la referencia', () => {
    const { diseno } = disenoDesdeReceta(oferta, 'post', datos, { conFondo: true });
    const fondo = diseno.capas.find((c) => c.tipo === 'fondo')!;
    expect(fondo.tipo === 'fondo' && fondo.estilo).toBe('degradado');
    const franja = formas(diseno.capas).find((f) => f.figura === 'diagonal')!;
    expect(['#FFD23F', '#F28C1B', '#FFFFFF']).toContain(franja.color.toUpperCase());
  });

  it('pone el precio en una estrella que queda entera dentro del flyer', () => {
    const { diseno } = disenoDesdeReceta(oferta, 'post', datos, { conFondo: true });
    const { ancho: W } = MEDIDA_DE_FLYER.post;
    const estrella = formas(diseno.capas).find((f) => f.nombre === 'Estrella del precio')!;
    expect(estrella.figura).toBe('estallido');
    expect(estrella.x).toBeGreaterThanOrEqual(0);
    expect(estrella.x + estrella.ancho).toBeLessThanOrEqual(W);
    const precio = textos(diseno.capas).find((t) => t.rol === 'precio')!;
    expect(precio.pastilla).toBeNull();
    // La estrella va debajo del precio.
    expect(diseno.capas.indexOf(estrella)).toBeLessThan(diseno.capas.indexOf(precio));
  });

  it('pone el título donde lo tiene la referencia y en mayúsculas si ella las usa', () => {
    const { diseno } = disenoDesdeReceta(oferta, 'post', datos, { conFondo: true });
    const titulo = textos(diseno.capas).find((t) => t.rol === 'titulo')!;
    expect(titulo.x).toBe(Math.round(0.06 * 1080));
    expect(titulo.y).toBe(Math.round(0.07 * 1080));
    expect(titulo.mayusculas).toBe(true);
  });

  it('en una historia lleva todo a la parte que se ve', () => {
    const { diseno } = disenoDesdeReceta(oferta, 'historia', datos, { conFondo: true });
    const titulo = textos(diseno.capas).find((t) => t.rol === 'titulo')!;
    expect(titulo.y).toBeGreaterThanOrEqual(1920 * 0.14);
  });

  it('deja la fuente de la marca y sugiere parecidas si la referencia usa otra', () => {
    const { diseno, notas } = disenoDesdeReceta(oferta, 'post', datos, { conFondo: true });
    expect(textos(diseno.capas).find((t) => t.rol === 'titulo')!.fuente).toBe('Montserrat');
    expect(notas.join(' ')).toMatch(/Bebas Neue/);
    const conBebas: DatosDelFlyer = { ...datos, marca: { ...datos.marca, tipografias: { titulos: 'Bebas Neue', cuerpo: 'Montserrat' } } };
    expect(disenoDesdeReceta(oferta, 'post', conBebas).notas).toEqual([]);
  });

  it('los textos sueltos se leen sobre un fondo oscuro', () => {
    const { diseno } = disenoDesdeReceta({ ...oferta, precio: 'texto' }, 'post', datos, { conFondo: true });
    const titulo = textos(diseno.capas).find((t) => t.rol === 'titulo')!;
    expect(titulo.color.toUpperCase()).not.toBe('#1C1917');
  });
});

describe('la maqueta de un diseño', () => {
  it('describe el diseño como receta, sin textos, fotos ni colores del negocio', () => {
    const { diseno } = disenoDesdeReceta(oferta, 'post', datos, { conFondo: false });
    const maqueta = recetaDesdeDiseno(diseno);
    expect(maqueta).not.toBeNull();
    expect(RecetaDeFlyer.omit({ descripcion: true }).safeParse(maqueta).success).toBe(true);
    expect(maqueta!.plantilla).toBe('columna');
    expect(maqueta!.fondo).toEqual({ tono: 'oscuro', estilo: 'degradado' });
    expect(maqueta!.precio).toBe('estallido');
    expect(maqueta!.decoraciones.map((d) => d.figura)).toEqual(['diagonal']);
    const texto = JSON.stringify(maqueta);
    for (const dato of ['Placa', 'Grupo Tecno', '924', '#', 'Ugarte', 'http']) expect(texto).not.toContain(dato);
  });

  it('una plantilla que no es de referencia (perfil, catálogo) sale como vitrina', () => {
    const maqueta = recetaDesdeDiseno(armarDiseno('perfil', 'post', datos));
    expect(maqueta?.plantilla).toBe('vitrina');
  });

  it('al volver a armarla, el título y el producto quedan en el mismo lugar', () => {
    const { diseno } = disenoDesdeReceta(oferta, 'post', datos, { conFondo: false });
    const maqueta = recetaDesdeDiseno(diseno)!;
    expect(maqueta.posiciones.producto).toEqual(oferta.posiciones.producto);
    expect(maqueta.posiciones.titulo?.x).toBe(oferta.posiciones.titulo!.x);
    expect(maqueta.posiciones.titulo?.y).toBe(oferta.posiciones.titulo!.y);
  });

  it('lee una receta de afuera y descarta la que no sirve', () => {
    expect(leerReceta(oferta)).toEqual(oferta);
    expect(leerReceta({ plantilla: 'otra' })).toBeNull();
    expect(firmaDeReceta({ ...oferta, descripcion: 'x' })).toBe(firmaDeReceta(oferta));
  });
});
