import { describe, expect, it } from 'vitest';
import {
  definirEstiloFotografico,
  estiloFotograficoVigente,
  fotosParaElDirector,
  FOTOS_PARA_EL_DIRECTOR,
  generarImagenGemini,
  INSTRUCCIONES_DE_FIDELIDAD,
  INSTRUCCIONES_DEL_DIRECTOR,
  instruccionesDeEscena,
  mensajeDelDirector,
  normalizarRevision,
  primeraEscenaAprobada,
  revisarFidelidad,
  type ClienteModelo,
} from '../src/index.ts';

const estilo = {
  fondo: 'superficie mate gris cálido con pared lisa del mismo tono',
  luz: 'luz de estudio suave desde arriba a la izquierda',
  sombras: 'sombra corta y difusa bajo el producto',
  encuadre: 'producto centrado en tres cuartos con aire alrededor',
  tonos: 'neutros cálidos y colores fieles',
  descripcion: 'Tus productos se verán sobre un fondo gris cálido, como de una sola sesión.',
};

function cliente(respuestas: string[]): ClienteModelo & { pedidos: { sistema: string; mensaje: string; imagenes?: unknown[] }[] } {
  const pedidos: { sistema: string; mensaje: string; imagenes?: unknown[] }[] = [];
  return {
    pedidos,
    async completar(p) {
      pedidos.push(p);
      return respuestas.shift() ?? '';
    },
  };
}

const entrada = {
  negocio: { nombre: 'Tech Lía', rubro: 'Accesorios tecnológicos' },
  marca: { estilo: 'moderno', paleta: [{ rol: 'primario', hex: '#111111' }, { rol: 'acento', hex: '#00A3FF' }] },
  productos: ['Audífonos', 'Cargador', 'Mouse'],
  imagenes: [{ mime: 'image/jpeg', base64: 'AAAA' }, { mime: 'image/png', base64: 'BBBB' }],
};

describe('director de fotografía', () => {
  it('fija un estilo con las fotos del negocio y lo pide como un director de e-commerce', async () => {
    const c = cliente(['```json\n' + JSON.stringify(estilo) + '\n```']);
    const { estilo: leido, llamadas } = await definirEstiloFotografico(c, entrada);
    expect(llamadas).toBe(1);
    expect(leido.fondo).toContain('gris cálido');
    expect(c.pedidos[0]!.imagenes).toEqual(entrada.imagenes);
    expect(c.pedidos[0]!.sistema).toBe(INSTRUCCIONES_DEL_DIRECTOR);
    expect(INSTRUCCIONES_DEL_DIRECTOR).toContain('director de fotografía especializado en comercio electrónico');
    expect(INSTRUCCIONES_DEL_DIRECTOR).toContain('intactas');
    expect(c.pedidos[0]!.mensaje).toContain('las fotos de 2 productos');
    expect(c.pedidos[0]!.mensaje).toContain('Audífonos, Cargador, Mouse');
  });

  it('sin fotos define el estilo con el rubro y la marca', () => {
    expect(mensajeDelDirector({ ...entrada, imagenes: [] })).toContain('Todavía no hay fotos');
  });

  it('pide una vez más si la respuesta no sirve, y luego se rinde', async () => {
    expect((await definirEstiloFotografico(cliente(['no', JSON.stringify(estilo)]), entrada)).llamadas).toBe(2);
    await expect(definirEstiloFotografico(cliente(['no', '{"fondo":"x"}']), entrada)).rejects.toThrow(/formato esperado/);
  });

  it('usa el estilo guardado con la marca y lo vuelve a definir solo si hace falta', () => {
    const guardado = { ...estilo, fotos: 3, definido_el: '2026-12-12T08:00:00Z' };
    expect(estiloFotograficoVigente(guardado, 5)?.fondo).toBe(estilo.fondo);
    expect(estiloFotograficoVigente(null, 5)).toBeNull();
    expect(estiloFotograficoVigente({ fondo: 'roto' }, 5)).toBeNull();
    // Se definió sin fotos y ahora hay: se vuelve a mirar.
    expect(estiloFotograficoVigente({ ...guardado, fotos: 0 }, 2)).toBeNull();
    expect(estiloFotograficoVigente({ ...guardado, fotos: 0 }, 0)?.luz).toBe(estilo.luz);
  });

  it('mira una foto por producto, la del dueño primero, en el orden del catálogo', () => {
    const fotos = [
      { producto_id: 'b', ruta: 'b-internet.jpg', tipo: 'ilustrativa', procedencia: 'internet', aprobada: true, created_at: '2026-12-11T01:00:00Z' },
      { producto_id: 'b', ruta: 'b-dueno.jpg', tipo: 'original', procedencia: 'dueno', aprobada: null, created_at: '2026-12-11T02:00:00Z' },
      { producto_id: 'a', ruta: 'a-sin-aprobar.jpg', tipo: 'ilustrativa', procedencia: 'internet', aprobada: false, created_at: '2026-12-11T01:00:00Z' },
      { producto_id: 'c', ruta: 'c-internet.jpg', tipo: 'ilustrativa', procedencia: 'internet', aprobada: true, created_at: '2026-12-11T01:00:00Z' },
    ];
    expect(fotosParaElDirector(fotos, ['c', 'a', 'b']).map((f) => f.ruta)).toEqual(['c-internet.jpg', 'b-dueno.jpg']);
    const muchas = Array.from({ length: 9 }, (_, i) => ({ producto_id: `p${i}`, ruta: `${i}.jpg`, tipo: 'original', created_at: '2026-12-11T00:00:00Z' }));
    expect(fotosParaElDirector(muchas, muchas.map((f) => f.producto_id))).toHaveLength(FOTOS_PARA_EL_DIRECTOR);
  });
});

