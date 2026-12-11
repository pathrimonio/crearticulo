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
