import { describe, expect, it } from 'vitest';
import {
  categoriaVigente,
  clienteGrabado,
  Composicion,
  construirEntradaDisenador,
  correccionesDeDecision,
  CORRECCIONES_POR_GRUPO,
  disenarPieza,
  promediarPropuestas,
  resumirPreferencias,
  textoDePreferencias,
  textoDePreferenciasUsadas,
  type CorreccionDeImagen,
} from '../src/index.ts';
import { demo, grabadas, respuestas, texto } from './datos.ts';

const base = grabadas.disenador.piezas[0]!;
const propuesta = (cambios: Partial<{ zoom: number; saturacion: number; fondo: string }> = {}) => Composicion.parse({
  ...base,
  encuadre: { ...base.encuadre, zoom: cambios.zoom ?? 1.2 },
  ajustes: { ...base.ajustes, saturacion: cambios.saturacion ?? 1 },
  fondo: cambios.fondo ?? 'fondo',
  origen: 'agente',
});

let reloj = 0;
const correccion = (c: Partial<CorreccionDeImagen> & Pick<CorreccionDeImagen, 'clase'>): CorreccionDeImagen => ({
  categoria_id: 'tortas',
  tipo_oferta: 'producto',
  comentario: null,
  composicion: propuesta(),
  created_at: new Date(Date.UTC(2026, 11, 11, 12, 0, reloj++)).toISOString(),
  ...c,
});

describe('Preferencias de imagen por tipo de producto', () => {
  it('sin correcciones no hay preferencias', () => {
    expect(resumirPreferencias([], { tipo: 'producto', categoria_id: 'tortas' })).toBeNull();
  });

  it('usa las correcciones de la misma sección antes que las del resto', () => {
    const lista = [
      correccion({ clase: 'otra', comentario: 'Más zoom en la torta' }),
      correccion({ clase: 'otra', comentario: 'Fondo oscuro para el pan', categoria_id: 'panes' }),
    ];
    const p = resumirPreferencias(lista, { tipo: 'producto', categoria_id: 'tortas', categoria: 'Tortas' })!;
    expect(p.alcance).toBe('categoria');
    expect(p.categoria).toBe('Tortas');
    expect(p.comentarios).toEqual(['Más zoom en la torta']);
  });

  it('si la sección no tiene correcciones, usa las de su mismo tipo (producto o servicio)', () => {
    const lista = [
      correccion({ clase: 'otra', comentario: 'Fondo oscuro', categoria_id: 'panes' }),
      correccion({ clase: 'otra', comentario: 'Que se vea el local', tipo_oferta: 'servicio', categoria_id: 'talleres' }),
    ];
    const p = resumirPreferencias(lista, { tipo: 'producto', categoria_id: 'tortas' })!;
    expect(p.alcance).toBe('tipo');
    expect(p.comentarios).toEqual(['Fondo oscuro']);
    const s = resumirPreferencias(lista, { tipo: 'servicio', categoria_id: null })!;
    expect(s.comentarios).toEqual(['Que se vea el local']);
  });

  it('cuenta las decisiones, deja los comentarios más nuevos sin repetir y omite el pedido actual', () => {
    const lista = [
      correccion({ clase: 'otra', comentario: 'Más luz' }),
      correccion({ clase: 'otra', comentario: 'más luz' }),
      correccion({ clase: 'aprobada' }),
      correccion({ clase: 'original' }),
      correccion({ clase: 'otra', comentario: 'Que se vea entera' }),
    ];
    const p = resumirPreferencias(lista, { tipo: 'producto', categoria_id: 'tortas' }, { sinComentario: 'Que se vea entera' })!;
    expect([p.aprobadas, p.originales, p.otras]).toEqual([1, 1, 3]);
    expect(p.comentarios).toEqual(['más luz']);
  });

  it('se queda con las más recientes', () => {
    const lista = Array.from({ length: CORRECCIONES_POR_GRUPO + 5 }, () => correccion({ clase: 'aprobada' }));
    expect(resumirPreferencias(lista, { tipo: 'producto', categoria_id: 'tortas' })!.correcciones).toBe(CORRECCIONES_POR_GRUPO);
  });

  it('promedia lo que aprobó y lo que no, con su fondo más usado', () => {
    const lista = [
      correccion({ clase: 'aprobada', composicion: propuesta({ zoom: 1.4, fondo: 'secundario' }) }),
      correccion({ clase: 'aprobada', composicion: propuesta({ zoom: 1.6, fondo: 'secundario' }) }),
      correccion({ clase: 'otra', comentario: 'Menos color', composicion: propuesta({ saturacion: 1.4 }) }),
    ];
    const p = resumirPreferencias(lista, { tipo: 'producto', categoria_id: 'tortas' })!;
    expect(p.aceptado).toMatchObject({ cuantas: 2, zoom: 1.5, fondo: 'secundario' });
    expect(p.rechazado).toMatchObject({ cuantas: 1, ajustes: { saturacion: 1.4 } });
  });

  it('las piezas que no propuso el Diseñador no entran en los promedios', () => {
    expect(promediarPropuestas([{ ...propuesta(), origen: 'original' }, { foo: 1 }])).toBeUndefined();
  });

  it('el texto para el Diseñador nombra la sección, lo que pidió y si suele preferir la original', () => {
    const lista = [
      correccion({ clase: 'original' }),
      correccion({ clase: 'original' }),
      correccion({ clase: 'otra', comentario: 'Fondo claro' }),
    ];
    const t = textoDePreferencias(resumirPreferencias(lista, { tipo: 'producto', categoria_id: 'tortas', categoria: 'Tortas' })!);
    expect(t).toContain('la sección "Tortas"');
    expect(t).toContain('"Fondo claro"');
    expect(t).toContain('Suele preferir su foto original');
  });

  it('el Diseñador recibe las preferencias y la pieza cuenta cuáles tuvo en cuenta', async () => {
    const preferencias = resumirPreferencias(
      [correccion({ clase: 'otra', comentario: 'Siempre con fondo claro' })],
      { tipo: 'producto', categoria_id: 'tortas', categoria: 'Tortas' },
    );
    const entrada = construirEntradaDisenador({
      negocio: demo.negocio, marca: respuestas.v1, producto: demo.productos[0]!, preferencias,
    });
    const cliente = clienteGrabado([texto(grabadas.disenador.piezas[0])]);
    const { composicion } = await disenarPieza(entrada, { mime: 'image/jpeg', base64: 'AAAA' }, cliente);
    expect(cliente.peticiones[0]!.mensaje).toContain('Siempre con fondo claro');
    expect(cliente.peticiones[0]!.sistema).toContain('Si te paso preferencias del dueño');
    expect(composicion.preferencias).toEqual({ alcance: 'categoria', categoria: 'Tortas', tipo: 'producto', correcciones: 1 });
    expect(Composicion.safeParse(composicion).success).toBe(true);
  });

  it('al dueño se le cuenta en una línea qué tuvimos en cuenta', () => {
    expect(textoDePreferenciasUsadas({ alcance: 'categoria', categoria: 'Tortas', tipo: 'producto', correcciones: 3 }))
      .toBe('Tuvimos en cuenta tus 3 decisiones anteriores en Tortas.');
    expect(textoDePreferenciasUsadas({ alcance: 'tipo', tipo: 'servicio', correcciones: 1 }))
      .toBe('Tuvimos en cuenta tu decisión anterior en tus servicios.');
  });

  it('sin preferencias la pieza no las menciona', async () => {
    const entrada = construirEntradaDisenador({ negocio: demo.negocio, marca: respuestas.v1, producto: demo.productos[0]! });
    const { composicion } = await disenarPieza(entrada, { mime: 'image/jpeg', base64: 'AAAA' }, clienteGrabado([texto(grabadas.disenador.piezas[0])]));
    expect(composicion.preferencias).toBeUndefined();
  });
});

