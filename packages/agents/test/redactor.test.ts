import { describe, expect, it } from 'vitest';
import {
  clienteGrabado,
  construirEntradaRedactor,
  datosPorConfirmar,
  ErrorDeAgente,
  escribirFicha,
  FichaContenido,
  fichasVigentes,
} from '../src/index.ts';
import { demo, grabadas, respuestas, texto } from './datos.ts';

const entradaDe = (indice: number) => construirEntradaRedactor({
  negocio: demo.negocio,
  marca: respuestas.v1,
  producto: demo.productos[indice]!,
  seccion: 'Tortas',
  tags: ['chocolate', 'cumpleaños'],
});

describe('N1: el Redactor escribe la ficha de cada producto', () => {
  it('cada ficha grabada tiene nombre, descripción, 3 a 5 características y su lista de no confirmados', () => {
    expect(grabadas.redactor).toHaveLength(demo.productos.length);
    for (const ficha of grabadas.redactor) {
      const lectura = FichaContenido.safeParse(ficha);
      expect(lectura.success).toBe(true);
      expect(Array.isArray(lectura.data?.no_confirmados)).toBe(true);
    }
  });

  it('valida la respuesta del modelo y la devuelve', async () => {
    const { ficha, llamadas } = await escribirFicha(entradaDe(0), clienteGrabado([texto(grabadas.redactor[0])]));
    expect(llamadas).toBe(1);
    expect(ficha.nombre).toBe('Torta de chocolate con fudge');
    expect(ficha.no_confirmados[0]!.dato).toContain('12 porciones');
  });

  it('rechaza menos de 3 o más de 8 características y pide corregir', async () => {
    const corta = { ...grabadas.redactor[0], caracteristicas: ['Una', 'Dos'] };
    const larga = { ...grabadas.redactor[0], caracteristicas: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9'] };
    expect(FichaContenido.safeParse(corta).success).toBe(false);
    expect(FichaContenido.safeParse(larga).success).toBe(false);
    const cliente = clienteGrabado([texto(corta), texto(grabadas.redactor[0])]);
    const { llamadas } = await escribirFicha(entradaDe(0), cliente);
    expect(llamadas).toBe(2);
    expect(cliente.peticiones[1]!.mensaje).toContain('Escribe al menos 3 características');
  });

  it('si no logra una ficha válida, falla con un error del agente', async () => {
    await expect(escribirFicha(entradaDe(0), clienteGrabado(['{}']))).rejects.toBeInstanceOf(ErrorDeAgente);
  });

  it('el mensaje lleva el tono de la marca y avisa si es un servicio', async () => {
    const cliente = clienteGrabado([texto(grabadas.redactor[9])]);
    await escribirFicha(entradaDe(9), cliente);
    expect(cliente.peticiones[0]!.mensaje).toContain(respuestas.v1.tono_voz);
    expect(cliente.peticiones[0]!.mensaje).toContain('Servicio (datos del dueño)');
    expect(cliente.peticiones[0]!.sistema).toContain('no_confirmados');
  });

  it('de cada producto vale la versión más nueva de su ficha', () => {
    const vigentes = fichasVigentes([
      { producto_id: 'a', version: 1, nombre: 'vieja' },
      { producto_id: 'a', version: 2, nombre: 'nueva' },
      { producto_id: 'b', version: 1, nombre: 'otra' },
    ]);
    expect(vigentes.map((f) => f.nombre).sort()).toEqual(['nueva', 'otra']);
  });

  it('lista lo que el dueño todavía no confirmó', () => {
    const fichas = grabadas.redactor.map((f, i) => ({ ...f, producto_id: `p${i}` }));
    const pendientes = datosPorConfirmar(fichas);
    expect(pendientes.map((p) => p.producto_id)).toEqual(['p0', 'p1', 'p2', 'p4', 'p5', 'p7', 'p9']);
  });
});

describe('US-CRE-21: el Redactor usa lo que encontró el Buscador', () => {
  const investigacion = {
    fuente: { url: 'https://www.marca.com/a15', dominio: 'marca.com', titulo: 'A15' },
    nombre_oficial: 'Galaxy A15',
    caracteristicas: ['Pantalla de 6,5 pulgadas', 'Batería de 5000 mAh'],
  };
  const base = {
    negocio: demo.negocio,
    marca: respuestas.v1,
    producto: { nombre: 'Celular A15', precio: 699, es_comercial: true, marca_modelo: 'Samsung Galaxy A15' },
    investigacion,
  };

  it('pasa los datos de la página con su fuente y la regla de marcarlos para confirmar', async () => {
    const entrada = construirEntradaRedactor(base);
    expect(entrada.investigacion?.fuente.dominio).toBe('marca.com');
    const cliente = clienteGrabado([texto(grabadas.redactor[0])]);
    await escribirFicha(entrada, cliente);
    expect(cliente.peticiones[0]!.mensaje).toContain('Datos de la página marca.com');
    expect(cliente.peticiones[0]!.mensaje).toContain('- Batería de 5000 mAh');
    expect(cliente.peticiones[0]!.sistema).toContain('Lo encontramos en <dominio>');
  });

  it('lo encontrado solo cuenta para un producto de marca comercial', () => {
    const propio = construirEntradaRedactor({ ...base, producto: { ...base.producto, es_comercial: false } });
    expect(propio.investigacion).toBeUndefined();
    const sinDatos = construirEntradaRedactor({ ...base, investigacion: { ...investigacion, caracteristicas: [] } });
    expect(sinDatos.investigacion).toBeUndefined();
  });

  it('un producto de marca sin datos de página avisa que los datos del modelo van por confirmar', () => {
    const entrada = construirEntradaRedactor({ ...base, investigacion: null });
    expect(entrada.producto.es_comercial).toBe(true);
    expect(entrada.investigacion).toBeUndefined();
  });
});
