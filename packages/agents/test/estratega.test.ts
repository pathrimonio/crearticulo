import { describe, expect, it } from 'vitest';
import {
  clienteGrabado,
  construirEntradaEstratega,
  ErrorDeAgente,
  extraerJson,
  mensajeEstratega,
  NegocioEntrada,
  proponerMarca,
  SISTEMA_ESTRATEGA,
  type Marca,
} from '../src/index.ts';
import { demo, respuestas, texto } from './datos.ts';

const negocio = NegocioEntrada.parse(demo.negocio);

function marcaGuardada(version: number, r: typeof respuestas.v1, feedback?: string): Marca {
  return {
    ...(r as unknown as Marca),
    id: `m${version}`,
    negocio_id: 'n1',
    version,
    estado: feedback ? 'rechazada' : 'propuesta',
    feedback: feedback ?? null,
    origen: 'agente',
    created_at: '2026-12-11T10:00:00Z',
  };
}

describe('Estratega: contrato y respuesta grabada', () => {
  it('devuelve una marca válida con la respuesta grabada', async () => {
    const cliente = clienteGrabado([texto(respuestas.v1)]);
    const resultado = await proponerMarca(construirEntradaEstratega(negocio, demo.productos), cliente);
    expect(resultado.llamadas).toBe(1);
    expect(resultado.propuesta.paleta).toHaveLength(5);
    expect(resultado.propuesta.tipografias).toEqual({ titulos: 'Fraunces', cuerpo: 'Nunito' });
  });

  it('HU01: el branding previo del dueño llega al Estratega', async () => {
    const conBranding = NegocioEntrada.parse({
      ...demo.negocio,
      branding_previo: { colores: ['#8C3B2E', '#F2C14E'], tipografias: ['Fraunces'], notas: 'Mi logo es una cuchara de palo' },
    });
    const entrada = construirEntradaEstratega(conBranding, demo.productos);
    expect(entrada.branding_previo?.colores).toEqual(['#8C3B2E', '#F2C14E']);

    const cliente = clienteGrabado([texto(respuestas.v1)]);
    await proponerMarca(entrada, cliente);
    const mensaje = cliente.peticiones[0]!.mensaje;
    expect(mensaje).toContain('Branding previo');
    expect(mensaje).toContain('#8C3B2E');
    expect(mensaje).toContain('cuchara de palo');
  });

  it('HU05: la nueva propuesta recibe las versiones anteriores y el comentario del rechazo', async () => {
    const anteriores = [marcaGuardada(1, respuestas.v1, 'Quiero algo menos marrón, más fresco')];
    const entrada = construirEntradaEstratega(negocio, demo.productos, anteriores);
    expect(entrada.versiones_anteriores).toHaveLength(1);

    const cliente = clienteGrabado([texto(respuestas.v2)]);
    const resultado = await proponerMarca(entrada, cliente);
    const mensaje = cliente.peticiones[0]!.mensaje;
    expect(mensaje).toContain('Versión 1');
    expect(mensaje).toContain('Quiero algo menos marrón, más fresco');
    expect(mensaje).toContain('atienda sobre todo el último comentario');
    expect(resultado.propuesta.paleta.map((c) => c.hex)).not.toContain('#8C3B2E');
  });

  it('si la respuesta no cumple, le pide una corrección diciendo qué falló', async () => {
    const malo = { ...respuestas.v1, paleta: respuestas.v1.paleta.slice(0, 3) };
    const cliente = clienteGrabado([texto(malo), texto(respuestas.v1)]);
    const resultado = await proponerMarca(construirEntradaEstratega(negocio, demo.productos), cliente);
    expect(resultado.llamadas).toBe(2);
    expect(cliente.peticiones[1]!.mensaje).toContain('al menos 4 colores');
  });

  it('si tampoco corrige, falla con un error de agente', async () => {
    const cliente = clienteGrabado(['no tengo idea', 'sigo sin saber']);
    await expect(proponerMarca(construirEntradaEstratega(negocio, demo.productos), cliente))
      .rejects.toBeInstanceOf(ErrorDeAgente);
    expect(cliente.peticiones).toHaveLength(2);
  });

  it('rechaza una entrada sin negocio', async () => {
    await expect(proponerMarca({ productos: [] }, clienteGrabado([texto(respuestas.v1)])))
      .rejects.toMatchObject({ codigo: 'entrada_invalida' });
  });

  it('lee el JSON aunque venga entre cercas de código o con texto alrededor', () => {
    expect(extraerJson('Aquí va:\n```json\n{"a": 1}\n```\nListo')).toEqual({ a: 1 });
    expect(() => extraerJson('sin json')).toThrow(ErrorDeAgente);
  });
});

describe('Estratega: productos y servicios', () => {
  it('le dice al modelo qué filas son servicios', () => {
    const entrada = construirEntradaEstratega(
      NegocioEntrada.parse({ nombre: 'Uñas Carla', frase: 'Manicure a domicilio en Lima', rubro: 'Belleza' }),
      [
        { tipo: 'servicio', nombre: 'Manicure a domicilio', precio: 50 },
        { nombre: 'Esmalte en gel', precio: 30 },
      ],
    );
    expect(entrada.productos.map((p) => p.tipo)).toEqual(['servicio', 'producto']);
    const mensaje = mensajeEstratega(entrada);
    expect(mensaje).toContain('productos o servicios');
    expect(mensaje).toContain('"tipo": "servicio"');
    expect(SISTEMA_ESTRATEGA).toContain('productos, servicios o ambos');
  });
});
