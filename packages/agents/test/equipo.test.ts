import { describe, expect, it } from 'vitest';
import { resumirEquipo, type EstadoCoordinador, type PasoAgente } from '../src/index.ts';

const paso = (p: Partial<PasoAgente>): PasoAgente => ({
  id: 'p', agente: 'estratega', estado: 'en_cola', intentos: 0, max_intentos: 3, created_at: '2026-12-11T10:00:00Z', ...p,
});
const en = (etapa: EstadoCoordinador['etapa'], estado: EstadoCoordinador['estado'] = 'activa'): EstadoCoordinador => ({ etapa, estado, rechazos_marca: 0 });

describe('El equipo en palabras simples', () => {
  it('muestra cinco ayudantes con nombres que se entienden sin explicación', () => {
    const r = resumirEquipo(en('marca'), [paso({ estado: 'trabajando', intentos: 1 })]);
    expect(r.miembros.map((m) => m.nombre)).toEqual([
      'Diseña tu marca', 'Ordena tus productos', 'Escribe tus fichas', 'Prepara tus imágenes', 'Arma tu catálogo',
    ]);
    expect(r.titulo).toBe('Tu equipo está trabajando');
    expect(r.miembros[0]).toMatchObject({ estado: 'trabajando', texto: 'Elige los colores, las letras y la forma de hablar de tu negocio.' });
    expect(r.miembros[1]).toMatchObject({ estado: 'esperando', texto: 'Empieza cuando «Diseña tu marca» le pase tu marca.' });
  });

  it('cuenta quién le pasa su trabajo a quién', () => {
    const r = resumirEquipo(en('fichas'), [
      paso({ id: 'e', estado: 'listo' }),
      paso({ id: 't', agente: 'taxonomo', estado: 'listo' }),
      paso({ id: 'r1', agente: 'redactor', producto_id: 'a', estado: 'listo' }),
      paso({ id: 'r2', agente: 'redactor', producto_id: 'b', estado: 'trabajando', intentos: 1 }),
    ]);
    expect(r.miembros[0]!.texto).toBe('Listo. Le pasó tu marca a «Ordena tus productos».');
    expect(r.miembros[1]!.texto).toBe('Listo. Le pasó tus productos ordenados a «Escribe tus fichas».');
    expect(r.miembros[2]).toMatchObject({ estado: 'trabajando', cuenta: { listos: 1, total: 2 } });
    expect(r.miembros[2]!.texto).toMatch(/Van 1 de 2\.$/);
  });

  it('una espera breve no se muestra como tarea del dueño cuando el equipo sigue solo', () => {
    const manual = resumirEquipo(en('aprobacion_marca', 'espera_dueno'), [paso({ estado: 'listo' })]);
    expect(manual.titulo).toBe('Tu equipo te está esperando');
    expect(manual.miembros[0]!.estado).toBe('te_espera');
    const solo = resumirEquipo(en('aprobacion_marca', 'espera_dueno'), [paso({ estado: 'listo' })], { automatico: true });
    expect(solo.titulo).toBe('Tu equipo está trabajando');
    expect(solo.miembros[0]).toMatchObject({ estado: 'trabajando', texto: 'Revisa su trabajo antes de pasarlo.' });
  });

  it('dice qué falló sin palabras técnicas', () => {
    const r = resumirEquipo(en('marca', 'fallida'), [paso({ estado: 'fallo', intentos: 3, error: 'timeout 504' })]);
    expect(r.titulo).toBe('Algo no salió bien');
    expect(r.hayFallo).toBe(true);
    expect(r.miembros[0]!.texto).toBe('No pudo terminar. Puedes pedirle que lo intente de nuevo.');
    expect(r.miembros[0]!.texto).not.toMatch(/504|timeout/);
  });

  it('al terminar, todos quedan listos', () => {
    const r = resumirEquipo(en('terminada', 'completada'), []);
    expect(r.terminado).toBe(true);
    expect(r.titulo).toBe('Tu catálogo está listo');
    expect(r.miembros.every((m) => m.estado === 'listo')).toBe(true);
    expect(r.miembros[4]!.texto).toBe('Listo. Tu catálogo quedó armado.');
  });

  it('antes de empezar, el equipo se está preparando', () => {
    expect(resumirEquipo(null, []).titulo).toBe('Tu equipo se está preparando');
  });
});
