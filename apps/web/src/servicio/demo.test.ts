import { describe, expect, it } from 'vitest';
import { AltaNegocio, edicionManualDisponible } from '@crearticulo/agents';
import negocioDemo from '../../../../fixtures/demo/negocio.json';
import { crearServicioDemo } from './demo.ts';
import { SITUACION_VACIA, type Servicio, type Situacion } from './tipos.ts';

function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

async function preparar(simularFallo: 'no' | 'una_vez' | 'siempre' | 'ficha' = 'no', alta: unknown = negocioDemo) {
  const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo });
  const negocio = await servicio.crearNegocio(AltaNegocio.parse(alta), {});
  let ultima: Situacion = SITUACION_VACIA;
  const historial: Situacion[] = [];
  servicio.observar(negocio.id, (s) => { ultima = s; historial.push(s); });
  const esperarA = async (condicion: (s: Situacion) => boolean) => {
    for (let i = 0; i < 400 && !condicion(ultima); i += 1) await new Promise((r) => setTimeout(r, 5));
    expect(condicion(ultima)).toBe(true);
    return ultima;
  };
  return { servicio, negocio, esperarA, historial };
}

const esperaMarca = (s: Situacion) => s.ejecucion?.estado === 'espera_dueno';
const propuesta = (s: Situacion) => s.marcas.find((m) => m.estado === 'propuesta')!;

describe('Iteración 1 de punta a punta en modo demo (coordinador real, Estratega grabado)', () => {
  it('HU01 a HU04: crear el negocio arranca al Estratega y aprobar dispara al Taxónomo', async () => {
    const { servicio, negocio, esperarA }: { servicio: Servicio } & Awaited<ReturnType<typeof preparar>> = await preparar();
    expect(negocio.productos).toHaveLength(10);
    const s = await esperarA(esperaMarca);
    expect(s.marcas).toHaveLength(1);
    expect(s.pasos.find((p) => p.agente === 'estratega')?.estado).toBe('listo');

    await servicio.aprobarMarca(negocio.id, propuesta(s).id);
    const final = await esperarA((x) => x.ejecucion?.etapa === 'estructura');
    expect(final.marcas[0]!.estado).toBe('aprobada');
    expect(final.pasos.find((p) => p.agente === 'taxonomo')?.estado).toBe('en_cola');
  });

  it('HU05: cada rechazo da una versión nueva, se conservan las anteriores y al tercero se ofrece editar a mano', async () => {
    const { servicio, negocio, esperarA } = await preparar();
    let s = await esperarA(esperaMarca);
    for (const [i, comentario] of ['Menos marrón', 'Más alegre'].entries()) {
      await servicio.rechazarMarca(negocio.id, propuesta(s).id, comentario);
      s = await esperarA((x) => esperaMarca(x) && x.marcas.length === i + 2);
    }
    expect(s.marcas.map((m) => [m.version, m.estado, m.feedback])).toEqual([
      [1, 'rechazada', 'Menos marrón'],
      [2, 'rechazada', 'Más alegre'],
      [3, 'propuesta', null],
    ]);
    expect(edicionManualDisponible(s.ejecucion!)).toBe(false);

    await servicio.rechazarMarca(negocio.id, propuesta(s).id, 'Tampoco');
    s = await esperarA((x) => x.ejecucion?.rechazos_marca === 3);
    expect(edicionManualDisponible(s.ejecucion!)).toBe(true);
    expect(s.marcas).toHaveLength(3);

    const { id: _id, negocio_id: _n, version: _v, estado: _e, feedback: _f, origen: _o, created_at: _c, ...base } = s.marcas[0]!;
    await servicio.guardarMarcaManual(negocio.id, { ...base, tono_voz: 'Como yo hablo con mis clientes de siempre.' });
    s = await esperarA((x) => x.marcas.length === 4);
    expect(propuesta(s)).toMatchObject({ version: 4, origen: 'manual' });

    await servicio.aprobarMarca(negocio.id, propuesta(s).id);
    await esperarA((x) => x.ejecucion?.etapa === 'estructura');
  });

  it('no deja aprobar dos veces la misma versión ni rechazar sin comentario', async () => {
    const { servicio, negocio, esperarA } = await preparar();
    const s = await esperarA(esperaMarca);
    await expect(servicio.rechazarMarca(negocio.id, propuesta(s).id, '  ')).rejects.toThrow(/comentario/);
    const id = propuesta(s).id;
    await servicio.aprobarMarca(negocio.id, id);
    await expect(servicio.aprobarMarca(negocio.id, id)).rejects.toThrow(/aprobada/);
  });

  it('US-CRE-12: si el Estratega falla, se reintenta y el avance lo muestra', async () => {
    const { esperarA, historial } = await preparar('una_vez');
    const s = await esperarA(esperaMarca);
    expect(historial.some((x) => x.pasos.some((p) => p.estado === 'fallo' && p.error))).toBe(true);
    expect(s.pasos.find((p) => p.agente === 'estratega')?.intentos).toBe(2);
  });

  it('US-CRE-12: si falla los 3 intentos, la ejecución queda fallida y se puede volver a empezar', async () => {
    const { servicio, negocio, esperarA } = await preparar('siempre');
    const s = await esperarA((x) => x.ejecucion?.estado === 'fallida');
    expect(s.pasos.find((p) => p.agente === 'estratega')).toMatchObject({ estado: 'fallo', intentos: 3 });
    await servicio.reintentar(negocio.id);
    await esperarA((x) => x.ejecucion?.estado === 'activa');
  });
});

