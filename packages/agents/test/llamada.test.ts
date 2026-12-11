import { describe, expect, it } from 'vitest';
import { rolDelJwt, tienePermisoDeServicio } from '../src/index.ts';

function jwtCon(datos: object): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(datos)}.firma`;
}

describe('tienePermisoDeServicio', () => {
  it('acepta la clave de servicio exacta', () => {
    expect(tienePermisoDeServicio('Bearer clave-servicio', 'clave-servicio')).toBe(true);
  });

  it('acepta un JWT con rol service_role', () => {
    expect(tienePermisoDeServicio(`Bearer ${jwtCon({ role: 'service_role' })}`, 'otra')).toBe(true);
  });

  it('rechaza la clave pública, una sesión de usuario y llamadas sin clave', () => {
    expect(tienePermisoDeServicio(`Bearer ${jwtCon({ role: 'anon' })}`, 'clave-servicio')).toBe(false);
    expect(tienePermisoDeServicio(`Bearer ${jwtCon({ role: 'authenticated', sub: 'u1' })}`, 'clave-servicio')).toBe(false);
    expect(tienePermisoDeServicio('Bearer sb_publishable_abc', 'clave-servicio')).toBe(false);
    expect(tienePermisoDeServicio(null, 'clave-servicio')).toBe(false);
    expect(tienePermisoDeServicio('Bearer ', undefined)).toBe(false);
  });

  it('no se deja engañar por un texto que no es JWT', () => {
    expect(rolDelJwt('no.es-un.jwt')).toBeNull();
    expect(rolDelJwt('a.b')).toBeNull();
  });
});