describe('estilo del catálogo y escena de referencia en la escena', () => {
  const torta = {
    negocio: { nombre: 'Dulce Pacha', rubro: 'Pastelería' },
    marca: { estilo: 'cálido', paleta: [{ rol: 'primario', hex: '#5B3A29' }] },
    producto: { nombre: 'Torta de chocolate', tipo: 'producto' as const },
    anteriores: 0,
  };

  it('lleva la luz, las sombras, el encuadre y los tonos del director, y su fondo en estudio', () => {
    const estudio = instruccionesDeEscena({ ...torta, formato: 'ficha', estiloFotografico: estilo }, 'estudio');
    expect(estudio).toContain('misma sesión de fotos');
    expect(estudio).toContain(`fondo: ${estilo.fondo}`);
    expect(estudio).toContain(`luz: ${estilo.luz}`);
    expect(estudio).toContain(`tonos: ${estilo.tonos}`);
    // Con ambiente del rubro o una idea del dueño, el fondo no lo pone el director.
    expect(instruccionesDeEscena({ ...torta, estiloFotografico: estilo }, 'ambiente')).not.toContain(`fondo: ${estilo.fondo}`);
    expect(instruccionesDeEscena({ ...torta, estiloFotografico: estilo, idea: 'en la playa' }, 'estudio')).not.toContain(`fondo: ${estilo.fondo}`);
    expect(instruccionesDeEscena(torta, 'estudio')).not.toContain('misma sesión de fotos');
  });

  it('con una escena aprobada de referencia, copia su estilo y no su producto', () => {
    const texto = instruccionesDeEscena({ ...torta, conReferenciaDeEstilo: true }, 'estudio');
    expect(texto).toContain('Usa la primera imagen adjunta como referencia exacta');
    expect(texto).toContain('La segunda imagen adjunta es otra foto ya aprobada del mismo catálogo');
    expect(texto).toContain('No copies su producto');
    const sinFoto = instruccionesDeEscena({ ...torta, sinReferencia: true, conReferenciaDeEstilo: true }, 'estudio');
    expect(sinFoto).toContain('La imagen adjunta es otra foto ya aprobada');
    expect(instruccionesDeEscena(torta, 'estudio')).toContain('Usa la imagen adjunta como referencia exacta');
  });

  it('manda a Gemini la foto del producto primero y la escena de referencia después', async () => {
    let cuerpo: { contents: { parts: Record<string, unknown>[] }[] } = { contents: [] };
    const f = (async (_url: string | URL | Request, init?: RequestInit) => {
      cuerpo = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }] } }] }), { status: 200 });
    }) as typeof fetch;
    await generarImagenGemini({
      clave: 'c', modelo: 'gemini-3.1-flash-image', fetch: f, instrucciones: 'Crea',
      referencia: { mime: 'image/jpeg', base64: 'FOTO' }, referenciaDeEstilo: { mime: 'image/png', base64: 'ESCENA' },
    });
    const partes = cuerpo.contents[0]!.parts;
    expect(partes.map((p) => (p.inline_data as { data?: string } | undefined)?.data ?? p.text)).toEqual(['FOTO', 'ESCENA', 'Crea']);
  });

  it('la referencia es la primera escena que el dueño aprobó de otro producto', () => {
    const escenas = [
      { id: 'e1', producto_id: 'p1', ruta: 'r1.png', estado: 'lista', created_at: '2026-12-12T01:00:00Z' },
      { id: 'e2', producto_id: 'p2', ruta: 'r2.png', estado: 'lista', created_at: '2026-12-12T02:00:00Z' },
      { id: 'e3', producto_id: 'p3', ruta: 'r3.png', estado: 'lista', created_at: '2026-12-12T03:00:00Z' },
      { id: 'e4', producto_id: 'p2', ruta: null, estado: 'fallida', created_at: '2026-12-12T00:00:00Z' },
    ];
    // e1 no se aprobó; e3 se usó como foto y e2 en una imagen del catálogo: gana la más antigua.
    expect(primeraEscenaAprobada(escenas, { ids: ['e2', 'e4'], rutas: ['r3.png'] }, 'p9')?.id).toBe('e2');
    // Nunca una del mismo producto.
    expect(primeraEscenaAprobada(escenas, { ids: ['e2'], rutas: [] }, 'p2')).toBeNull();
    expect(primeraEscenaAprobada(escenas, { ids: [], rutas: [] }, 'p9')).toBeNull();
  });
});