const fichasListas = (s: Situacion) => s.ejecucion?.etapa === 'fichas' && s.ejecucion.estado === 'espera_dueno';

async function hastaLasFichas(simularFallo: 'no' | 'ficha' = 'no', alta: unknown = negocioDemo) {
  const preparado = await preparar(simularFallo, alta);
  const s = await preparado.esperarA(esperaMarca);
  await preparado.servicio.aprobarMarca(preparado.negocio.id, propuesta(s).id);
  return preparado;
}

describe('Iteración 2 en modo demo: secciones, tags y fichas', () => {
  it('HU06 y N1: tras aprobar la marca, cada producto queda en una sección con 2 a 6 tags y su ficha', async () => {
    const { negocio, esperarA } = await hastaLasFichas();
    const s = await esperarA(fichasListas);
    const { categorias, fichas, tags } = s.catalogo;
    expect(categorias.filter((c) => !c.padre_id).map((c) => c.nombre)).toEqual([
      'Tortas', 'Postres individuales y por porción', 'Dulces para regalar', 'Para eventos',
    ]);
    expect(fichas).toHaveLength(10);
    for (const producto of negocio.productos) {
      const ficha = fichas.find((f) => f.producto_id === producto.id)!;
      expect(categorias.some((c) => c.id === ficha.categoria_id)).toBe(true);
      expect(tags[producto.id]!.length).toBeGreaterThanOrEqual(2);
      expect(tags[producto.id]!.length).toBeLessThanOrEqual(6);
      expect(ficha.caracteristicas.length).toBeGreaterThanOrEqual(3);
    }
    expect(s.pasos.filter((p) => p.agente === 'redactor' && p.estado === 'listo')).toHaveLength(10);
  });

  it('el dueño edita una ficha, confirma un dato y mueve un producto: cada cambio es una versión nueva', async () => {
    const { servicio, negocio, esperarA } = await hastaLasFichas();
    let s = await esperarA(fichasListas);
    const torta = negocio.productos[0]!;
    const ficha = s.catalogo.fichas.find((f) => f.producto_id === torta.id)!;
    expect(ficha.no_confirmados).toHaveLength(1);

    await servicio.editarFicha(negocio.id, torta.id, { ...ficha, descripcion: 'La torta de chocolate más pedida de la casa, con fudge.', no_confirmados: [] });
    s = await esperarA((x) => x.catalogo.fichas.find((f) => f.producto_id === torta.id)!.version === 2);
    expect(s.catalogo.fichas.find((f) => f.producto_id === torta.id)).toMatchObject({ origen: 'manual', no_confirmados: [] });

    const eventos = s.catalogo.categorias.find((c) => c.nombre === 'Para eventos')!;
    await servicio.moverProducto(negocio.id, torta.id, eventos.id);
    s = await esperarA((x) => x.catalogo.fichas.find((f) => f.producto_id === torta.id)!.categoria_id === eventos.id);
    expect(s.catalogo.fichas.find((f) => f.producto_id === torta.id)!.version).toBe(3);

    await expect(servicio.editarFicha(negocio.id, torta.id, { ...ficha, caracteristicas: ['Solo una'] })).rejects.toThrow(/al menos 3/);
  });

  it('el dueño da por revisadas las fichas y sigue la etapa de imágenes', async () => {
    const { servicio, negocio, esperarA } = await hastaLasFichas();
    await esperarA(fichasListas);
    await servicio.fichasRevisadas(negocio.id);
    const s = await esperarA((x) => x.ejecucion?.etapa === 'imagenes');
    expect(s.pasos.filter((p) => p.agente === 'disenador')).toHaveLength(10);
    expect(s.pasos.filter((p) => p.agente === 'disenador').every((p) => p.estado === 'en_cola')).toBe(true);
  });

  it('US-CRE-12: si una ficha no se puede escribir, el dueño reintenta solo esa, sin volver a empezar', async () => {
    const { servicio, negocio, esperarA } = await hastaLasFichas('ficha');
    let s = await esperarA((x) => x.ejecucion?.estado === 'fallida');
    expect(s.ejecucion?.etapa).toBe('fichas');
    await esperarA((x) => x.catalogo.fichas.length === 9);
    await servicio.reintentar(negocio.id);
    s = await esperarA(fichasListas);
    expect(s.catalogo.fichas).toHaveLength(10);
    expect(s.marcas).toHaveLength(1);
  });

  it('con un negocio distinto del de ejemplo, arma secciones por tipo y fichas para revisar', async () => {
    const alta = {
      negocio: { nombre: 'Uñas Lola', frase: 'Manicure y pedicure en Miraflores', rubro: 'Belleza' },
      productos: [
        { tipo: 'servicio', nombre: 'Manicure clásica', precio: 35 },
        { tipo: 'servicio', nombre: 'Pedicure spa' },
        { tipo: 'producto', nombre: 'Esmalte de uñas' },
      ],
    };
    const { esperarA } = await hastaLasFichas('no', alta);
    const s = await esperarA(fichasListas);
    expect(s.catalogo.categorias.map((c) => c.nombre)).toEqual(['Productos', 'Servicios']);
    expect(s.catalogo.fichas).toHaveLength(3);
    expect(s.catalogo.fichas.every((f) => f.no_confirmados.length === 1)).toBe(true);
  });
});
