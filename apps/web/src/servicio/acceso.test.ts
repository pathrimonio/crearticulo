import { describe, expect, it } from 'vitest';
import { crearAccesoDemo } from './acceso-demo.ts';
import { CAMINOS_DE_INGRESO, leerAjustesDeAuth, leerRetorno, OPCIONES_POR_DEFECTO, problemaConContrasena, traducirErrorDeAcceso } from './acceso.ts';

function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('ajustes públicos de Supabase Auth', () => {
  it('por ahora solo correo y contraseña: Google y el enlace están apagados', () => {
    expect(CAMINOS_DE_INGRESO).toEqual({ google: false, enlace: false });
    expect(leerAjustesDeAuth({ external: { google: true, email: true }, mailer_autoconfirm: false, disable_signup: false }))
      .toEqual({ google: false, enlace: false, confirmarCorreo: true, registroAbierto: true });
  });

  it('encendido, muestra Google solo cuando el proveedor está activo', () => {
    const todo = { google: true, enlace: true };
    expect(leerAjustesDeAuth({ external: { google: true, email: true }, mailer_autoconfirm: false, disable_signup: false }, todo))
      .toEqual({ google: true, enlace: true, confirmarCorreo: true, registroAbierto: true });
    expect(leerAjustesDeAuth({ external: { google: false }, mailer_autoconfirm: true, disable_signup: true }, todo))
      .toEqual({ google: false, enlace: true, confirmarCorreo: false, registroAbierto: false });
  });

  it('si la respuesta no se entiende, oculta Google', () => {
    expect(leerAjustesDeAuth(null)).toEqual(OPCIONES_POR_DEFECTO);
    expect(leerAjustesDeAuth('nada')).toEqual(OPCIONES_POR_DEFECTO);
    expect(OPCIONES_POR_DEFECTO.google).toBe(false);
  });
});

describe('errores de ingreso en español', () => {
  it('traduce por código', () => {
    expect(traducirErrorDeAcceso({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe('El correo o la contraseña no son correctos.');
    expect(traducirErrorDeAcceso({ code: 'user_already_exists' })).toMatch(/ya tiene cuenta/);
    expect(traducirErrorDeAcceso({ code: 'over_email_send_rate_limit' })).toMatch(/Espera un minuto/);
  });

  it('traduce por texto cuando no hay código', () => {
    expect(traducirErrorDeAcceso({ message: 'Email not confirmed' })).toMatch(/confirmar tu correo/);
    expect(traducirErrorDeAcceso({ message: 'Unsupported provider: provider is not enabled' })).toMatch(/no está activo/);
    expect(traducirErrorDeAcceso(new TypeError('Failed to fetch'))).toMatch(/conexión/);
  });

  it('nunca deja un mensaje en inglés', () => {
    expect(traducirErrorDeAcceso({ message: 'Something odd happened' })).toBe('No pudimos completar el ingreso. Vuelve a intentar en un momento.');
    expect(traducirErrorDeAcceso(undefined)).toMatch(/No pudimos/);
  });
});

describe('contraseña nueva', () => {
  it('pide 8 caracteres y que coincidan', () => {
    expect(problemaConContrasena('corta', 'corta')).toMatch(/al menos 8/);
    expect(problemaConContrasena('larga123', 'larga124')).toMatch(/no coinciden/);
    expect(problemaConContrasena('larga123', 'larga123')).toBeNull();
  });
});

describe('dirección al volver de Google o del correo', () => {
  it('reconoce el enlace para cambiar la contraseña', () => {
    expect(leerRetorno('#access_token=x&type=recovery', '')).toEqual({ recuperacion: true, error: null });
    expect(leerRetorno('#access_token=x&type=magiclink', '')).toEqual({ recuperacion: false, error: null });
  });

  it('explica un enlace vencido o un ingreso cancelado', () => {
    expect(leerRetorno('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired', '').error)
      .toMatch(/venció/);
    expect(leerRetorno('', '?error=access_denied&error_description=User+cancelled').error).toMatch(/No se completó/);
    expect(leerRetorno('', '').error).toBeNull();
  });
});

describe('ingreso en modo demo', () => {
  it('sin ?ingreso entra directo, como antes', async () => {
    expect(await crearAccesoDemo(almacenEnMemoria(), null).correoDeSesion()).toBe('demo');
  });

  it('crea la cuenta, sale y vuelve a entrar con la contraseña', async () => {
    const almacen = almacenEnMemoria();
    const acceso = crearAccesoDemo(almacen, '');
    expect(await acceso.correoDeSesion()).toBeNull();
    expect(await acceso.crearCuenta('Ana@Correo.pe', 'secreta123')).toBe('dentro');
    expect(await acceso.correoDeSesion()).toBe('ana@correo.pe');
    await expect(acceso.crearCuenta('ana@correo.pe', 'otra12345')).rejects.toThrow(/ya tiene cuenta/);
    acceso.cerrarSesion();
    await expect(acceso.entrarConContrasena('ana@correo.pe', 'mala12345')).rejects.toThrow(/no son correctos/);
    await acceso.entrarConContrasena('ana@correo.pe', 'secreta123');
    expect(await acceso.correoDeSesion()).toBe('ana@correo.pe');
  });

  it('con confirmación de correo, crear la cuenta no abre sesión', async () => {
    const acceso = crearAccesoDemo(almacenEnMemoria(), 'confirmar');
    expect(await acceso.crearCuenta('ana@correo.pe', 'secreta123')).toBe('confirmar_correo');
    expect(await acceso.correoDeSesion()).toBeNull();
  });

  it('el enlace de recuperación pide la contraseña nueva una sola vez', async () => {
    const acceso = crearAccesoDemo(almacenEnMemoria(), 'nueva');
    expect(acceso.pideNuevaContrasena()).toBe(true);
    await acceso.cambiarContrasena('nueva12345');
    expect(acceso.pideNuevaContrasena()).toBe(false);
    expect(await acceso.correoDeSesion()).not.toBeNull();
  });
});
