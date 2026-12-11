import { describe, expect, it } from 'vitest';
import {
  clienteGrabado,
  construirEntradaEstratega,
  ESTILOS_DE_PRESENTACION,
  NegocioEntrada,
  presentacionDe,
  presentacionPorDefecto,
  proponerMarca,
  SISTEMA_ESTRATEGA,
} from '../src/index.ts';
import { demo, respuestas, texto } from './datos.ts';

const negocio = NegocioEntrada.parse(demo.negocio);

describe('El Estratega decide cómo se presentan las fichas según el rubro', () => {
  it('el prompt explica los estilos y pide elegir por el rubro y su marketing', () => {
    for (const estilo of ESTILOS_DE_PRESENTACION) expect(SISTEMA_ESTRATEGA).toContain(`"${estilo}"`);
    expect(SISTEMA_ESTRATEGA).toContain('por cómo se hace marketing en él');
    expect(SISTEMA_ESTRATEGA).toContain('transporte y logística');
  });

  it('la propuesta trae la presentación', async () => {
    const resultado = await proponerMarca(construirEntradaEstratega(negocio, demo.productos), clienteGrabado([texto(respuestas.v1)]));
    expect(resultado.propuesta.presentacion).toMatchObject({ estilo: 'editorial', densidad: 'aireada', esquinas: 'suaves' });
  });

  it('si el modelo olvida la presentación, se la pide una vez', async () => {
    const { presentacion: _sin, ...sinPresentacion } = respuestas.v1 as typeof respuestas.v1 & { presentacion?: unknown };
    const cliente = clienteGrabado([texto(sinPresentacion), texto(respuestas.v1)]);
    const resultado = await proponerMarca(construirEntradaEstratega(negocio, demo.productos), cliente);
    expect(resultado.llamadas).toBe(2);
    expect(cliente.peticiones[1]!.mensaje).toContain('Falta "presentacion"');
  });

  it('rechaza un estilo que no existe', async () => {
    const malo = { ...respuestas.v1, presentacion: { estilo: 'brutalista', motivo: 'Porque sí, se ve moderno' } };
    const cliente = clienteGrabado([texto(malo), texto(respuestas.v1)]);
    const resultado = await proponerMarca(construirEntradaEstratega(negocio, demo.productos), cliente);
    expect(resultado.llamadas).toBe(2);
  });

  it('las marcas anteriores sin presentación usan la del rubro', () => {
    expect(presentacionPorDefecto('Transportes de carga pesada').estilo).toBe('tecnico');
    expect(presentacionPorDefecto('Ferretería y materiales').estilo).toBe('tecnico');
    expect(presentacionPorDefecto('Boutique de moda').estilo).toBe('editorial');
    expect(presentacionPorDefecto('Minimarket').estilo).toBe('vitrina');
    expect(presentacionPorDefecto('Repostería').estilo).toBe('cercano');
    expect(presentacionPorDefecto('Algo sin pistas').estilo).toBe('vitrina');
    expect(presentacionDe({ presentacion: null, estilo: 'Sobrio' }, 'Logística').estilo).toBe('tecnico');
    expect(presentacionDe({ presentacion: { estilo: 'cercano', densidad: 'equilibrada', esquinas: 'redondas', motivo: 'Lo decidió el Estratega' } }, 'Logística').estilo).toBe('cercano');
  });
});
