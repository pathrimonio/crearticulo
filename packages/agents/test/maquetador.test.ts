import { describe, expect, it } from 'vitest';
import {
  armarSecciones,
  clienteGrabado,
  construirEntradaMaquetador,
  contactoDe,
  escribirPies,
  hashtag,
  PIE_MAXIMO,
  PIE_MINIMO,
  piesDeRespaldo,
  productosEnOrden,
  puedeExportar,
  SIN_SECCION,
  textoDePrecio,
  transicion,
  type ClienteModelo,
} from '../src/index.ts';
import { catalogoDemo, grabadasMaquetador, texto } from './datos.ts';

const entrada = () => construirEntradaMaquetador(catalogoDemo());

describe('HU10: el orden del catálogo', () => {
  it('agrupa por sección, con las subcategorías dentro y en el orden de carga', () => {
    const c = catalogoDemo();
    const secciones = armarSecciones(c.categorias, c.fichas, c.productos.map((p) => p.id));
    expect(secciones.map((s) => s.nombre)).toEqual(['Tortas', 'Postres individuales y por porción', 'Dulces para regalar', 'Para eventos']);
    // Tortas: primero las horneadas (0 y 5) y luego las heladas (2 y 8).
    expect(secciones[0]!.fichas.map((f) => f.producto_id)).toEqual(['p0', 'p5', 'p2', 'p8']);
    expect(secciones.flatMap((s) => s.fichas)).toHaveLength(10);
  });

  it('lo que no tiene sección va al final, y las secciones vacías no aparecen', () => {
    const categorias = [{ id: 'a', nombre: 'A', orden: 0, padre_id: null }, { id: 'b', nombre: 'Vacía', orden: 1, padre_id: null }];
    const fichas = [{ producto_id: 'x', categoria_id: null }, { producto_id: 'y', categoria_id: 'a' }, { producto_id: 'z', categoria_id: 'borrada' }];
    const secciones = armarSecciones(categorias, fichas, ['x', 'y', 'z']);
    expect(secciones.map((s) => s.id)).toEqual(['a', SIN_SECCION]);
    expect(secciones[1]!.fichas.map((f) => f.producto_id)).toEqual(['x', 'z']);
  });

  it('deja fuera las fichas de productos retirados', () => {
    const secciones = armarSecciones([], [{ producto_id: 'x', categoria_id: null }], []);
    expect(secciones).toEqual([]);
  });
});

