import { describe, expect, it } from 'vitest';
import { AltaNegocio, edicionManualDisponible } from '@crearticulo/agents';
import negocioDemo from '../../../../fixtures/demo/negocio.json';
import { crearServicioDemo } from './demo.ts';
import type { Servicio, Situacion } from './tipos.ts';

function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

async function preparar(simularFallo: 'no' | 'una_vez' | 'siempre' = 'no') {
  const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo });
  const negocio = await servicio.crearNegocio(AltaNegocio.parse(negocioDemo), {});
  let ultima: Situacion = { ejecucion: null, pasos: [], marcas: [] };
  const historial: Situacion[] = [];
  servicio.observar(negocio.id, (s) => { ultima = s; historial.push(s); });
  const esperarA = async (condicion: (s: Situacion) => boolean) => {
    for (let i = 0; i < 200 && !condicion(ultima); i += 1) await new Promise((r) => setTimeout(r, 5));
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