describe('Qué deja guardado cada decisión del dueño', () => {
  const productos = [{ id: 'p1', tipo: 'producto', categoria_id: 'tortas' }, { id: 's1', tipo: 'servicio', categoria_id: null }];
  const pieza = (producto_id: string, origen = 'agente') => ({ id: `pieza-${producto_id}`, producto_id, composicion: { ...propuesta(), origen } });

  it('aprobar una propuesta del Diseñador guarda la sección y el tipo', () => {
    expect(correccionesDeDecision([pieza('p1')], productos, 'aprobada')).toEqual([expect.objectContaining({
      producto_id: 'p1', pieza_id: 'pieza-p1', categoria_id: 'tortas', tipo_oferta: 'producto', clase: 'aprobada', comentario: null, en_bloque: false,
    })]);
  });

  it('aprobar o volver a la original no guarda nada si la pieza no era del Diseñador', () => {
    expect(correccionesDeDecision([pieza('p1', 'respaldo')], productos, 'aprobada')).toEqual([]);
    expect(correccionesDeDecision([pieza('p1', 'sin_foto')], productos, 'original')).toEqual([]);
  });

  it('pedir otra guarda el comentario, también sobre la foto original', () => {
    const [fila] = correccionesDeDecision([pieza('s1', 'original')], productos, 'otra', { comentario: '  Que se vea el taller ' });
    expect(fila).toMatchObject({ clase: 'otra', comentario: 'Que se vea el taller', tipo_oferta: 'servicio', categoria_id: null });
    expect(correccionesDeDecision([pieza('s1')], productos, 'otra', { comentario: ' ' })).toEqual([]);
  });

  it('aprobar todas marca las correcciones como en bloque', () => {
    const filas = correccionesDeDecision([pieza('p1'), pieza('s1'), pieza('otro')], productos, 'aprobada', { enBloque: true });
    expect(filas.map((f) => [f.producto_id, f.en_bloque])).toEqual([['p1', true], ['s1', true]]);
  });

  it('la sección vigente es la de la ficha más nueva', () => {
    const vigente = categoriaVigente([
      { producto_id: 'p1', version: 1, categoria_id: 'panes' },
      { producto_id: 'p1', version: 2, categoria_id: 'tortas' },
      { producto_id: 'p2', version: 1, categoria_id: null },
    ]);
    expect(vigente.get('p1')).toBe('tortas');
    expect(vigente.get('p2')).toBeNull();
  });
});
