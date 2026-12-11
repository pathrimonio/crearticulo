import { describe, expect, it } from 'vitest';
import {
  aBase64,
  clienteGrabado,
  Composicion,
  composicionOriginal,
  construirEntradaDisenador,
  disenarPieza,
  ErrorDeAgente,
  piezasPorDecidir,
  piezasVigentes,
  PropuestaDeImagen,
  REINTENTOS_DE_IMAGEN,
  AVISO_SIN_CAMBIO_VISIBLE,
  seNotaElCambio,
  tipoDeImagen,
  type ClienteModelo,
} from '../src/index.ts';
import { demo, grabadas, respuestas, texto } from './datos.ts';

const imagen = { mime: 'image/jpeg', base64: 'AAAA' };
const entradaDe = (indice: number, feedback?: string) => construirEntradaDisenador({
  negocio: demo.negocio,
  marca: respuestas.v1,
  producto: demo.productos[indice]!,
  feedback,
});

describe('HU07: el Diseñador propone cómo mostrar cada foto', () => {
  it('cada composición grabada cumple el formato y usa un fondo de la marca', () => {
    expect(grabadas.disenador.piezas).toHaveLength(demo.productos.length);
    const roles = new Set(respuestas.v1.paleta.map((c) => c.rol));
    for (const pieza of [...grabadas.disenador.piezas, grabadas.disenador.rehecha]) {
      const lectura = PropuestaDeImagen.safeParse(pieza);
      expect(lectura.success).toBe(true);
      expect(roles.has(lectura.data!.fondo)).toBe(true);
    }
  });

  it('manda la foto al modelo y devuelve la composición del agente', async () => {
    const cliente = clienteGrabado([texto(grabadas.disenador.piezas[0])]);
    const completar = cliente.completar.bind(cliente);
    const vistas: unknown[] = [];
    cliente.completar = async (p) => { vistas.push(p.imagenes); return completar(p); };
    const { composicion, llamadas } = await disenarPieza(entradaDe(0), imagen, cliente);
    expect(composicion.origen).toBe('agente');
    expect(composicion.encuadre.zoom).toBe(1.3);
    expect(llamadas).toBe(1);
    expect(vistas).toEqual([[imagen]]);
    expect(cliente.peticiones[0]!.mensaje).toContain('Torta de chocolate con fudge');
    expect(cliente.peticiones[0]!.mensaje).toContain('primario #');
  });

  it('el nombre y el precio no van en la imagen: el texto lo pone la plantilla', async () => {
    const cliente = clienteGrabado([texto(grabadas.disenador.piezas[0])]);
    const { composicion } = await disenarPieza(entradaDe(0), imagen, cliente);
    expect(Object.keys(composicion)).not.toContain('texto');
    expect(cliente.peticiones[0]!.sistema).toContain('No dibujas ni generas una imagen nueva');
  });

  it('recorta valores fuera de rango en lugar de fallar', () => {
    const lectura = PropuestaDeImagen.parse({
      ...grabadas.disenador.piezas[0],
      encuadre: { centro_x: 1.4, centro_y: -0.2, zoom: 9 },
      ajustes: { brillo: 3, contraste: 0.1, saturacion: 1, calidez: 2 },
    });
    expect(lectura.encuadre).toEqual({ centro_x: 1, centro_y: 0, zoom: 3 });
    expect(lectura.ajustes).toEqual({ brillo: 1.4, contraste: 0.7, saturacion: 1, calidez: 0.3 });
  });

  it('un fondo que no está en la paleta se corrige en el reintento', async () => {
    const malo = { ...grabadas.disenador.piezas[0], fondo: 'apoyo' };
    const cliente = clienteGrabado([texto(malo), texto(grabadas.disenador.piezas[0])]);
    const { composicion, llamadas } = await disenarPieza(entradaDe(0), imagen, cliente);
    expect(composicion.origen).toBe('agente');
    expect(llamadas).toBe(2);
    expect(cliente.peticiones[1]!.mensaje).toContain('El fondo debe ser uno de estos roles');
  });

  it(`HU07 criterio 3: si el modelo falla ${REINTENTOS_DE_IMAGEN + 1} veces, usa la foto original`, async () => {
    let llamadas = 0;
    const cliente: ClienteModelo = { async completar() { llamadas += 1; throw new Error('sin servicio'); } };
    const resultado = await disenarPieza(entradaDe(0), imagen, cliente);
    expect(llamadas).toBe(REINTENTOS_DE_IMAGEN + 1);
    expect(resultado.composicion.origen).toBe('respaldo');
    expect(resultado.composicion.encuadre).toEqual({ centro_x: 0.5, centro_y: 0.5, zoom: 1 });
    expect(resultado.composicion.ajustes).toEqual({ brillo: 1, contraste: 1, saturacion: 1, calidez: 0 });
    expect(resultado.error).toBe('sin servicio');
  });

  it('respuestas que nunca son JSON también terminan en la foto original', async () => {
    const resultado = await disenarPieza(entradaDe(0), imagen, clienteGrabado(['no es json']));
    expect(resultado.composicion.origen).toBe('respaldo');
    expect(resultado.llamadas).toBe(REINTENTOS_DE_IMAGEN + 1);
  });

  it('un producto sin foto no llama al modelo y usa los colores de la marca', async () => {
    const cliente = clienteGrabado([]);
    const { composicion, llamadas } = await disenarPieza(entradaDe(9), null, cliente);
    expect(composicion.origen).toBe('sin_foto');
    expect(llamadas).toBe(0);
    expect(cliente.peticiones).toHaveLength(0);
  });

  it('HU09: lo que pidió el dueño llega al modelo', async () => {
    const cliente = clienteGrabado([texto(grabadas.disenador.rehecha)]);
    await disenarPieza(entradaDe(0, 'Que se vea la torta entera'), imagen, cliente);
    expect(cliente.peticiones[0]!.mensaje).toContain('Comentario del dueño sobre la propuesta anterior: Que se vea la torta entera');
  });

  describe('HU09: pedir otra da una imagen que se nota distinta', () => {
    const anterior = Composicion.parse({ ...grabadas.disenador.piezas[0], origen: 'agente' });
    const rehacer = () => construirEntradaDisenador({
      negocio: demo.negocio, marca: respuestas.v1, producto: demo.productos[0]!,
      feedback: 'Que se vea la torta entera', anterior,
    });
    const casiIgual = Composicion.parse({
      ...anterior,
      ajustes: { ...anterior.ajustes, saturacion: anterior.ajustes.saturacion + 0.05 },
      nota: 'Casi lo mismo.',
    });

    it('el modelo recibe la propuesta que el dueño pidió cambiar', async () => {
      const cliente = clienteGrabado([texto(grabadas.disenador.rehecha)]);
      await disenarPieza(rehacer(), imagen, cliente);
      expect(cliente.peticiones[0]!.mensaje).toContain('Tu propuesta anterior, que el dueño pidió cambiar: zoom 1.3');
      expect(cliente.peticiones[0]!.sistema).toContain('No puedes cambiar lo que aparece en la foto');
    });

    it('si la propuesta es casi igual a la anterior, la vuelve a pedir', async () => {
      const cliente = clienteGrabado([texto(casiIgual), texto(grabadas.disenador.rehecha)]);
      const { composicion, llamadas } = await disenarPieza(rehacer(), imagen, cliente);
      expect(llamadas).toBe(2);
      expect(cliente.peticiones[1]!.mensaje).toContain('se ve casi igual a la propuesta que el dueño pidió cambiar');
      expect(seNotaElCambio(composicion, anterior)).toBe(true);
    });

    it('si nunca se nota el cambio, usa la última propuesta y avisa al dueño', async () => {
      const respuestasIguales = Array.from({ length: REINTENTOS_DE_IMAGEN + 1 }, () => texto(casiIgual));
      const { composicion, llamadas } = await disenarPieza(rehacer(), imagen, clienteGrabado(respuestasIguales));
      expect(llamadas).toBe(REINTENTOS_DE_IMAGEN + 1);
      expect(composicion.origen).toBe('agente');
      expect(composicion.avisos).toContain(AVISO_SIN_CAMBIO_VISIBLE);
    });

    it('sin pieza anterior no exige diferencia', async () => {
      const cliente = clienteGrabado([texto(casiIgual)]);
      const { llamadas } = await disenarPieza(entradaDe(0, 'Más luz'), imagen, cliente);
      expect(llamadas).toBe(1);
    });

    it('una composición anterior que no es válida se ignora', () => {
      const entrada = construirEntradaDisenador({
        negocio: demo.negocio, marca: respuestas.v1, producto: demo.productos[0]!, feedback: 'x', anterior: { origen: 'agente' },
      });
      expect(entrada.anterior).toBeUndefined();
    });

    it('cambiar el fondo o acercar se nota; un retoque mínimo no', () => {
      expect(seNotaElCambio({ ...anterior, fondo: 'primario' }, anterior)).toBe(true);
      expect(seNotaElCambio({ ...anterior, encuadre: { ...anterior.encuadre, zoom: anterior.encuadre.zoom + 0.2 } }, anterior)).toBe(true);
      expect(seNotaElCambio(casiIgual, anterior)).toBe(false);
    });
  });

  it('una entrada sin colores de fondo no es válida', async () => {
    const entrada = { ...entradaDe(0), marca: { estilo: 'x', fondos: [] } };
    await expect(disenarPieza(entrada, imagen, clienteGrabado([]))).rejects.toBeInstanceOf(ErrorDeAgente);
  });

  it('el color de texto no se ofrece como fondo', () => {
    expect(entradaDe(0).marca.fondos.map((c) => c.rol)).not.toContain('texto');
  });

  it('las composiciones de respaldo son válidas', () => {
    expect(Composicion.safeParse(composicionOriginal('original')).success).toBe(true);
    expect(Composicion.safeParse(composicionOriginal('respaldo', 'motivo')).success).toBe(true);
  });

  it('reconoce el tipo de archivo de la foto y la pasa a base64', () => {
    expect(tipoDeImagen('a/b/c.PNG')).toBe('image/png');
    expect(tipoDeImagen('a/b/c.jpeg')).toBe('image/jpeg');
    expect(tipoDeImagen('a/b/c.heic')).toBe('image/heic');
    expect(aBase64(new TextEncoder().encode('hola'))).toBe('aG9sYQ==');
    expect(aBase64(new Uint8Array(100_000)).length).toBe(133_336);
  });
});

