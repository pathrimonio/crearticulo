import { describe, expect, it } from 'vitest';
import type { Marca, PasoAgente } from '@crearticulo/agents';
import { accionAutomatica } from './avanceAutomatico.ts';
import { SITUACION_VACIA, type Situacion } from './tipos.ts';

const paso = (p: Partial<PasoAgente>): PasoAgente => ({
  id: 'p', agente: 'disenador', estado: 'listo', intentos: 1, max_intentos: 3, created_at: '2026-12-11T10:00:00Z', ...p,
});
const marca = (id: string, version: number, estado: Marca['estado'] = 'propuesta') => ({ id, version, estado }) as Marca;
const en = (etapa: NonNullable<Situacion['ejecucion']>['etapa'], estado: NonNullable<Situacion['ejecucion']>['estado'], resto: Partial<Situacion> = {}): Situacion => ({
  ...SITUACION_VACIA, ejecucion: { etapa, estado, rechazos_marca: 0 }, ...resto,
});

describe('El equipo sigue solo, sin esperar al dueño', () => {
  it('no hace nada mientras el equipo trabaja', () => {
    expect(accionAutomatica(en('marca', 'activa'))).toBeNull();
    expect(accionAutomatica(SITUACION_VACIA)).toBeNull();
    expect(accionAutomatica(en('terminada', 'completada'))).toBeNull();
  });

  it('aprueba la propuesta de marca más reciente', () => {
    const accion = accionAutomatica(en('aprobacion_marca', 'espera_dueno', { marcas: [marca('m1', 1, 'rechazada'), marca('m2', 2), marca('m3', 3)] }));
    expect(accion).toEqual({ tipo: 'aprobar_marca', marcaId: 'm3', clave: 'marca:m3' });
  });

  it('sigue después de las fichas', () => {
    expect(accionAutomatica(en('fichas', 'espera_dueno'))?.tipo).toBe('fichas_revisadas');
  });

  it('con las imágenes, espera a que el Diseñador termine y luego sigue', () => {
    const trabajando = en('revision_imagenes', 'espera_dueno', { pasos: [paso({ id: 'a' }), paso({ id: 'b', producto_id: 'x', estado: 'en_cola' })] });
    expect(accionAutomatica(trabajando)).toBeNull();
    const listas = en('revision_imagenes', 'espera_dueno', { pasos: [paso({ id: 'a' }), paso({ id: 'b', producto_id: 'x' })] });
    expect(accionAutomatica(listas)).toEqual({ tipo: 'imagenes_revisadas', clave: 'revision_imagenes:2' });
  });

  it('un producto agregado después cambia la clave, para volver a seguir', () => {
    const antes = accionAutomatica(en('revision_imagenes', 'espera_dueno', { pasos: [paso({})] }));
    const despues = accionAutomatica(en('revision_imagenes', 'espera_dueno', { pasos: [paso({}), paso({ id: 'n', producto_id: 'n' })] }));
    expect(antes!.clave).not.toBe(despues!.clave);
  });
});
