import { describe, expect, it } from 'vitest';
import { AltaNegocio, edicionManualDisponible, edicionOfrecidaTrasRechazos } from '@crearticulo/agents';
import negocioDemo from '../../../../fixtures/demo/negocio.json';
import { crearServicioDemo } from './demo.ts';
import { SITUACION_VACIA, type FotosPorProducto, type Servicio, type Situacion } from './tipos.ts';

function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

type Fallo = 'no' | 'una_vez' | 'siempre' | 'ficha' | 'imagen' | 'textos';

async function preparar(simularFallo: Fallo = 'no', alta: unknown = negocioDemo, fotos: FotosPorProducto = {}) {
  const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo });
  const negocio = await servicio.crearNegocio(AltaNegocio.parse(alta), fotos);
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
    expect(edicionOfrecidaTrasRechazos(s.ejecucion!)).toBe(false);

    await servicio.rechazarMarca(negocio.id, propuesta(s).id, 'Tampoco');
    s = await esperarA((x) => x.ejecucion?.rechazos_marca === 3);
    expect(edicionOfrecidaTrasRechazos(s.ejecucion!)).toBe(true);
    expect(edicionManualDisponible(s.ejecucion!)).toBe(true);
    expect(s.marcas).toHaveLength(3);

    const { id: _id, negocio_id: _n, version: _v, estado: _e, feedback: _f, origen: _o, created_at: _c, ...base } = s.marcas[0]!;
    await servicio.guardarMarcaManual(negocio.id, { ...base, tono_voz: 'Como yo hablo con mis clientes de siempre.' });
    s = await esperarA((x) => x.marcas.length === 4);
    expect(propuesta(s)).toMatchObject({ version: 4, origen: 'manual' });

    await servicio.aprobarMarca(negocio.id, propuesta(s).id);
    await esperarA((x) => x.ejecucion?.etapa === 'estructura');
  });

  it('el logo que el dueño sube al iniciar queda para la cabecera de su marca; sin logo, no hay', async () => {
    const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo: 'no' });
    const logo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', { type: 'image/png' });
    const conLogo = await servicio.crearNegocio(AltaNegocio.parse(negocioDemo), {}, logo);
    expect(conLogo.logo_url).toMatch(/^blob:/);
    const sinLogo = await crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo: 'no' }).crearNegocio(AltaNegocio.parse(negocioDemo), {});
    expect(sinLogo.logo_url ?? null).toBeNull();
  });

  it('sin logo al iniciar, el dueño lo sube desde la cabecera y queda en su marca', async () => {
    const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo: 'no' });
    const negocio = await servicio.crearNegocio(AltaNegocio.parse(negocioDemo), {});
    expect(negocio.logo_url ?? null).toBeNull();
    const logo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'logo.png', { type: 'image/png' });
    const url = await servicio.subirLogo(negocio.id, logo);
    expect(url).toMatch(/^blob:/);
    expect((await servicio.negocioActual())?.logo_url).toBe(url);
  });

  it('US-CRE-15: el dueño corrige su WhatsApp y sus redes, y quedan en el negocio', async () => {
    const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo: 'no' });
    const negocio = await servicio.crearNegocio(AltaNegocio.parse(negocioDemo), {});
    const redes = await servicio.guardarRedes(negocio.id, { whatsapp: ' 999 888 777 ', tiktok: '@dulcevalle', instagram: undefined });
    expect(redes).toEqual({ whatsapp: '999 888 777', tiktok: '@dulcevalle' });
    expect((await servicio.negocioActual())?.redes).toEqual(redes);
  });

  it('US-CRE-17: el dueño quita un producto del catálogo y lo vuelve a agregar, sin perderlo', async () => {
    const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo: 'no' });
    const negocio = await servicio.crearNegocio(AltaNegocio.parse(negocioDemo), {});
    const [primero, segundo] = negocio.productos;
    await servicio.cambiarEstadoDeProducto(negocio.id, segundo!.id, 'retirado');
    const sinElSegundo = await servicio.negocioActual();
    expect(sinElSegundo?.productos.map((p) => p.id)).not.toContain(segundo!.id);
    expect(sinElSegundo?.productos[0]?.id).toBe(primero!.id);
    expect(sinElSegundo?.retirados?.map((p) => p.id)).toEqual([segundo!.id]);
    await servicio.cambiarEstadoDeProducto(negocio.id, segundo!.id, 'activo');
    const otraVez = await servicio.negocioActual();
    expect(otraVez?.productos).toHaveLength(negocio.productos.length);
    expect(otraVez?.retirados).toEqual([]);
    await expect(servicio.cambiarEstadoDeProducto(negocio.id, 'no-existe', 'retirado')).rejects.toThrow(/producto/);
  });

  it('el dueño ordena el catálogo y cambia el precio y la insignia de un producto', async () => {
    const { servicio, negocio } = await preparar();
    const ids = negocio.productos.map((p) => p.id);
    const nuevo = [ids[2]!, ids[0]!, ids[1]!, ...ids.slice(3)];
    await servicio.ordenarProductos(negocio.id, nuevo);
    await servicio.editarEtiqueta(negocio.id, ids[0]!, { precio: 49.9, insignia: '  Nuevo  ' });
    const leido = (await servicio.negocioActual())!;
    expect(leido.productos.map((p) => p.id)).toEqual(nuevo);
    const editado = leido.productos.find((p) => p.id === ids[0])!;
    expect([editado.precio, editado.insignia]).toEqual([49.9, 'Nuevo']);
    await servicio.editarEtiqueta(negocio.id, ids[0]!, { precio: null, insignia: 'x'.repeat(40) });
    const corta = (await servicio.negocioActual())!.productos.find((p) => p.id === ids[0])!;
    expect([corta.precio, corta.insignia]).toEqual([null, 'x'.repeat(24)]);
  });

  it('las estructuras de internet se buscan solo cuando el dueño lo pide, y en la demo no cuestan', async () => {
    const { servicio, negocio } = await preparar();
    const antes = await servicio.inspiracionDeInternet(negocio.id, false);
    expect(antes.inspiraciones).toEqual([]);
    expect(antes.costo_usd).toBe(0.008);
    const despues = await servicio.inspiracionDeInternet(negocio.id, true);
    expect(despues.inspiraciones.length).toBeGreaterThan(0);
    expect(despues.costo_usd).toBe(0);
    expect(despues.inspiraciones.every((i) => !('descripcion' in i.receta))).toBe(true);
    expect((await servicio.inspiracionDeInternet(negocio.id, false)).guardadas).toBe(true);
    expect(await servicio.maquetasDelRubro(negocio.id)).toEqual([]);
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

async function hastaLasFichas(simularFallo: Fallo = 'no', alta: unknown = negocioDemo, fotos: FotosPorProducto = {}) {
  const preparado = await preparar(simularFallo, alta, fotos);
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

/** Fotos de prueba para los 9 productos; el servicio de eventos (el décimo) va sin foto. */
const fotosDePrueba: FotosPorProducto = Object.fromEntries(
  Array.from({ length: 9 }, (_, i) => [i, [new File(['foto'], `producto-${i}.jpg`, { type: 'image/jpeg' })]]),
);

const imagenesListas = (s: Situacion) => s.ejecucion?.etapa === 'revision_imagenes' && s.piezas.length === 10;

async function hastaLasImagenes(simularFallo: Fallo = 'no') {
  const preparado = await hastaLasFichas(simularFallo, negocioDemo, fotosDePrueba);
  await preparado.esperarA(fichasListas);
  await preparado.servicio.fichasRevisadas(preparado.negocio.id);
  return preparado;
}

describe('Iteración 3 en modo demo: imágenes', () => {
  it('HU07: cada producto recibe una pieza; sin foto, una pieza con los colores de la marca', async () => {
    const { negocio, esperarA } = await hastaLasImagenes();
    const s = await esperarA(imagenesListas);
    expect(s.ejecucion?.estado).toBe('espera_dueno');
    const deEventos = s.piezas.find((p) => p.producto_id === negocio.productos[9]!.id)!;
    expect(deEventos.composicion.origen).toBe('sin_foto');
    expect(s.piezas.filter((p) => p.composicion.origen === 'agente')).toHaveLength(9);
    expect(s.piezas.every((p) => p.aprobada === null)).toBe(true);
  });

  it('HU07 criterio 3: si el modelo no responde, se usa la foto original', async () => {
    const { negocio, esperarA } = await hastaLasImagenes('imagen');
    const s = await esperarA(imagenesListas);
    const primera = s.piezas.find((p) => p.producto_id === negocio.productos[0]!.id)!;
    expect(primera.composicion.origen).toBe('respaldo');
    expect(primera.composicion.encuadre.zoom).toBe(1);
  });

  it('HU09: aprobar, volver a la original y pedir otra; el catálogo se arma solo con todo decidido', async () => {
    const { servicio, negocio, esperarA } = await hastaLasImagenes();
    let s = await esperarA(imagenesListas);
    const piezaDe = (x: Situacion, i: number) => x.piezas.find((p) => p.producto_id === negocio.productos[i]!.id)!;

    await servicio.decidirPieza(negocio.id, piezaDe(s, 0).id, 'aprobar');
    await servicio.decidirPieza(negocio.id, piezaDe(s, 1).id, 'usar_original');
    s = await esperarA((x) => piezaDe(x, 1).composicion.origen === 'original');
    expect(piezaDe(s, 1).aprobada).toBe(true);
    await expect(servicio.decidirPieza(negocio.id, piezaDe(s, 2).id, 'pedir_otra', '  ')).rejects.toThrow(/qué cambiar/);
    await expect(servicio.imagenesRevisadas(negocio.id)).rejects.toThrow(/Falta decidir/);

    const anterior = piezaDe(s, 2).id;
    await servicio.decidirPieza(negocio.id, anterior, 'pedir_otra', 'Que se vea entera');
    s = await esperarA((x) => piezaDe(x, 2).id !== anterior);
    expect(piezaDe(s, 2).composicion.nota).toContain('como pediste');
    expect(piezaDe(s, 2).aprobada).toBeNull();
    expect(s.ejecucion).toMatchObject({ etapa: 'revision_imagenes', estado: 'espera_dueno' });
    // Una pieza reemplazada ya no se puede decidir.
    await expect(servicio.decidirPieza(negocio.id, anterior, 'aprobar')).rejects.toThrow(/reemplazada/);

    await servicio.aprobarTodasLasPiezas(negocio.id);
    s = await esperarA((x) => x.piezas.every((p) => p.aprobada === true));
    await servicio.imagenesRevisadas(negocio.id);
    s = await esperarA((x) => x.ejecucion !== null && ['exportacion', 'terminada'].includes(x.ejecucion.etapa));
    expect(s.pasos.some((p) => p.agente === 'maquetador')).toBe(true);
  });

  it('el dueño recorta un producto, le cambia el fondo de marca y quita el recorte', async () => {
    const { servicio, negocio, esperarA } = await hastaLasImagenes();
    let s = await esperarA(imagenesListas);
    const piezaDe = (x: Situacion) => x.piezas.find((p) => p.producto_id === negocio.productos[0]!.id)!;
    const id = piezaDe(s).id;

    await expect(servicio.guardarRecorte(negocio.id, id, { fondo: 'color' })).rejects.toThrow(/Primero recorta/);
    await servicio.guardarRecorte(negocio.id, id, { png: new Blob(['png'], { type: 'image/png' }), metodo: 'rapido', fondo: 'estudio' });
    s = await esperarA((x) => piezaDe(x).composicion.recorte?.fondo === 'estudio');
    expect(piezaDe(s).recorte_url).toMatch(/^blob:/);
    const ruta = piezaDe(s).composicion.recorte!.ruta;

    await servicio.guardarRecorte(negocio.id, id, { fondo: 'superficie' });
    s = await esperarA((x) => piezaDe(x).composicion.recorte?.fondo === 'superficie');
    expect(piezaDe(s).composicion.recorte!.ruta).toBe(ruta);
    expect(piezaDe(s).aprobada).toBeNull();

    await servicio.guardarRecorte(negocio.id, id, { fondo: 'superficie', posicion: { x: 0.2, y: -0.1, escala: 1.3 } });
    s = await esperarA((x) => piezaDe(x).composicion.recorte?.posicion?.escala === 1.3);
    expect(piezaDe(s).composicion.recorte!.posicion).toEqual({ x: 0.2, y: -0.1, escala: 1.3 });

    // Cambiar solo el fondo conserva dónde quedó el producto.
    await servicio.guardarRecorte(negocio.id, id, { fondo: 'degradado' });
    s = await esperarA((x) => piezaDe(x).composicion.recorte?.fondo === 'degradado');
    expect(piezaDe(s).composicion.recorte!.posicion).toEqual({ x: 0.2, y: -0.1, escala: 1.3 });

    // Volver al centro no guarda posición.
    await servicio.guardarRecorte(negocio.id, id, { fondo: 'degradado', posicion: { x: 0, y: 0, escala: 1 } });
    s = await esperarA((x) => !piezaDe(x).composicion.recorte?.posicion);
    expect(piezaDe(s).composicion.recorte!.fondo).toBe('degradado');

    // Un recorte nuevo empieza centrado.
    await servicio.guardarRecorte(negocio.id, id, { fondo: 'degradado', posicion: { x: 0.3, y: 0, escala: 0.8 } });
    await esperarA((x) => piezaDe(x).composicion.recorte?.posicion?.x === 0.3);
    await servicio.guardarRecorte(negocio.id, id, { png: new Blob(['png2'], { type: 'image/png' }), metodo: 'rapido', fondo: 'estudio' });
    s = await esperarA((x) => piezaDe(x).composicion.recorte?.fondo === 'estudio');
    expect(piezaDe(s).composicion.recorte!.posicion).toBeUndefined();

    await servicio.guardarRecorte(negocio.id, id, null);
    s = await esperarA((x) => !piezaDe(x).composicion.recorte);
    expect(piezaDe(s).recorte_url ?? null).toBeNull();
  });

  it('un producto sin foto no puede volver a la original', async () => {
    const { servicio, negocio, esperarA } = await hastaLasImagenes();
    const s = await esperarA(imagenesListas);
    const sinFoto = s.piezas.find((p) => p.producto_id === negocio.productos[9]!.id)!;
    await expect(servicio.decidirPieza(negocio.id, sinFoto.id, 'usar_original')).rejects.toThrow(/no tiene foto/);
  });
});

async function hastaElCatalogo(simularFallo: Fallo = 'no') {
  const preparado = await hastaLasImagenes(simularFallo);
  await preparado.esperarA(imagenesListas);
  await preparado.servicio.aprobarTodasLasPiezas(preparado.negocio.id);
  await preparado.servicio.imagenesRevisadas(preparado.negocio.id);
  return preparado;
}

const terminado = (s: Situacion) => s.ejecucion?.etapa === 'terminada' && s.pies !== null;

describe('Iteración 4 en modo demo: descargas', () => {
  it('HU10: el Maquetador escribe un pie por producto y por sección, y el catálogo queda terminado', async () => {
    const { negocio, esperarA } = await hastaElCatalogo();
    const s = await esperarA(terminado);
    expect(s.ejecucion?.estado).toBe('completada');
    expect(s.pies?.origen).toBe('agente');
    expect(Object.keys(s.pies!.productos).sort()).toEqual(negocio.productos.map((p) => p.id).sort());
    expect(Object.keys(s.pies!.secciones)).toHaveLength(4);
  });

  it('si el modelo no responde, los pies salen de la plantilla y nada se traba', async () => {
    const { esperarA } = await hastaElCatalogo('textos');
    const s = await esperarA(terminado);
    expect(s.pies?.origen).toBe('respaldo');
  });

  it('HU10 c4: cada descarga queda registrada con la versión de la marca, y solo con el catálogo terminado', async () => {
    const { servicio, negocio, esperarA } = await hastaLasImagenes();
    await esperarA(imagenesListas);
    await expect(servicio.registrarExportacion(negocio.id, 'pdf', 'catalogo.pdf')).rejects.toThrow(/terminado/);
    await servicio.aprobarTodasLasPiezas(negocio.id);
    await servicio.imagenesRevisadas(negocio.id);
    await esperarA(terminado);
    await expect(servicio.registrarExportacion(negocio.id, 'pdf', 'catalogo-dulce-pacha.pdf')).resolves.toEqual({ marca_version: 1 });
  });
});

describe('US-CRE-21: descripción, productos de marca y fotos encontradas (demo)', () => {
  const alta = {
    negocio: { nombre: 'Celulares Ana', frase: 'Celulares y accesorios con garantía', rubro: 'Tecnología', moneda: 'PEN' },
    productos: [
      {
        tipo: 'producto', nombre: 'Celular A15', precio: 699, notas_dueno: 'Equipo nuevo, liberado, con cargador.',
        es_comercial: true, marca_modelo: 'Samsung Galaxy A15', enlace_oficial: 'https://www.samsung.com/pe/a15/',
      },
      { tipo: 'producto', nombre: 'Audífonos X', precio: 89, es_comercial: true, marca_modelo: 'Marca X' },
      { tipo: 'producto', nombre: 'Funda artesanal', precio: 25 },
      { tipo: 'servicio', nombre: 'Cambio de pantalla', precio: 120 },
    ],
  };

  async function hastaFichas() {
    const preparado = await preparar('no', alta);
    const s = await preparado.esperarA(esperaMarca);
    await preparado.servicio.aprobarMarca(preparado.negocio.id, propuesta(s).id);
    const fichas = await preparado.esperarA((x) => x.ejecucion?.etapa === 'fichas' && x.catalogo.fichas.length === 4 && x.ejecucion.estado === 'espera_dueno');
    return { ...preparado, fichas };
  }

  it('solo busca los productos de marca, y las fichas esperan a que terminen las búsquedas', async () => {
    const { negocio, fichas, historial } = await hastaFichas();
    const buscados = fichas.pasos.filter((p) => p.agente === 'buscador').map((p) => p.producto_id);
    expect(buscados).toEqual([negocio.productos[0]!.id, negocio.productos[1]!.id]);
    // Ninguna ficha se escribió antes de que terminara la última búsqueda.
    const primeraFicha = historial.findIndex((s) => s.pasos.some((p) => p.agente === 'redactor'));
    expect(historial[primeraFicha]!.pasos.filter((p) => p.agente === 'buscador').every((p) => p.estado === 'listo')).toBe(true);
  });

  it('con el enlace de la marca propone fotos con su fuente y marca los datos de la página para confirmar', async () => {
    const { negocio, fichas } = await hastaFichas();
    const [celular, audifonos] = negocio.productos;
    expect(fichas.busquedas[celular!.id]).toMatchObject({ estado: 'listo', fuente: { dominio: 'samsung.com' } });
    // Sin enlace, la búsqueda con la marca y el modelo trae la página de la marca y sus fotos.
    expect(fichas.busquedas[audifonos!.id]).toMatchObject({ estado: 'listo', fuente: { dominio: 'marca.com' } });
    const fotosDeAudifonos = fichas.imagenes_encontradas.filter((i) => i.producto_id === audifonos!.id);
    expect(fotosDeAudifonos).toHaveLength(3);
    expect(fotosDeAudifonos.every((f) => f.origen === 'buscador_web' && f.pagina_url.startsWith('https://www.marca.com/'))).toBe(true);
    const fotos = fichas.imagenes_encontradas.filter((i) => i.producto_id === celular!.id);
    expect(fotos).toHaveLength(2);
    expect(fotos.every((f) => f.estado === 'propuesta' && f.pagina_url === 'https://www.samsung.com/pe/a15/' && f.de_la_marca)).toBe(true);

    const ficha = fichas.catalogo.fichas.find((f) => f.producto_id === celular!.id)!;
    expect(ficha.descripcion).toBe('Equipo nuevo, liberado, con cargador.');
    expect(ficha.no_confirmados.some((d) => d.motivo.includes('Lo encontramos en samsung.com'))).toBe(true);
    expect(fichas.fotos_de_la_marca).toEqual({});
  });

  it('anota el costo de cada paso: Gemini en todos y una búsqueda de Tavily por producto sin enlace', async () => {
    const { servicio, negocio, fichas } = await hastaFichas();
    const costos = await servicio.costos(negocio.id);
    const busquedas = costos.filter((c) => c.servicio === 'tavily');
    expect(busquedas).toHaveLength(1);
    expect(busquedas[0]).toMatchObject({ agente: 'buscador', tipo: 'busqueda', costo_usd: 0.008 });
    const listos = fichas.pasos.filter((p) => p.estado === 'listo').length;
    expect(costos.filter((c) => c.servicio === 'gemini')).toHaveLength(listos);
    // Los textos van con la clave gratuita: cuestan 0 y quedan marcados.
    expect(costos.filter((c) => c.servicio === 'gemini').every((c) => c.gratuita === true && c.costo_usd === 0)).toBe(true);
  });

  it('una foto se usa solo si el dueño la elige, y solo una por producto', async () => {
    const { servicio, negocio, esperarA, fichas } = await hastaFichas();
    const celular = negocio.productos[0]!.id;
    const [primera, segunda] = fichas.imagenes_encontradas.filter((i) => i.producto_id === celular);
    await servicio.decidirImagenEncontrada(negocio.id, primera!.id, 'usar');
    let s = await esperarA((x) => x.fotos_de_la_marca[celular] === primera!.imagen_url);
    await servicio.decidirImagenEncontrada(negocio.id, segunda!.id, 'usar');
    s = await esperarA((x) => x.fotos_de_la_marca[celular] === segunda!.imagen_url);
    expect(s.imagenes_encontradas.find((i) => i.id === primera!.id)?.estado).toBe('propuesta');
    await servicio.decidirImagenEncontrada(negocio.id, segunda!.id, 'descartar');
    s = await esperarA((x) => !x.fotos_de_la_marca[celular]);
    expect(s.imagenes_encontradas.find((i) => i.id === segunda!.id)?.estado).toBe('descartada');

    await servicio.fichasRevisadas(negocio.id);
    await esperarA((x) => x.ejecucion?.etapa !== 'fichas');
    await expect(servicio.decidirImagenEncontrada(negocio.id, primera!.id, 'usar')).rejects.toThrow(/antes de que el Diseñador/);
  });
});

describe('Nivel de detalle y escenas con IA en modo demo', () => {
  it('el dueño elige el nivel al generar, crea hasta 3 escenas de un producto y usa una en el catálogo', async () => {
    const { servicio, negocio, esperarA } = await hastaLasImagenes();
    let s = await esperarA(imagenesListas);
    const producto = negocio.productos[0]!;
    const piezaDe = (x: Situacion) => x.piezas.find((p) => p.producto_id === producto.id)!;

    expect(negocio.nivel_detalle).toBe('detallado');
    expect((await servicio.modelosDisponibles())?.maximo).toEqual({ escenas: true });

    await servicio.generarEscena(negocio.id, producto.id, 'sobre una mesa de madera', 'maximo');
    // El nivel elegido al generar queda como el último usado.
    expect((await servicio.negocioActual())?.nivel_detalle).toBe('maximo');
    s = await esperarA((x) => (x.escenas?.[producto.id]?.length ?? 0) === 1);
    const primera = s.escenas![producto.id]![0]!;
    expect(primera).toMatchObject({ estado: 'lista', nivel: 'maximo', modelo: 'gemini-3-pro-image', idea: 'sobre una mesa de madera', costo_usd: 0 });
    expect(primera.url).toMatch(/^data:image\/svg\+xml/);

    await servicio.usarEscena(negocio.id, piezaDe(s).id, primera.id);
    s = await esperarA((x) => piezaDe(x).composicion.escena?.id === primera.id);
    expect(piezaDe(s).escena_url).toMatch(/^data:image/);

    await servicio.generarEscena(negocio.id, producto.id);
    await servicio.generarEscena(negocio.id, producto.id);
    await expect(servicio.generarEscena(negocio.id, producto.id)).rejects.toThrow(/ya tiene 3 escenas/);

    await servicio.usarEscena(negocio.id, piezaDe(s).id, null);
    s = await esperarA((x) => !piezaDe(x).composicion.escena);
    expect(piezaDe(s).escena_url).toBeUndefined();
  });
});

describe('Productos guardados sin imagen en modo demo: buscar o subir una foto', () => {
  it('en la revisión, el dueño busca fotos, elige una y el Diseñador prepara la imagen con ella', async () => {
    const { servicio, negocio, esperarA } = await hastaLasImagenes();
    let s = await esperarA(imagenesListas);
    const producto = negocio.productos[9]!;
    const piezaDe = (x: Situacion) => x.piezas.find((p) => p.producto_id === producto.id)!;
    expect(piezaDe(s).composicion.origen).toBe('sin_foto');

    const busqueda = await servicio.buscarFotos(negocio.id, producto.id, 'evento con mesas decoradas');
    expect(busqueda).toMatchObject({ encontradas: 3, restantes: 2, descontada: true });
    s = await esperarA((x) => x.imagenes_encontradas.filter((i) => i.producto_id === producto.id).length === 3);
    expect(s.busquedas_de_fotos?.[producto.id]).toBe(1);
    const costos = await servicio.costos(negocio.id);
    expect(costos.filter((c) => c.agente === 'fotos' && c.servicio === 'tavily')).toHaveLength(1);

    const elegida = s.imagenes_encontradas.find((i) => i.producto_id === producto.id)!;
    expect(await servicio.usarFotoEncontrada(negocio.id, elegida.id)).toBe('rehaciendo');
    s = await esperarA((x) => piezaDe(x).composicion.origen !== 'sin_foto' && x.ejecucion?.estado === 'espera_dueno');
    expect(piezaDe(s).aprobada).toBeNull();
    expect(s.fotos_de_la_marca[producto.id]).toBe(elegida.imagen_url);
  });

  it('en la revisión, el dueño crea una imagen con IA y la usa como foto del producto', async () => {
    const { servicio, negocio, esperarA } = await hastaLasImagenes();
    let s = await esperarA(imagenesListas);
    const producto = negocio.productos[9]!;
    const piezaDe = (x: Situacion) => x.piezas.find((p) => p.producto_id === producto.id)!;
    await servicio.generarEscena(negocio.id, producto.id, 'mesas decoradas para un cumpleaños');
    s = await esperarA((x) => (x.escenas?.[producto.id]?.length ?? 0) === 1);
    const creada = s.escenas![producto.id]![0]!;
    expect(await servicio.usarEscenaComoFoto(negocio.id, creada.id)).toBe('rehaciendo');
    s = await esperarA((x) => piezaDe(x).composicion.origen !== 'sin_foto' && x.ejecucion?.estado === 'espera_dueno');
    expect(s.fotos_con_ia?.[producto.id]).toMatch(/^data:image/);
  });

  it('tope de 3 búsquedas por producto', async () => {
    const { servicio, negocio, esperarA } = await hastaLasImagenes();
    await esperarA(imagenesListas);
    const producto = negocio.productos[9]!;
    for (let i = 0; i < 3; i += 1) await servicio.buscarFotos(negocio.id, producto.id);
    await expect(servicio.buscarFotos(negocio.id, producto.id)).rejects.toThrow(/Ya buscaste 3 veces/);
  });

  it('con el catálogo terminado, la foto que sube el dueño entra lista con la plantilla de su marca', async () => {
    const { servicio, negocio, esperarA } = await hastaElCatalogo();
    let s = await esperarA(terminado);
    const producto = negocio.productos[9]!;
    const piezaDe = (x: Situacion) => x.piezas.find((p) => p.producto_id === producto.id)!;

    await expect(servicio.subirFotoDeProducto(negocio.id, producto.id, new File(['x'], 'foto.gif', { type: 'image/gif' })))
      .rejects.toThrow(/JPG, PNG o WEBP/);
    const foto = new File(['foto'], 'evento.jpg', { type: 'image/jpeg' });
    expect(await servicio.subirFotoDeProducto(negocio.id, producto.id, foto)).toBe('lista');
    s = await esperarA((x) => piezaDe(x).composicion.origen === 'original');
    expect(piezaDe(s).aprobada).toBe(true);
    expect(s.fotos_subidas?.[producto.id]).toBeTruthy();
    expect(s.ejecucion).toMatchObject({ etapa: 'terminada', estado: 'completada' });
  });
});

describe('El dueño agrega productos desde el catálogo (demo)', () => {
  it('en la revisión de fichas, el producto nuevo recibe su ficha en la sección elegida y la revisión vuelve a esperar', async () => {
    const { servicio, negocio, esperarA } = await hastaLasFichas();
    let s = await esperarA(fichasListas);
    const seccion = s.catalogo.categorias[0]!;
    const nuevo = await servicio.agregarProducto(negocio.id, { tipo: 'producto', nombre: 'Funda de silicona', precio: 25, categoria_id: seccion.id });
    expect(nuevo).toMatchObject({ nombre: 'Funda de silicona', precio: 25 });
    expect((await servicio.negocioActual())!.productos.at(-1)!.id).toBe(nuevo.id);
    s = await esperarA((x) => x.catalogo.fichas.some((f) => f.producto_id === nuevo.id) && x.ejecucion?.estado === 'espera_dueno');
    expect(s.catalogo.fichas.find((f) => f.producto_id === nuevo.id)).toMatchObject({ nombre: 'Funda de silicona', categoria_id: seccion.id });
    expect(s.ejecucion?.etapa).toBe('fichas');
  });

  it('con el catálogo armado, la ficha y la imagen nuevas vuelven a la revisión, y al aprobarlas se arma otra vez', async () => {
    const { servicio, negocio, esperarA } = await hastaElCatalogo();
    await esperarA(terminado);
    const nuevo = await servicio.agregarProducto(negocio.id, { tipo: 'servicio', nombre: 'Instalación a domicilio', precio: null });
    let s = await esperarA((x) => x.piezas.some((p) => p.producto_id === nuevo.id));
    expect(s.ejecucion).toMatchObject({ etapa: 'revision_imagenes', estado: 'espera_dueno' });
    expect(s.catalogo.fichas.some((f) => f.producto_id === nuevo.id)).toBe(true);
    await servicio.aprobarTodasLasPiezas(negocio.id);
    await servicio.imagenesRevisadas(negocio.id);
    s = await esperarA(terminado);
    expect(s.ejecucion?.etapa).toBe('terminada');
  });

  it('busca la foto con el nombre y la descripción, y la elegida queda como foto ilustrativa del producto', async () => {
    const { servicio, negocio, esperarA } = await hastaLasFichas();
    await esperarA(fichasListas);
    const { fotos, consulta, restantes } = await servicio.buscarFotosParaNuevo(negocio.id, { nombre: 'Funda de silicona', notas: 'Funda azul para iPhone 15' });
    expect(consulta).toBe('Funda de silicona Funda azul para iPhone 15');
    expect(fotos.length).toBeGreaterThan(0);
    expect(restantes).toBeGreaterThan(0);
    const nuevo = await servicio.agregarProducto(negocio.id, { tipo: 'producto', nombre: 'Funda de silicona', precio: 25, foto_encontrada: fotos[0] });
    expect(nuevo).toMatchObject({ foto_url: fotos[0]!.imagen_url, foto_ilustrativa: true });
    const conIa = await servicio.agregarProducto(negocio.id, { tipo: 'producto', nombre: 'Mica templada', precio: 10, foto_con_ia: true });
    expect(conIa.foto_url).toMatch(/^data:image\/svg\+xml/);
  });

  it('pide un nombre, revisa el precio y no deja agregar mientras se arma el catálogo', async () => {
    const { servicio, negocio, esperarA } = await hastaLasFichas();
    await esperarA(fichasListas);
    await expect(servicio.agregarProducto(negocio.id, { tipo: 'producto', nombre: '  ', precio: null })).rejects.toThrow('Falta el nombre');
    await expect(servicio.agregarProducto(negocio.id, { tipo: 'producto', nombre: 'Cable', precio: -1 })).rejects.toThrow('negativo');
    const otro = await preparar();
    await otro.esperarA(esperaMarca);
    await expect(otro.servicio.agregarProducto(otro.negocio.id, { tipo: 'producto', nombre: 'Cable', precio: 5 })).rejects.toThrow('Todavía no');
  });

  it('agrega varios productos a la vez: con su sección y su nombre comercial, y uno que falla no detiene a los demás', async () => {
    const { servicio, negocio, esperarA } = await hastaLasFichas();
    const s = await esperarA(fichasListas);
    const seccion = s.catalogo.categorias[0]!;
    const resultados = await servicio.agregarProductos(negocio.id, [
      { tipo: 'producto', nombre: 'Audífonos', precio: 120, categoria_id: seccion.id, marca_modelo: 'JBL Tune 520' },
      { tipo: 'producto', nombre: '  ', precio: null },
      { tipo: 'producto', nombre: 'Funda', precio: 25 },
    ]);
    expect(resultados.map((r) => r.nombre)).toEqual(['Audífonos', '', 'Funda']);
    expect(resultados[0]!.producto).toMatchObject({ nombre: 'Audífonos', es_comercial: true, marca_modelo: 'JBL Tune 520' });
    expect(resultados[1]!.error).toMatch('Falta el nombre');
    expect(resultados[2]!.producto).toMatchObject({ nombre: 'Funda', es_comercial: false, marca_modelo: null });
    const productos = (await servicio.negocioActual())!.productos.map((p) => p.nombre);
    expect(productos.slice(-2)).toEqual(['Audífonos', 'Funda']);
    const conFichas = await esperarA((x) => resultados.every((r) => !r.producto || x.catalogo.fichas.some((f) => f.producto_id === r.producto!.id)));
    expect(conFichas.catalogo.fichas.find((f) => f.producto_id === resultados[0]!.producto!.id)?.categoria_id).toBe(seccion.id);
  });
});
