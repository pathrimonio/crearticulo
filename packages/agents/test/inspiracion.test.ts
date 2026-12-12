import { describe, expect, it } from 'vitest';
import {
  claveDeRubro,
  consultaDeInspiracion,
  COSTO_DE_INSPIRACION_USD,
  estructuraDeReceta,
  FLYERS_POR_BUSQUEDA,
  imagenesParaInspiracion,
  inspiracionVigente,
  leerInspiraciones,
  PedidoDeInspiracion,
  quedanInspiraciones,
  RecetaDeFlyer,
} from '../src/index.ts';

const receta = RecetaDeFlyer.parse({
  plantilla: 'vitrina',
  fondo: { tono: 'oscuro', estilo: 'radial' },
  posiciones: { titulo: { x: 0.1, y: 0.05, ancho: 0.8, alto: 0.12 } },
  decoraciones: [{ figura: 'circulo', x: 0.2, y: 0.2, ancho: 0.6, alto: 0.5 }],
  precio: 'estallido',
  letras: { titulo: 'condensada', mayusculas: true },
  descripcion: 'Tomé el fondo oscuro de Tienda Ejemplo.',
});

describe('inspiración de internet', () => {
  it('busca flyers del rubro y guarda por la clave del rubro, sin tildes', () => {
    expect(consultaDeInspiracion('  Repostería   fina ')).toBe('flyer publicitario Repostería fina diseño para redes sociales');
    expect(claveDeRubro(' Repostería  FINA ')).toBe('reposteria fina');
  });

  it('lee los primeros del ranking, una imagen por página y como mucho 4', () => {
    const imagenes = ['a', 'a', 'b', 'c', 'd', 'e'].map((p, i) => ({
      imagen_url: `https://${p}.pe/${i}.jpg`, pagina_url: `https://${p}.pe/flyer`, pagina_titulo: p, dominio: `${p}.pe`,
    }));
    const elegidas = imagenesParaInspiracion(imagenes);
    expect(elegidas).toHaveLength(FLYERS_POR_BUSQUEDA);
    expect(elegidas.map((i) => [i.dominio, i.posicion])).toEqual([['a.pe', 1], ['b.pe', 2], ['c.pe', 3], ['d.pe', 4]]);
    expect(elegidas[0]!.imagen_url).toBe('https://a.pe/0.jpg');
  });

  it('de cada flyer guarda solo la estructura: sin la descripción del modelo', () => {
    const estructura = estructuraDeReceta(receta);
    expect(estructura).not.toHaveProperty('descripcion');
    expect(JSON.stringify(estructura)).not.toContain('Tienda');
    expect(estructura.plantilla).toBe('vitrina');
  });

  it('descarta lo guardado que no sirve', () => {
    const buena = { receta: estructuraDeReceta(receta), dominio: 'ejemplo.pe', posicion: 1 };
    expect(leerInspiraciones([buena, { receta: { plantilla: 'otra' }, dominio: 'x.pe', posicion: 2 }, 'texto'])).toEqual([buena]);
    expect(leerInspiraciones(null)).toEqual([]);
  });

  it('lo guardado vale 30 días, y hay un tope de 3 búsquedas por día', () => {
    const ahora = new Date('2026-12-12T12:00:00Z');
    expect(inspiracionVigente('2026-11-20T12:00:00Z', ahora)).toBe(true);
    expect(inspiracionVigente('2026-11-01T12:00:00Z', ahora)).toBe(false);
    expect(inspiracionVigente('no es fecha', ahora)).toBe(false);
    expect(quedanInspiraciones(0)).toBe(3);
    expect(quedanInspiraciones(5)).toBe(0);
  });

  it('una búsqueda cuesta un crédito de Tavily y el pedido sin "buscar" no busca', () => {
    expect(COSTO_DE_INSPIRACION_USD).toBe(0.008);
    expect(PedidoDeInspiracion.parse({ negocio_id: '00000000-0000-4000-8000-000000000001' }).buscar).toBe(false);
  });
});
