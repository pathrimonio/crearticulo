import { describe, expect, it } from 'vitest';
import {
  edicionManualDisponible,
  ErrorDeTransicion,
  puedeArrancarDespuesDeMarca,
  transicion,
  versionSiguiente,
  type EstadoCoordinador,
  type Evento,
} from '../src/index.ts';

function recorrer(eventos: Evento[]): { estado: EstadoCoordinador; acciones: ReturnType<typeof transicion>['acciones'][] } {
  let estado: EstadoCoordinador | null = null;
  const acciones = [];
  for (const evento of eventos) {
    const t = transicion(estado, evento);
    estado = t.estado;
    acciones.push(t.acciones);
  }
  return { estado: estado!, acciones };
}

const hastaAprobacion: Evento[] = [{ tipo: 'iniciar' }, { tipo: 'paso_listo', agente: 'estratega' }];

describe('Coordinador: inicio', () => {
  it('al iniciar encola al Estratega', () => {
    const t = transicion(null, { tipo: 'iniciar' });
    expect(t.estado).toEqual({ etapa: 'marca', estado: 'activa', rechazos_marca: 0 });
    expect(t.acciones).toEqual([{ tipo: 'encolar', agente: 'estratega' }]);
  });

  it('no abre una segunda ejecución mientras hay una viva', () => {
    const { estado } = recorrer([{ tipo: 'iniciar' }]);
    expect(() => transicion(estado, { tipo: 'iniciar' })).toThrow(ErrorDeTransicion);
  });

  it('cuando el Estratega termina, espera al dueño', () => {
    const { estado, acciones } = recorrer(hastaAprobacion);
    expect(estado).toMatchObject({ etapa: 'aprobacion_marca', estado: 'espera_dueno' });
    expect(acciones.at(-1)).toEqual([{ tipo: 'esperar_dueno', motivo: 'aprobar_marca' }]);
  });
});

describe('HU04: aprobar dispara al Taxónomo y nada avanza sin aprobación', () => {
  it('aprobar pasa a la estructura y encola al Taxónomo', () => {
    const { estado, acciones } = recorrer([...hastaAprobacion, { tipo: 'marca_aprobada' }]);
    expect(estado).toMatchObject({ etapa: 'estructura', estado: 'activa' });
    expect(acciones.at(-1)).toEqual([{ tipo: 'encolar', agente: 'taxonomo' }]);
  });

  it('no se puede aprobar mientras el Estratega sigue trabajando', () => {
    const { estado } = recorrer([{ tipo: 'iniciar' }]);
    expect(() => transicion(estado, { tipo: 'marca_aprobada' })).toThrow(/esperando aprobación/);
  });

  it('ningún agente posterior arranca sin una marca aprobada', () => {
    expect(puedeArrancarDespuesDeMarca([{ estado: 'propuesta' }, { estado: 'rechazada' }])).toBe(false);
    expect(puedeArrancarDespuesDeMarca([{ estado: 'rechazada' }, { estado: 'aprobada' }])).toBe(true);
  });
});

describe('HU05: rechazar con comentario y edición manual tras 3 rechazos', () => {
  it('rechazar con comentario vuelve a encolar al Estratega con ese comentario', () => {
    const { estado, acciones } = recorrer([...hastaAprobacion, { tipo: 'marca_rechazada', comentario: ' Menos marrón ' }]);
    expect(estado).toMatchObject({ etapa: 'marca', estado: 'activa', rechazos_marca: 1 });
    expect(acciones.at(-1)).toEqual([{ tipo: 'encolar', agente: 'estratega', feedback: 'Menos marrón' }]);
  });

  it('rechazar sin comentario no se permite', () => {
    const { estado } = recorrer(hastaAprobacion);
    expect(() => transicion(estado, { tipo: 'marca_rechazada', comentario: '   ' })).toThrow(/comentario/);
  });

  it('al tercer rechazo se ofrece editar la marca a mano', () => {
    const rechazo = (comentario: string): Evento[] => [
      { tipo: 'marca_rechazada', comentario },
      { tipo: 'paso_listo', agente: 'estratega' },
    ];
    const dos = recorrer([...hastaAprobacion, ...rechazo('uno'), ...rechazo('dos')]);
    expect(edicionManualDisponible(dos.estado)).toBe(false);

    const tres = transicion(dos.estado, { tipo: 'marca_rechazada', comentario: 'tres' });
    expect(tres.acciones).toEqual([{ tipo: 'ofrecer_edicion_manual' }]);
    expect(tres.estado).toMatchObject({ etapa: 'aprobacion_marca', estado: 'espera_dueno', rechazos_marca: 3 });
    expect(edicionManualDisponible(tres.estado)).toBe(true);

    const manual = transicion(tres.estado, { tipo: 'marca_manual' });
    expect(manual.acciones).toEqual([{ tipo: 'esperar_dueno', motivo: 'aprobar_marca' }]);

    const aprobada = transicion(manual.estado, { tipo: 'marca_aprobada' });
    expect(aprobada.estado.etapa).toBe('estructura');
  });

  it('tras 3 rechazos el dueño también puede pedir otra propuesta', () => {
    let estado = recorrer(hastaAprobacion).estado;
    estado = { ...estado, rechazos_marca: 3 };
    const t = transicion(estado, { tipo: 'pedir_otra_propuesta' });
    expect(t.acciones).toEqual([{ tipo: 'encolar', agente: 'estratega' }]);
  });

  it('cada versión nueva lleva el número siguiente y las anteriores se conservan', () => {
    expect(versionSiguiente([])).toBe(1);
    expect(versionSiguiente([{ version: 1 }, { version: 3 }, { version: 2 }])).toBe(4);
  });
});

describe('US-CRE-12: fallos y reintentos', () => {
  it('reintenta mientras queden intentos', () => {
    const { estado } = recorrer([{ tipo: 'iniciar' }]);
    const t = transicion(estado, { tipo: 'paso_fallo', agente: 'estratega', intentos: 1, max_intentos: 3 });
    expect(t.acciones).toEqual([{ tipo: 'reintentar', agente: 'estratega' }]);
    expect(t.estado.estado).toBe('activa');
  });

  it('al agotar los intentos la ejecución falla y se avisa al dueño', () => {
    const { estado } = recorrer([{ tipo: 'iniciar' }]);
    const t = transicion(estado, { tipo: 'paso_fallo', agente: 'estratega', intentos: 3, max_intentos: 3, error: 'sin respuesta' });
    expect(t.estado.estado).toBe('fallida');
    expect(t.acciones).toEqual([{ tipo: 'avisar_fallo', agente: 'estratega', error: 'sin respuesta' }]);
    expect(() => transicion(t.estado, { tipo: 'marca_aprobada' })).toThrow(/fallida/);
    expect(transicion(t.estado, { tipo: 'iniciar' }).estado.estado).toBe('activa');
  });
});
