import { describe, expect, it } from 'vitest';
import {
  clienteGrabado,
  coloresDominantes,
  construirEntradaEstratega,
  contraste,
  NegocioEntrada,
  nombreDeColor,
  paletaConColores,
  proponerMarca,
  PropuestaMarca,
  sePuedeQuitarColor,
} from '../src/index.ts';
import { demo, respuestas, texto } from './datos.ts';

/** Píxeles RGBA de una imagen hecha de bloques de color, en la proporción pedida. */
function imagen(bloques: [[number, number, number, number], number][]): Uint8ClampedArray {
  const total = bloques.reduce((s, [, n]) => s + n, 0);
  const pixeles = new Uint8ClampedArray(total * 4);
  let i = 0;
  for (const [color, n] of bloques) {
    for (let k = 0; k < n; k += 1) {
      pixeles.set(color, i);
      i += 4;
    }
  }
  return pixeles;
}

describe('Colores del logo', () => {
  it('saca los colores que más se ven, sin el blanco del fondo ni lo transparente', () => {
    const logo = imagen([
      [[255, 255, 255, 255], 500], // fondo blanco
      [[0, 0, 0, 0], 300], // transparente
      [[200, 40, 30, 255], 300], // rojo
      [[20, 60, 140, 255], 150], // azul
      [[205, 45, 35, 255], 40], // borde suavizado del rojo
      [[90, 200, 90, 255], 5], // un punto verde que no cuenta
    ]);
    const colores = coloresDominantes(logo);
    expect(colores).toHaveLength(2);
    expect(colores[0]).toMatch(/^#C[89A-F]/);
    expect(nombreDeColor(colores[0]!)).toBe('Rojo');
    expect(nombreDeColor(colores[1]!)).toBe('Azul');
  });

  it('una imagen vacía o toda transparente no da colores', () => {
    expect(coloresDominantes(new Uint8ClampedArray(0))).toEqual([]);
    expect(coloresDominantes(imagen([[[10, 10, 10, 0], 10]]))).toEqual([]);
  });

  it('nombra los colores en español', () => {
    expect(nombreDeColor('#000000')).toBe('Negro');
    expect(nombreDeColor('#FFFFFF')).toBe('Blanco');
    expect(nombreDeColor('#172554')).toBe('Azul oscuro');
    expect(nombreDeColor('#F59E0B')).toBe('Naranja');
    expect(nombreDeColor('#7C4A1E')).toBe('Marrón');
  });
});

describe('La paleta con los colores del dueño', () => {
  const propuesta = PropuestaMarca.parse(respuestas.v1);

  it('el primer color del logo es el primario y el segundo el acento, y la paleta sigue siendo válida', () => {
    const conLogo = paletaConColores(propuesta, ['#C0392B', '#1F4E79']);
    expect(PropuestaMarca.safeParse(conLogo).success).toBe(true);
    expect(conLogo.paleta.find((c) => c.rol === 'primario')?.hex).toBe('#C0392B');
    expect(conLogo.paleta.find((c) => c.rol === 'acento')?.hex).toBe('#1F4E79');
    const fondo = conLogo.paleta.find((c) => c.rol === 'fondo')!.hex;
    const textoHex = conLogo.paleta.find((c) => c.rol === 'texto')!.hex;
    expect(contraste(textoHex, fondo)).toBeGreaterThanOrEqual(4.5);
  });

  it('un negro del logo pasa a ser el color del texto', () => {
    const conLogo = paletaConColores(propuesta, ['#0B0B0B', '#E67E22']);
    expect(conLogo.paleta.find((c) => c.rol === 'texto')?.hex).toBe('#0B0B0B');
    expect(conLogo.paleta.find((c) => c.rol === 'primario')?.hex).toBe('#E67E22');
  });

  it('sin colores, la propuesta queda igual', () => {
    expect(paletaConColores(propuesta, [])).toBe(propuesta);
  });

  it('el primario, el fondo y el texto no se quitan, y la paleta no baja de 4 colores', () => {
    const paleta = [
      { rol: 'primario' as const }, { rol: 'acento' as const }, { rol: 'secundario' as const },
      { rol: 'fondo' as const }, { rol: 'texto' as const },
    ];
    expect(sePuedeQuitarColor(paleta, 0)).toBe(false);
    expect(sePuedeQuitarColor(paleta, 1)).toBe(true);
    expect(sePuedeQuitarColor(paleta, 3)).toBe(false);
    expect(sePuedeQuitarColor(paleta.slice(1), 0)).toBe(false);
  });

  it('la primera propuesta del Estratega sale con los colores del logo; las siguientes no se tocan', async () => {
    const conLogo = NegocioEntrada.parse({ ...demo.negocio, branding_previo: { colores: ['#C0392B', '#1F4E79'] } });
    const primera = await proponerMarca(construirEntradaEstratega(conLogo, demo.productos), clienteGrabado([texto(respuestas.v1)]));
    expect(primera.propuesta.paleta.find((c) => c.rol === 'primario')?.hex).toBe('#C0392B');

    const sinLogo = NegocioEntrada.parse(demo.negocio);
    const normal = await proponerMarca(construirEntradaEstratega(sinLogo, demo.productos), clienteGrabado([texto(respuestas.v1)]));
    expect(normal.propuesta.paleta).toEqual(PropuestaMarca.parse(respuestas.v1).paleta);
  });
});
