import { describe, expect, it } from 'vitest';
import {
  armarCatalogoExportable,
  calendarioDelPlan,
  diasConPublicacion,
  hashtag,
  hojaDelPlan,
  planDeDifusion,
  proximoLunes,
  todosLosProductos,
} from '../src/descargas.ts';
import { catalogoDemo } from '../../agents/test/datos.ts';

const catalogo = () => armarCatalogoExportable({ ...catalogoDemo(), pies: null });
const LUNES = new Date(2026, 11, 14);

describe('US-CRE-14: plan de difusión de dos semanas', () => {
  it('trae entre 10 y 14 publicaciones con fecha, texto, hashtags e imagen', () => {
    const plan = planDeDifusion(catalogo(), { inicio: LUNES });
    expect(plan.length).toBeGreaterThanOrEqual(10);
    expect(plan.length).toBeLessThanOrEqual(14);
    const ids = new Set(todosLosProductos(catalogo()).map((p) => p.id));
    for (const p of plan) {
      expect(p.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.texto.trim().length).toBeGreaterThan(0);
      expect(p.hashtags.length).toBeGreaterThan(0);
      expect(p.hashtags.every((h) => /^#[A-Za-z0-9]+$/.test(h))).toBe(true);
      expect(ids.has(p.producto_id)).toBe(true);
    }
    expect(plan[0]!.fecha).toBe('2026-12-14');
    expect(plan.at(-1)!.fecha <= '2026-12-27').toBe(true);
    expect(new Set(plan.map((p) => p.fecha)).size).toBe(plan.length);
    for (const pedidas of [3, 10, 12, 20]) {
      expect(planDeDifusion(catalogo(), { inicio: LUNES, publicaciones: pedidas })).toHaveLength(Math.min(14, Math.max(10, pedidas)));
    }
  });

  it('no repite producto en días seguidos y reparte entre secciones', () => {
    const datos = catalogo();
    const plan = planDeDifusion(datos, { inicio: LUNES, publicaciones: 14 });
    for (let i = 1; i < plan.length; i += 1) expect(plan[i]!.producto_id).not.toBe(plan[i - 1]!.producto_id);
    const seccionDe = new Map(todosLosProductos(datos).map((p) => [p.id, p.seccion]));
    const seccionesMostradas = new Set(plan.filter((p) => p.tipo === 'producto').map((p) => seccionDe.get(p.producto_id)));
    expect(seccionesMostradas.size).toBe(datos.secciones.filter((s) => s.productos.length > 0).length);
    expect(plan[0]!.tipo).toBe('catalogo');
    expect(plan.at(-1)!.tipo).toBe('catalogo');
  });

  it('con 10 publicaciones deja libres primero los domingos', () => {
    const dias = diasConPublicacion(LUNES, 10).map((d) => new Date(2026, 11, 14 + d).getDay());
    expect(dias).not.toContain(0);
    expect(dias).toHaveLength(10);
    expect(proximoLunes(new Date(2026, 11, 11)).getDate()).toBe(14);
    expect(proximoLunes(LUNES).getDate()).toBe(14);
  });

  it('hashtags sin tildes, hoja de cálculo y calendario', () => {
    expect(hashtag('Torta de chocolate')).toBe('#TortaDeChocolate');
    expect(hashtag('Piñatas y Repostería')).toBe('#PinatasYReposteria');
    expect(hashtag('!')).toBe('');
    const plan = planDeDifusion(catalogo(), { inicio: LUNES });
    const hoja = hojaDelPlan(plan);
    expect(hoja.filas).toHaveLength(plan.length);
    expect(hoja.encabezados).toContain('Hashtags');
    const ics = calendarioDelPlan(plan, 'Dulce Pacha', new Date(Date.UTC(2026, 11, 11)));
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(plan.length);
    expect(ics).toContain('DTSTART:20261214T193000');
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
});
