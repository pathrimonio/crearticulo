import { describe, expect, it } from 'vitest';
import { problemaDelLogo } from './Fichas.tsx';

describe('El logo que se sube desde la cabecera de la marca', () => {
  it('acepta JPG y PNG de hasta 5 MB', () => {
    expect(problemaDelLogo({ type: 'image/png', size: 200_000 })).toBeNull();
    expect(problemaDelLogo({ type: 'image/jpeg', size: 5 * 1024 * 1024 })).toBeNull();
  });

  it('explica qué pasa con otro tipo de archivo o uno muy pesado', () => {
    expect(problemaDelLogo({ type: 'application/pdf', size: 1000 })).toMatch(/JPG o PNG/);
    expect(problemaDelLogo({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
  });
});
