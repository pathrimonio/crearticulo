import { describe, expect, it } from 'vitest';
import { resumirAvance, type PasoAgente } from '../src/index.ts';

const paso = (p: Partial<PasoAgente>): PasoAgente => ({
  id: 'p', agente: 'estratega', estado: 'en_cola', intentos: 0, max_intentos: 3, created_at: '2026-12-11T10:00:00Z', ...p,
});

describe('US-CRE-12: el dueño ve en qué paso está cada agente', () => {
  it('dice qué está haciendo el agente', () => {
    const r = resumirAvance({ etapa: 'marca', estado: 'activa', rechazos_marca: 0 }, [paso({ estado: 'trabajando', intentos: 1 })]);
    expect(r.titulo).toBe('Creando tu marca');
    expect(r.lineas[0]!.texto).toBe('Estratega de marca arma tu paleta, tipografías y tono');
    expect(r.hayFallo).toBe(false);
  });

  it('muestra el intento cuando hay reintentos y solo la línea más reciente', () => {
    const r = resumirAvance({ etapa: 'marca', estado: 'activa', rechazos_marca: 0 }, [
      paso({ id: 'a', estado: 'fallo', intentos: 1, created_at: '2026-12-11T10:00:00Z' }),
      paso({ id: 'b', estado: 'trabajando', intentos: 2, created_at: '2026-12-11T10:01:00Z' }),
    ]);
    expect(r.lineas).toHaveLength(1);
    expect(r.lineas[0]!.texto).toMatch(/intento 2 de 3/);
  });

  it('avisa cuando algo falló sin remedio', () => {
    const r = resumirAvance({ etapa: 'marca', estado: 'fallida', rechazos_marca: 0 }, [
      paso({ estado: 'fallo', intentos: 3, error: 'el servicio no respondió' }),
    ]);
    expect(r.titulo).toBe('Algo no salió bien');
    expect(r.hayFallo).toBe(true);
    expect(r.lineas[0]!.texto).toBe('Estratega de marca: no pudo terminar (el servicio no respondió)');
  });

  it('indica cuando la marca espera al dueño', () => {
    const r = resumirAvance({ etapa: 'aprobacion_marca', estado: 'espera_dueno', rechazos_marca: 0 }, [paso({ estado: 'listo', intentos: 1 })]);
    expect(r.esperaAlDueno).toBe(true);
    expect(r.titulo).toBe('Tu marca espera tu visto bueno');
  });
});

describe('US-CRE-12: los agentes por producto se resumen en una línea', () => {
  const paso = (i: number, estado: PasoAgente['estado'], intentos = 1, error: string | null = null): PasoAgente => ({
    id: `r${i}`, agente: 'redactor', producto_id: `p${i}`, estado, intentos, max_intentos: 3, error, created_at: `2026-12-11T10:00:0${i}Z`,
  });

  it('cuenta cuántas fichas están listas', () => {
    const r = resumirAvance({ etapa: 'fichas', estado: 'activa', rechazos_marca: 0 }, [paso(1, 'listo'), paso(2, 'trabajando'), paso(3, 'en_cola')]);
    expect(r.lineas).toHaveLength(1);
    expect(r.lineas[0]!.texto).toBe('Redactor de fichas escribe la ficha de cada producto (1 de 3 listos)');
    expect(r.titulo).toBe('Escribiendo las fichas');
  });

  it('con todas listas dice listo, y si una no pudo terminar lo avisa', () => {
    expect(resumirAvance(null, [paso(1, 'listo'), paso(2, 'listo')]).lineas[0]!.texto).toBe('Redactor de fichas: listo (2 de 2)');
    const r = resumirAvance(null, [paso(1, 'listo'), paso(2, 'fallo', 3, 'sin respuesta')]);
    expect(r.lineas[0]).toMatchObject({ estado: 'fallo', texto: 'Redactor de fichas: no pudo terminar 1 de 2 (sin respuesta)' });
    expect(r.hayFallo).toBe(true);
  });
});

describe('HU09: una imagen rehecha no cuenta dos veces', () => {
  it('el Diseñador cuenta un paso por producto, el más reciente', () => {
    const r = resumirAvance({ etapa: 'revision_imagenes', estado: 'espera_dueno', rechazos_marca: 0 }, [
      paso({ id: 'a', agente: 'disenador', producto_id: 'p1', estado: 'listo', created_at: '2026-12-11T10:00:00Z' }),
      paso({ id: 'b', agente: 'disenador', producto_id: 'p2', estado: 'listo', created_at: '2026-12-11T10:00:00Z' }),
      paso({ id: 'c', agente: 'disenador', producto_id: 'p1', estado: 'trabajando', intentos: 1, created_at: '2026-12-11T10:05:00Z' }),
    ]);
    expect(r.titulo).toBe('Las imágenes esperan tu revisión');
    expect(r.lineas[0]!.texto).toBe('Diseñador de imagen prepara las imágenes de cada producto (1 de 2 listos)');
  });
});