describe('HU09: piezas vigentes y por decidir', () => {
  const pieza = (id: string, producto_id: string, created_at: string, aprobada: boolean | null) => ({ id, producto_id, created_at, aprobada });

  it('se queda con la pieza más reciente de cada producto', () => {
    const vigentes = piezasVigentes([
      pieza('a', 'p1', '2026-12-11T10:00:00Z', false),
      pieza('b', 'p1', '2026-12-11T11:00:00Z', null),
      pieza('c', 'p2', '2026-12-11T10:00:00Z', true),
    ]);
    expect(vigentes.map((p) => p.id).sort()).toEqual(['b', 'c']);
    expect(piezasPorDecidir(vigentes)).toBe(1);
  });

  it('una pieza que el dueño pidió rehacer sigue por decidir', () => {
    expect(piezasPorDecidir([pieza('a', 'p1', '2026-12-11T10:00:00Z', false)])).toBe(1);
  });
});

describe('Posición y tamaño del producto recortado', () => {
  it('acota lo que llega y redondea', async () => {
    const { acotarPosicionDeRecorte } = await import('../src/index.ts');
    expect(acotarPosicionDeRecorte({ x: 2, y: -2, escala: 9 })).toEqual({ x: 0.5, y: -0.5, escala: 1.6 });
    expect(acotarPosicionDeRecorte({ x: 0.12345, y: Number.NaN, escala: 0.1 })).toEqual({ x: 0.123, y: 0, escala: 0.4 });
    expect(acotarPosicionDeRecorte({ x: 0, y: 0, escala: Number.NaN }).escala).toBe(1);
  });

  it('no guarda la posición inicial y compara sin posición como centrado', async () => {
    const { posicionAGuardar, mismaPosicionDeRecorte } = await import('../src/index.ts');
    expect(posicionAGuardar(undefined)).toBeUndefined();
    expect(posicionAGuardar({ x: 0, y: 0, escala: 1 })).toBeUndefined();
    expect(posicionAGuardar({ x: 0.2, y: 0, escala: 1 })).toEqual({ x: 0.2, y: 0, escala: 1 });
    expect(mismaPosicionDeRecorte(undefined, { x: 0, y: 0, escala: 1 })).toBe(true);
    expect(mismaPosicionDeRecorte({ x: 0.1, y: 0, escala: 1 }, undefined)).toBe(false);
  });
});
