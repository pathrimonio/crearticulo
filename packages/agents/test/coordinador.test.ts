import { describe, expect, it } from 'vitest';
import {
  edicionManualDisponible,
  edicionOfrecidaTrasRechazos,
  ErrorDeTransicion,
  fichasEditables,
  motivoDeEspera,
  puedeAgregarProductos,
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
  it('aprobar pasa a la estructura, encola al Taxónomo y al Buscador de los productos de marca', () => {
    const { estado, acciones } = recorrer([...hastaAprobacion, { tipo: 'marca_aprobada' }]);
    expect(estado).toMatchObject({ etapa: 'estructura', estado: 'activa' });
    expect(acciones.at(-1)).toEqual([
      { tipo: 'encolar', agente: 'taxonomo' },
      { tipo: 'encolar_por_producto', agente: 'buscador', solo_comerciales: true },
    ]);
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
    expect(edicionOfrecidaTrasRechazos(dos.estado)).toBe(false);

    const tres = transicion(dos.estado, { tipo: 'marca_rechazada', comentario: 'tres' });
    expect(tres.acciones).toEqual([{ tipo: 'ofrecer_edicion_manual' }]);
    expect(tres.estado).toMatchObject({ etapa: 'aprobacion_marca', estado: 'espera_dueno', rechazos_marca: 3 });
    expect(edicionOfrecidaTrasRechazos(tres.estado)).toBe(true);
    expect(edicionManualDisponible(tres.estado)).toBe(true);

    const manual = transicion(tres.estado, { tipo: 'marca_manual' });
    expect(manual.acciones).toEqual([{ tipo: 'esperar_dueno', motivo: 'aprobar_marca' }]);

    const aprobada = transicion(manual.estado, { tipo: 'marca_aprobada' });
    expect(aprobada.estado.etapa).toBe('estructura');
  });

  it('la primera propuesta ya se puede ajustar a mano, sin pedir cambios antes', () => {
    const { estado } = recorrer(hastaAprobacion);
    expect(estado).toMatchObject({ etapa: 'aprobacion_marca', estado: 'espera_dueno', rechazos_marca: 0 });
    expect(edicionManualDisponible(estado)).toBe(true);
    expect(edicionOfrecidaTrasRechazos(estado)).toBe(false);
    const manual = transicion(estado, { tipo: 'marca_manual' });
    expect(manual.acciones).toEqual([{ tipo: 'esperar_dueno', motivo: 'aprobar_marca' }]);
    expect(edicionManualDisponible({ ...estado, etapa: 'marca', estado: 'activa' })).toBe(false);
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

  it('tras un fallo se puede reintentar lo que falló sin volver a empezar', () => {
    const { estado } = recorrer([...hastaAprobacion, { tipo: 'marca_aprobada' }, { tipo: 'paso_listo', agente: 'taxonomo' }]);
    const fallida = transicion(estado, { tipo: 'paso_fallo', agente: 'redactor', producto_id: 'p1', intentos: 3, max_intentos: 3 }).estado;
    expect(fallida.estado).toBe('fallida');
    const t = transicion(fallida, { tipo: 'reintentar_fallidos' });
    expect(t.estado).toMatchObject({ etapa: 'fichas', estado: 'activa' });
    expect(t.acciones).toEqual([{ tipo: 'reintentar_fallidos' }]);
    expect(() => transicion(t.estado, { tipo: 'reintentar_fallidos' })).toThrow(ErrorDeTransicion);
  });
});

const hastaFichas: Evento[] = [...hastaAprobacion, { tipo: 'marca_aprobada' }, { tipo: 'paso_listo', agente: 'taxonomo' }];

describe('HU06 y N1: del Taxónomo a las fichas', () => {
  it('cuando el Taxónomo termina, encola una ficha por producto', () => {
    const { estado, acciones } = recorrer(hastaFichas);
    expect(estado).toMatchObject({ etapa: 'fichas', estado: 'activa' });
    expect(acciones.at(-1)).toEqual([{ tipo: 'encolar_por_producto', agente: 'redactor' }]);
    expect(fichasEditables(estado)).toBe(true);
  });

  it('mientras falten fichas, la ejecución sigue activa', () => {
    const { estado } = recorrer(hastaFichas);
    const t = transicion(estado, { tipo: 'paso_listo', agente: 'redactor', pendientes: 3 });
    expect(t.estado).toEqual(estado);
    expect(t.acciones).toEqual([]);
  });

  it('con la última ficha, espera a que el dueño las revise', () => {
    const { estado } = recorrer([...hastaFichas, { tipo: 'paso_listo', agente: 'redactor', pendientes: 0 }]);
    expect(estado).toMatchObject({ etapa: 'fichas', estado: 'espera_dueno' });
    expect(motivoDeEspera(estado)).toBe('revisar_fichas');
    // Si otra ficha termina a la vez, no cambia nada.
    expect(transicion(estado, { tipo: 'paso_listo', agente: 'redactor', pendientes: 0 }).estado).toEqual(estado);
  });

  it('el dueño da por revisadas las fichas y sigue la etapa de imágenes', () => {
    const { estado } = recorrer([...hastaFichas, { tipo: 'paso_listo', agente: 'redactor', pendientes: 0 }]);
    const t = transicion(estado, { tipo: 'fichas_revisadas' });
    expect(t.estado).toMatchObject({ etapa: 'imagenes', estado: 'activa' });
    expect(t.acciones).toEqual([{ tipo: 'encolar_por_producto', agente: 'disenador' }]);
  });

  it('no se pueden dar por revisadas mientras se escriben', () => {
    const { estado } = recorrer(hastaFichas);
    expect(() => transicion(estado, { tipo: 'fichas_revisadas' })).toThrow(ErrorDeTransicion);
  });

  it('el Taxónomo no puede terminar fuera de su etapa', () => {
    const { estado } = recorrer(hastaAprobacion);
    expect(() => transicion(estado, { tipo: 'paso_listo', agente: 'taxonomo' })).toThrow(ErrorDeTransicion);
  });

  it('una ficha que falla se reintenta solo para su producto', () => {
    const { estado } = recorrer(hastaFichas);
    const t = transicion(estado, { tipo: 'paso_fallo', agente: 'redactor', producto_id: 'p1', intentos: 1, max_intentos: 3 });
    expect(t.acciones).toEqual([{ tipo: 'reintentar', agente: 'redactor', producto_id: 'p1' }]);
  });
});

describe('Coordinador: imágenes (iteración 3)', () => {
  const hastaImagenes: Evento[] = [
    ...hastaAprobacion,
    { tipo: 'marca_aprobada' },
    { tipo: 'paso_listo', agente: 'taxonomo' },
    { tipo: 'paso_listo', agente: 'redactor', pendientes: 0 },
    { tipo: 'fichas_revisadas' },
  ];
  const hastaRevision: Evento[] = [...hastaImagenes, { tipo: 'paso_listo', agente: 'disenador', pendientes: 0 }];

  it('mientras falten imágenes, la ejecución sigue activa', () => {
    const { estado } = recorrer(hastaImagenes);
    const t = transicion(estado, { tipo: 'paso_listo', agente: 'disenador', pendientes: 4 });
    expect(t.estado).toEqual(estado);
    expect(t.acciones).toEqual([]);
  });

  it('con la última imagen, espera a que el dueño las revise', () => {
    const { estado, acciones } = recorrer(hastaRevision);
    expect(estado).toMatchObject({ etapa: 'revision_imagenes', estado: 'espera_dueno' });
    expect(acciones.at(-1)).toEqual([{ tipo: 'esperar_dueno', motivo: 'revisar_imagenes' }]);
    expect(motivoDeEspera(estado)).toBe('revisar_imagenes');
  });

  it('HU09: pedir otra imagen exige comentario y encola al Diseñador solo para ese producto', () => {
    const { estado } = recorrer(hastaRevision);
    expect(() => transicion(estado, { tipo: 'pieza_rehacer', producto_id: 'p1', comentario: '  ' })).toThrow(ErrorDeTransicion);
    const t = transicion(estado, { tipo: 'pieza_rehacer', producto_id: 'p1', comentario: 'Más luz' });
    expect(t.estado).toEqual(estado);
    expect(t.acciones).toEqual([{ tipo: 'encolar_producto', agente: 'disenador', producto_id: 'p1', feedback: 'Más luz' }]);
    // Cuando la pieza rehecha llega, la ejecución sigue esperando al dueño.
    expect(transicion(estado, { tipo: 'paso_listo', agente: 'disenador', pendientes: 0 }).estado).toEqual(estado);
  });

  it('una pieza rehecha que falla se reintenta, y si se agota no detiene la revisión', () => {
    const { estado } = recorrer(hastaRevision);
    const reintento = transicion(estado, { tipo: 'paso_fallo', agente: 'disenador', producto_id: 'p1', intentos: 1, max_intentos: 3 });
    expect(reintento.acciones).toEqual([{ tipo: 'reintentar', agente: 'disenador', producto_id: 'p1' }]);
    const agotado = transicion(estado, { tipo: 'paso_fallo', agente: 'disenador', producto_id: 'p1', intentos: 3, max_intentos: 3 });
    expect(agotado.estado).toEqual(estado);
    expect(agotado.acciones).toEqual([]);
  });

  it('HU09: el catálogo se arma solo con todas las imágenes decididas', () => {
    const { estado } = recorrer(hastaRevision);
    expect(() => transicion(estado, { tipo: 'imagenes_revisadas', por_decidir: 2, rehaciendo: 0 })).toThrow(/Falta decidir/);
    expect(() => transicion(estado, { tipo: 'imagenes_revisadas', por_decidir: 0, rehaciendo: 1 })).toThrow(/rehacer/);
    const t = transicion(estado, { tipo: 'imagenes_revisadas', por_decidir: 0, rehaciendo: 0 });
    expect(t.estado).toMatchObject({ etapa: 'exportacion', estado: 'activa' });
    expect(t.acciones).toEqual([{ tipo: 'encolar', agente: 'maquetador' }]);
  });

  it('no se revisan imágenes antes de que estén listas', () => {
    const { estado } = recorrer(hastaImagenes);
    expect(() => transicion(estado, { tipo: 'imagenes_revisadas', por_decidir: 0, rehaciendo: 0 })).toThrow(ErrorDeTransicion);
    expect(() => transicion(estado, { tipo: 'pieza_rehacer', producto_id: 'p1', comentario: 'x' })).toThrow(ErrorDeTransicion);
  });
});

describe('US-CRE-21: el Buscador trabaja junto al Taxónomo', () => {
  const enEstructura: Evento[] = [...hastaAprobacion, { tipo: 'marca_aprobada' }];

  it('las fichas esperan a que terminen el Taxónomo y todas las búsquedas', () => {
    const conBusquedas = recorrer([...enEstructura, { tipo: 'paso_listo', agente: 'taxonomo', pendientes: 2 }]);
    expect(conBusquedas.estado).toMatchObject({ etapa: 'estructura', estado: 'activa' });
    expect(conBusquedas.acciones.at(-1)).toEqual([]);

    const unaMenos = transicion(conBusquedas.estado, { tipo: 'paso_listo', agente: 'buscador', pendientes: 1 });
    expect(unaMenos.acciones).toEqual([]);
    const ultima = transicion(unaMenos.estado, { tipo: 'paso_listo', agente: 'buscador', pendientes: 0 });
    expect(ultima.estado).toMatchObject({ etapa: 'fichas', estado: 'activa' });
    expect(ultima.acciones).toEqual([{ tipo: 'encolar_por_producto', agente: 'redactor' }]);
  });

  it('si el Buscador termina antes, el Taxónomo es quien abre las fichas', () => {
    const { estado } = recorrer([
      ...enEstructura,
      { tipo: 'paso_listo', agente: 'buscador', pendientes: 1 },
      { tipo: 'paso_listo', agente: 'taxonomo', pendientes: 0 },
    ]);
    expect(estado).toMatchObject({ etapa: 'fichas' });
  });

  it('sin productos de marca, el Taxónomo abre las fichas como antes', () => {
    const { estado, acciones } = recorrer([...enEstructura, { tipo: 'paso_listo', agente: 'taxonomo' }]);
    expect(estado).toMatchObject({ etapa: 'fichas' });
    expect(acciones.at(-1)).toEqual([{ tipo: 'encolar_por_producto', agente: 'redactor' }]);
  });

  it('una búsqueda que termina tarde no cambia nada', () => {
    const { estado } = recorrer([...enEstructura, { tipo: 'paso_listo', agente: 'taxonomo' }]);
    const tarde = transicion(estado, { tipo: 'paso_listo', agente: 'buscador', pendientes: 0 });
    expect(tarde).toEqual({ estado, acciones: [] });
  });
});

describe('Productos agregados por el dueño', () => {
  const fichas: EstadoCoordinador = { etapa: 'fichas', estado: 'espera_dueno', rechazos_marca: 0 };
  const agregado: Evento = { tipo: 'producto_agregado', producto_id: 'p9', categoria_id: 'c1' };

  it('en la revisión de fichas, el Redactor escribe la ficha nueva y la revisión espera', () => {
    const t = transicion(fichas, agregado);
    expect(t.estado).toEqual({ ...fichas, estado: 'activa' });
    expect(t.acciones).toEqual([{ tipo: 'encolar_producto', agente: 'redactor', producto_id: 'p9', categoria_id: 'c1' }]);
    const lista = transicion(t.estado, { tipo: 'paso_listo', agente: 'redactor', pendientes: 0, producto_id: 'p9' });
    expect(lista.estado).toEqual(fichas);
    expect(lista.acciones).toEqual([{ tipo: 'esperar_dueno', motivo: 'revisar_fichas' }]);
  });

  it('sin sección elegida, el paso no lleva categoría', () => {
    const t = transicion(fichas, { tipo: 'producto_agregado', producto_id: 'p9' });
    expect(t.acciones).toEqual([{ tipo: 'encolar_producto', agente: 'redactor', producto_id: 'p9' }]);
  });

  it('con las imágenes empezadas, después de la ficha viene su pieza', () => {
    for (const actual of [
      { etapa: 'imagenes', estado: 'activa', rechazos_marca: 0 },
      { etapa: 'revision_imagenes', estado: 'espera_dueno', rechazos_marca: 0 },
    ] as EstadoCoordinador[]) {
      const t = transicion(actual, agregado);
      expect(t.estado).toEqual(actual);
      const lista = transicion(actual, { tipo: 'paso_listo', agente: 'redactor', pendientes: 0, producto_id: 'p9' });
      expect(lista.estado).toEqual(actual);
      expect(lista.acciones).toEqual([{ tipo: 'encolar_producto', agente: 'disenador', producto_id: 'p9' }]);
    }
  });

  it('con el catálogo armado, vuelve a la revisión de imágenes', () => {
    const terminada: EstadoCoordinador = { etapa: 'terminada', estado: 'completada', rechazos_marca: 0 };
    const t = transicion(terminada, agregado);
    expect(t.estado).toEqual({ etapa: 'revision_imagenes', estado: 'espera_dueno', rechazos_marca: 0 });
    expect(t.acciones[0]).toMatchObject({ tipo: 'encolar_producto', agente: 'redactor' });
  });

  it('si la ficha nueva falla en la revisión, se reintenta sin detener nada', () => {
    const revision: EstadoCoordinador = { etapa: 'revision_imagenes', estado: 'espera_dueno', rechazos_marca: 0 };
    const t = transicion(revision, { tipo: 'paso_fallo', agente: 'redactor', producto_id: 'p9', intentos: 1, max_intentos: 3 });
    expect(t).toEqual({ estado: revision, acciones: [{ tipo: 'reintentar', agente: 'redactor', producto_id: 'p9' }] });
    expect(transicion(revision, { tipo: 'paso_fallo', agente: 'redactor', producto_id: 'p9', intentos: 3, max_intentos: 3 }))
      .toEqual({ estado: revision, acciones: [] });
  });

  it('no se agrega antes de las fichas, mientras se arma el catálogo ni si algo falló', () => {
    for (const actual of [
      { etapa: 'estructura', estado: 'activa', rechazos_marca: 0 },
      { etapa: 'exportacion', estado: 'activa', rechazos_marca: 0 },
      { etapa: 'imagenes', estado: 'fallida', rechazos_marca: 0 },
      { etapa: 'terminada', estado: 'cancelada', rechazos_marca: 0 },
    ] as EstadoCoordinador[]) {
      expect(puedeAgregarProductos(actual)).toBe(false);
      expect(() => transicion(actual, agregado)).toThrow(ErrorDeTransicion);
    }
    expect(() => transicion({ etapa: 'exportacion', estado: 'activa', rechazos_marca: 0 }, agregado)).toThrow(/se está armando/);
    expect(puedeAgregarProductos(null)).toBe(false);
  });
});