describe('revisión de fidelidad', () => {
  const original = { mime: 'image/jpeg', base64: 'ORIGINAL' };
  const generada = { mime: 'image/png', base64: 'NUEVA' };
  const producto = { nombre: 'Mouse inalámbrico', tipo: 'producto' as const };

  it('compara la original y la nueva, en ese orden, y avisa en palabras simples si cambió', async () => {
    const c = cliente([JSON.stringify({ fiel: false, cambios: ['La rueda pasó de negra a roja', 'Falta el logo'], aviso: 'Revisa esta imagen antes de usarla: la rueda salió roja y no aparece el logo.' })]);
    const { revision } = await revisarFidelidad(c, { producto, original, generada });
    expect(revision.fiel).toBe(false);
    expect(revision.aviso).toContain('Revisa esta imagen');
    expect(c.pedidos[0]!.imagenes).toEqual([original, generada]);
    expect(c.pedidos[0]!.sistema).toBe(INSTRUCCIONES_DE_FIDELIDAD);
    expect(INSTRUCCIONES_DE_FIDELIDAD).toMatch(/forma.*colores.*botones.*etiquetas/s);
    expect(INSTRUCCIONES_DE_FIDELIDAD).toContain('Que cambien el fondo, la luz, el ángulo');
  });

  it('un producto fiel no lleva aviso, y uno que cambió siempre lleva uno', async () => {
    const { revision } = await revisarFidelidad(cliente([JSON.stringify({ fiel: true, cambios: ['nada'], aviso: 'todo bien' })]), { producto, original, generada });
    expect(revision).toEqual({ fiel: true, cambios: [], aviso: null });
    expect(normalizarRevision({ fiel: false, cambios: ['La tapa salió gris.'], aviso: null }).aviso)
      .toBe('Revisa esta imagen antes de usarla: la tapa salió gris.');
    expect(normalizarRevision({ fiel: false, cambios: [], aviso: '' }).aviso).toContain('puede verse distinto');
  });

  it('pide una vez más si la respuesta no sirve, y luego se rinde', async () => {
    expect((await revisarFidelidad(cliente(['x', '{"fiel":true}']), { producto, original, generada })).llamadas).toBe(2);
    await expect(revisarFidelidad(cliente(['x', '{"fiel":"tal vez"}']), { producto, original, generada })).rejects.toThrow(/formato esperado/);
  });
});
