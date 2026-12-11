/**
 * Ingreso a Crearticulo: correo y contraseña. Google y el enlace por correo
 * están programados pero apagados (CAMINOS_DE_INGRESO).
 * Las cuentas son las del proyecto de Supabase del portal.
 */

/**
 * Caminos de ingreso encendidos en la pantalla. Por ahora solo correo y
 * contraseña (pedido del dueño del proyecto, 11 dic 2026). El código de Google
 * y del enlace por correo sigue aquí: para volver a mostrarlos, cambiar a true.
 * Google además necesita el proveedor activo en Supabase.
 */
export const CAMINOS_DE_INGRESO = { google: false, enlace: false } as const;

export interface OpcionesDeIngreso {
  /** Mostrar "Continuar con Google": encendido aquí y proveedor activo en Supabase Auth. */
  google: boolean;
  /** Mostrar "Prefiero recibir un enlace por correo". */
  enlace: boolean;
  /** Al crear cuenta, Supabase pide confirmar el correo antes de entrar. */
  confirmarCorreo: boolean;
  /** Se pueden crear cuentas nuevas. */
  registroAbierto: boolean;
}

/** Si no se pueden leer los ajustes, se ocultan Google y el registro no cambia. */
export const OPCIONES_POR_DEFECTO: OpcionesDeIngreso = { google: false, enlace: CAMINOS_DE_INGRESO.enlace, confirmarCorreo: true, registroAbierto: true };

/** Lee la respuesta pública de /auth/v1/settings de Supabase. */
export function leerAjustesDeAuth(ajustes: unknown, caminos: { google: boolean; enlace: boolean } = CAMINOS_DE_INGRESO): OpcionesDeIngreso {
  if (!ajustes || typeof ajustes !== 'object') return { ...OPCIONES_POR_DEFECTO, enlace: caminos.enlace };
  const a = ajustes as { external?: Record<string, unknown>; mailer_autoconfirm?: unknown; disable_signup?: unknown };
  return {
    google: caminos.google && a.external?.google === true,
    enlace: caminos.enlace,
    confirmarCorreo: a.mailer_autoconfirm !== true,
    registroAbierto: a.disable_signup !== true,
  };
}

/** 'dentro': la cuenta quedó creada y con sesión. 'confirmar_correo': falta abrir el enlace del correo. */
export type ResultadoDeCuenta = 'dentro' | 'confirmar_correo';

export const LARGO_MINIMO_CONTRASENA = 8;

/** Revisa la contraseña nueva antes de mandarla. Devuelve el problema o null. */
export function problemaConContrasena(contrasena: string, repetida: string): string | null {
  if (contrasena.length < LARGO_MINIMO_CONTRASENA) return `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
  if (contrasena !== repetida) return 'Las dos contraseñas no coinciden.';
  return null;
}

const MENSAJES: Record<string, string> = {
  invalid_credentials: 'El correo o la contraseña no son correctos.',
  email_not_confirmed: 'Aún falta confirmar tu correo. Abre el enlace que te enviamos y vuelve a intentar.',
  user_already_exists: 'Ese correo ya tiene cuenta. Entra con tu contraseña o recupérala.',
  email_exists: 'Ese correo ya tiene cuenta. Entra con tu contraseña o recupérala.',
  weak_password: 'La contraseña es muy fácil de adivinar. Usa una más larga, con letras y números.',
  same_password: 'La contraseña nueva debe ser distinta de la anterior.',
  over_email_send_rate_limit: 'Enviamos varios correos seguidos. Espera un minuto y vuelve a intentar.',
  over_request_rate_limit: 'Hubo demasiados intentos seguidos. Espera un minuto y vuelve a intentar.',
  signup_disabled: 'Por ahora no se pueden crear cuentas nuevas.',
  email_provider_disabled: 'El ingreso con correo está desactivado por ahora.',
  provider_disabled: 'Ese modo de ingreso no está activo por ahora.',
  email_address_invalid: 'Ese correo no es válido.',
  validation_failed: 'Revisa el correo y la contraseña.',
  otp_expired: 'El enlace ya venció o ya se usó. Pide uno nuevo.',
  session_not_found: 'Tu sesión venció. Pide un enlace nuevo para cambiar la contraseña.',
  access_denied: 'No se completó el ingreso. Vuelve a intentar.',
};

const POR_TEXTO: [RegExp, string][] = [
  [/invalid login credentials/i, MENSAJES.invalid_credentials!],
  [/email not confirmed/i, MENSAJES.email_not_confirmed!],
  [/already (been )?registered|already exists/i, MENSAJES.user_already_exists!],
  [/rate limit|security purposes/i, MENSAJES.over_request_rate_limit!],
  [/password should be|weak/i, MENSAJES.weak_password!],
  [/provider is not enabled|unsupported provider/i, MENSAJES.provider_disabled!],
  [/expired|invalid.*link/i, MENSAJES.otp_expired!],
  [/failed to fetch|network/i, 'No hay conexión. Revisa tu internet y vuelve a intentar.'],
];

/** Un error de Supabase Auth, explicado en español. */
export function traducirErrorDeAcceso(error: unknown): string {
  const e = (error ?? {}) as { code?: unknown; message?: unknown };
  const codigo = typeof e.code === 'string' ? e.code : '';
  if (MENSAJES[codigo]) return MENSAJES[codigo]!;
  const texto = typeof e.message === 'string' ? e.message : String(error ?? '');
  for (const [patron, mensaje] of POR_TEXTO) if (patron.test(texto)) return mensaje;
  return 'No pudimos completar el ingreso. Vuelve a intentar en un momento.';
}

/**
 * Lo que trae la dirección al volver de Google o de un enlace del correo, leído
 * antes de que Supabase la limpie: si es el enlace para cambiar la contraseña y
 * el error, si lo hubo.
 */
export function leerRetorno(hash: string, busqueda: string): { recuperacion: boolean; error: string | null } {
  const parametros = new URLSearchParams(hash.replace(/^#/, ''));
  const consulta = new URLSearchParams(busqueda);
  const codigo = parametros.get('error_code') ?? consulta.get('error_code') ?? parametros.get('error') ?? consulta.get('error');
  const descripcion = parametros.get('error_description') ?? consulta.get('error_description') ?? '';
  return {
    recuperacion: parametros.get('type') === 'recovery',
    error: codigo ? traducirErrorDeAcceso({ code: codigo, message: descripcion }) : null,
  };
}

export interface Acceso {
  /** El correo de la sesión abierta, o null si no hay sesión. */
  correoDeSesion(): Promise<string | null>;
  opcionesDeIngreso(): Promise<OpcionesDeIngreso>;
  /** Respaldo: enlace mágico al correo. */
  enviarEnlace(correo: string): Promise<void>;
  /** Lleva a Google; vuelve a esta misma página con la sesión abierta. */
  entrarConGoogle(): Promise<void>;
  entrarConContrasena(correo: string, contrasena: string): Promise<void>;
  crearCuenta(correo: string, contrasena: string): Promise<ResultadoDeCuenta>;
  /** Envía el enlace para elegir una contraseña nueva (sirve también si nunca tuvo una). */
  recuperarContrasena(correo: string): Promise<void>;
  /** La página se abrió desde el enlace para cambiar la contraseña. */
  pideNuevaContrasena(): boolean;
  cambiarContrasena(contrasena: string): Promise<void>;
  /** Un error que trajo la dirección al volver (enlace vencido, Google cancelado). */
  avisoAlVolver(): string | null;
}
