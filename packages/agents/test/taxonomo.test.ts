import { describe, expect, it } from 'vitest';
import {
  aplanarClasificacion,
  clasificarCatalogo,
  clienteGrabado,
  construirEntradaTaxonomo,
  ErrorDeAgente,
  esquemaClasificacion,
  normalizarTag,
  TAGS_MAXIMOS,
  TAGS_MINIMOS,
} from '../src/index.ts';
import { demo, grabadas, texto } from './datos.ts';

const entrada = () => construirEntradaTaxonomo(demo.negocio, demo.productos, 'Cálido y de casa');
const copia = () => structuredClone(grabadas.taxonomo);

describe('HU06: el Taxónomo ordena el catálogo', () => {
  it('cada producto queda con exactamente 1 categoría y entre 2 y 6 tags', async () => {
    const { clasificacion, llamadas } = await clasificarCatalogo(entrada(), clienteGrabado([texto(grabadas.taxonomo)]));
    expect(llamadas).toBe(1);
    const { categoriaDe, tagsDe } = aplanarClasificacion(clasificacion);
    expect(categoriaDe.size).toBe(demo.productos.length);
    for (let i = 0; i < demo.productos.length; i += 1) {
      expect(categoriaDe.get(i)).toBeDefined();
      const tags = tagsDe.get(i)!;
      expect(tags.length).toBeGreaterThanOrEqual(TAGS_MINIMOS);
      expect(tags.length).toBeLessThanOrEqual(TAGS_MAXIMOS);
    }
  });

  it('las secciones y subcategorías salen en orden, con su padre', async () => {
    const { clasificacion } = await clasificarCatalogo(entrada(), clienteGrabado([texto(grabadas.taxonomo)]));
    const { categorias, categoriaDe } = aplanarClasificacion(clasificacion);
    expect(categorias.filter((c) => c.padre === null).map((c) => c.nombre)).toEqual([
      'Tortas', 'Postres individuales y por porción', 'Dulces para regalar', 'Para eventos',
    ]);
    expect(categorias.find((c) => c.clave === 's0.1')).toMatchObject({ nombre: 'Heladas', padre: 's0' });
    expect(categoriaDe.get(8)).toBe('s0.1');
    expect(categoriaDe.get(9)).toBe('s3');
  });

  it('rechaza un producto sin categoría, uno repetido o con pocos tags', () => {
    const esquema = esquemaClasificacion(demo.productos.map((_, i) => i));
    const sinUno = copia();
    sinUno.productos = sinUno.productos.filter((p) => p.indice !== 4);
    expect(esquema.safeParse(sinUno).success).toBe(false);

    const repetido = copia();
    repetido.productos.push({ ...repetido.productos[0]!, seccion: 'Para eventos', subcategoria: null });
    expect(esquema.safeParse(repetido).success).toBe(false);

    const pocosTags = copia();
    pocosTags.productos[0]!.tags = ['Chocolate', '#chocolate'];
    const lectura = esquema.safeParse(pocosTags);
    expect(lectura.success).toBe(false);
    expect(JSON.stringify(lectura.error?.issues)).toContain('1 tags distintos');
  });

  it('rechaza una sección o subcategoría que no está en la lista, y una sección vacía', () => {
    const esquema = esquemaClasificacion(demo.productos.map((_, i) => i));
    const otraSeccion = copia();
    otraSeccion.productos[1]!.seccion = 'Panes';
    expect(esquema.safeParse(otraSeccion).success).toBe(false);

    const otraSub = copia();
    otraSub.productos[0]!.subcategoria = 'Veganas';
    expect(esquema.safeParse(otraSub).success).toBe(false);

    const vacia = copia();
    vacia.secciones.push({ nombre: 'Panes', subcategorias: [] });
    expect(esquema.safeParse(vacia).success).toBe(false);
  });

  it('si la primera respuesta no cumple, pide una corrección diciendo qué falló', async () => {
    const mala = copia();
    mala.productos = mala.productos.slice(1);
    const cliente = clienteGrabado([texto(mala), texto(grabadas.taxonomo)]);
    const { llamadas } = await clasificarCatalogo(entrada(), cliente);
    expect(llamadas).toBe(2);
    expect(cliente.peticiones[1]!.mensaje).toContain('El producto 0 aparece 0 veces');
  });

  it('tras dos respuestas inválidas falla con un error del agente', async () => {
    await expect(clasificarCatalogo(entrada(), clienteGrabado(['no es json']))).rejects.toBeInstanceOf(ErrorDeAgente);
  });

  it('manda al modelo cada producto con su índice y si es servicio', async () => {
    const cliente = clienteGrabado([texto(grabadas.taxonomo)]);
    await clasificarCatalogo(entrada(), cliente);
    expect(cliente.peticiones[0]!.mensaje).toContain('"indice": 9');
    expect(cliente.peticiones[0]!.mensaje).toContain('"tipo": "servicio"');
  });

  it('normaliza los tags', () => {
    expect(normalizarTag('  #Fruta  de Temporada ')).toBe('fruta de temporada');
  });
});
