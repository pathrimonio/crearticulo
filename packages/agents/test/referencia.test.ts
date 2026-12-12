import { describe, expect, it } from 'vitest';
import { INSTRUCCIONES_DE_REFERENCIA, leerReferencia, PedidoDeReferencia, RecetaDeFlyer, type ClienteModelo } from '../src/index.ts';

const imagen = { mime: 'image/jpeg', base64: 'AAAA' };
const receta = {
  plantilla: 'columna',
  fondo: { tono: 'oscuro', estilo: 'degradado' },
  posiciones: { titulo: { x: 0.06, y: 0.07, ancho: 0.6, alto: 0.16 }, precio: { x: 0.06, y: 0.6, ancho: 0.34, alto: 0.15 } },
  decoraciones: [{ figura: 'estallido', x: 0.6, y: 0.6, ancho: 0.3, alto: 0.3 }],
  precio: 'estallido',
  letras: { titulo: 'condensada', mayusculas: true },
  descripcion: 'Fondo oscuro con el precio en una estrella.',
};

function cliente(respuestas: string[]): ClienteModelo & { pedidos: { mensaje: string; imagenes?: unknown[] }[] } {
  const pedidos: { mensaje: string; imagenes?: unknown[] }[] = [];
  return {
    pedidos,
    async completar(p) {
      pedidos.push(p);
      return respuestas.shift() ?? '';
    },
  };
}

describe('imagen de referencia para el flyer', () => {
  it('lee la receta de la referencia y le manda la imagen al modelo', async () => {
    const c = cliente(['```json\n' + JSON.stringify(receta) + '\n```']);
    const { receta: leida, llamadas } = await leerReferencia(c, imagen);
    expect(llamadas).toBe(1);
    expect(leida.plantilla).toBe('columna');
    expect(leida.precio).toBe('estallido');
    expect(c.pedidos[0]!.imagenes).toEqual([imagen]);
  });

  it('pide una vez más si la respuesta no sirve, y luego se rinde', async () => {
    const c = cliente(['no es json', JSON.stringify(receta)]);
    expect((await leerReferencia(c, imagen)).llamadas).toBe(2);
    await expect(leerReferencia(cliente(['nada', '{"plantilla":"otra"}']), imagen)).rejects.toThrow(/formato esperado/);
  });

  it('completa lo que el modelo no dice y rechaza lo que no existe', () => {
    const minima = RecetaDeFlyer.parse({ plantilla: 'vitrina', fondo: { tono: 'claro', estilo: 'solido' }, descripcion: 'Simple.' });
    expect(minima.posiciones).toEqual({});
    expect(minima.decoraciones).toEqual([]);
    expect(minima.precio).toBe('pastilla');
    expect(minima.letras).toEqual({ titulo: 'gruesa', mayusculas: true });
    expect(RecetaDeFlyer.safeParse({ ...receta, decoraciones: [{ figura: 'logo-ajeno', x: 0, y: 0, ancho: 0.5, alto: 0.5 }] }).success).toBe(false);
    expect(RecetaDeFlyer.safeParse({ ...receta, posiciones: { titulo: { x: 1.4, y: 0, ancho: 0.5, alto: 0.5 } } }).success).toBe(false);
  });

  it('pide no copiar textos, logos ni marcas', () => {
    expect(INSTRUCCIONES_DE_REFERENCIA).toMatch(/No copies textos, logos/);
  });

  it('acepta solo imágenes livianas de los formatos de siempre', () => {
    const base64 = 'A'.repeat(200);
    const negocio_id = '00000000-0000-4000-8000-000000000001';
    expect(PedidoDeReferencia.safeParse({ negocio_id, imagen: { mime: 'image/jpeg', base64 } }).success).toBe(true);
    expect(PedidoDeReferencia.safeParse({ negocio_id, imagen: { mime: 'image/gif', base64 } }).success).toBe(false);
    expect(PedidoDeReferencia.safeParse({ negocio_id, imagen: { mime: 'image/png', base64: 'A'.repeat(2_900_000) } }).success).toBe(false);
  });
});
