import { describe, expect, it } from 'vitest';
import { armarCatalogoExportable, planDeLaSemana, textoDeOferta, todosLosProductos } from '../src/descargas.ts';
import { catalogoDemo } from '../../agents/test/datos.ts';

const catalogo = () => armarCatalogoExportable({ ...catalogoDemo(), pies: null });
const LUNES = new Date(2026, 11, 14);

describe('El plan de cada semana: el dueño vuelve y no publica lo mismo', () => {
  it('trae siete publicaciones, una por día, de lunes a domingo', () => {
    const plan = planDeLaSemana(catalogo(), { inicio: LUNES, semana: 0 });
    expect(plan).toHaveLength(7);
    expect(plan.map((p) => p.fecha)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(plan[0]!.dia_semana).toBe('lunes');
    expect(plan.every((p) => p.texto.trim().length > 0 && p.hashtags.length > 0)).toBe(true);
  });

  it('cambia qué producto sale y qué dice de una semana a la otra', () => {
    const una = planDeLaSemana(catalogo(), { inicio: LUNES, semana: 0 });
    const otra = planDeLaSemana(catalogo(), { inicio: LUNES, semana: 1 });
    expect(una.map((p) => p.titulo)).not.toEqual(otra.map((p) => p.titulo));
    expect(una[0]!.producto_id).not.toBe(otra[0]!.producto_id);
  });

  it('pone la oferta de la semana el lunes y el viernes, con su precio', () => {
    const datos = catalogo();
    const producto = todosLosProductos(datos)[1]!;
    const oferta = { producto_id: producto.id, precio_texto: 'S/ 39.00', antes_texto: 'S/ 45.00' };
    const plan = planDeLaSemana(datos, { inicio: LUNES, semana: 2, oferta });
    expect(plan[0]).toMatchObject({ producto_id: producto.id, formato: 'post', titulo: `Oferta de la semana: ${producto.nombre}` });
    expect(plan[4]).toMatchObject({ producto_id: producto.id, formato: 'historia' });
    expect(plan[0]!.texto).toContain('S/ 39.00 (antes S/ 45.00)');
    expect(plan.filter((p) => p.producto_id === producto.id && p.tipo === 'producto')).toHaveLength(2);
    expect(textoDeOferta(producto, { ...oferta, antes_texto: null })).toMatch(/^Oferta de la semana: .+ a S\/ 39\.00, solo hasta el domingo\./);
  });
});