describe('HU10: el Maquetador escribe los pies de publicación', () => {
  it('arma la entrada con precios en soles, servicios marcados y cómo contactar', () => {
    const e = entrada();
    expect(e.negocio.contacto).toBe('WhatsApp +51 900 000 000 o Instagram @dulcepacha');
    expect(productosEnOrden(e)).toHaveLength(10);
    expect(productosEnOrden(e).at(-1)).toMatchObject({ tipo: 'servicio', precio: null });
    expect(textoDePrecio(75)).toMatch(/S\/\s?75\.00/);
    expect(textoDePrecio(null)).toBe('Consultar precio');
  });

  it('usa la respuesta grabada y deja un pie por cada producto y cada sección', async () => {
    const { pies, llamadas, error } = await escribirPies(entrada(), clienteGrabado([texto(grabadasMaquetador)]));
    expect(error).toBeUndefined();
    expect(llamadas).toBe(1);
    expect(pies.origen).toBe('agente');
    expect(Object.keys(pies.productos).sort()).toEqual(catalogoDemo().productos.map((p) => p.id).sort());
    expect(Object.keys(pies.secciones)).toHaveLength(4);
    expect(pies.productos.p5).toContain('lúcuma');
    expect(pies.portada).toContain('@dulcepacha');
  });

  it('pide corregir si falta un producto, y si sigue mal usa la plantilla', async () => {
    const incompleta = { ...grabadasMaquetador, productos: grabadasMaquetador.productos.slice(1) };
    const corregida = await escribirPies(entrada(), clienteGrabado([texto(incompleta), texto(grabadasMaquetador)]));
    expect(corregida.llamadas).toBe(2);
    expect(corregida.pies.origen).toBe('agente');

    const mal = await escribirPies(entrada(), clienteGrabado([texto(incompleta), texto(incompleta)]));
    expect(mal.llamadas).toBe(2);
    expect(mal.pies.origen).toBe('respaldo');
    expect(mal.error).toBe('El Maquetador no devolvió pies válidos');
    expect(Object.keys(mal.pies.productos)).toHaveLength(10);
  });

  it('si el modelo no responde, la exportación no se traba: usa la plantilla', async () => {
    const caido: ClienteModelo = { completar: () => Promise.reject(new Error('sin conexión')) };
    const { pies, llamadas } = await escribirPies(entrada(), caido);
    expect(pies.origen).toBe('respaldo');
    expect(llamadas).toBe(1);
  });

  it('los pies de la plantilla respetan los límites y llevan hashtags sin tildes', () => {
    const pies = piesDeRespaldo(entrada());
    const todos = [pies.portada, ...Object.values(pies.secciones), ...Object.values(pies.productos)];
    for (const pie of todos) {
      expect(pie.length).toBeGreaterThanOrEqual(PIE_MINIMO);
      expect(pie.length).toBeLessThanOrEqual(PIE_MAXIMO);
    }
    expect(pies.productos.p9).toContain('Escríbenos para cotizar');
    expect(pies.productos.p0).toContain('#cumpleanos');
    expect(hashtag('Fruta de temporada')).toBe('#frutadetemporada');
    expect(hashtag('###')).toBe('');
  });

  it('recorta una descripción muy larga sin pasarse del límite', () => {
    const e = entrada();
    e.secciones[0]!.productos[0]!.descripcion = 'Muy rica. '.repeat(200);
    expect(piesDeRespaldo(e).productos.p0!.length).toBeLessThanOrEqual(PIE_MAXIMO);
  });

  it('sin redes no inventa un contacto', () => {
    expect(contactoDe({})).toBeUndefined();
    expect(contactoDe({ instagram: 'dulcepacha' })).toBe('Instagram @dulcepacha');
  });
});

describe('HU10: el coordinador cierra el catálogo', () => {
  it('cuando el Maquetador termina, el catálogo queda listo para descargar', () => {
    const t = transicion({ etapa: 'exportacion', estado: 'activa', rechazos_marca: 0 }, { tipo: 'paso_listo', agente: 'maquetador' });
    expect(t.estado).toMatchObject({ etapa: 'terminada', estado: 'completada' });
    expect(t.acciones).toEqual([]);
    expect(puedeExportar(t.estado)).toBe(true);
    expect(puedeExportar({ etapa: 'exportacion', estado: 'activa', rechazos_marca: 0 })).toBe(false);
  });

  it('un Maquetador que termina fuera de la exportación no cambia nada', () => {
    expect(() => transicion({ etapa: 'revision_imagenes', estado: 'espera_dueno', rechazos_marca: 0 }, { tipo: 'paso_listo', agente: 'maquetador' }))
      .toThrow('fuera de la etapa de exportación');
  });

  it('si el Maquetador falla se reintenta y, al agotar los intentos, se avisa', () => {
    const exportando = { etapa: 'exportacion' as const, estado: 'activa' as const, rechazos_marca: 0 };
    expect(transicion(exportando, { tipo: 'paso_fallo', agente: 'maquetador', intentos: 1, max_intentos: 3 }).acciones)
      .toEqual([{ tipo: 'reintentar', agente: 'maquetador' }]);
    expect(transicion(exportando, { tipo: 'paso_fallo', agente: 'maquetador', intentos: 3, max_intentos: 3 }).estado.estado).toBe('fallida');
  });
});
