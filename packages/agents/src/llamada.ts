/**
 * Decide si una llamada a una función de agente viene con permisos de
 * servicio. Se acepta:
 * - la clave de servicio exacta (así llama el coordinador), o
 * - un JWT cuyo rol es service_role. Supabase crea uno así cuando se llama con
 *   la clave secreta nueva (sb_secret_...), por ejemplo desde el panel.
 *
 * El segundo caso solo lee el rol del JWT, no comprueba la firma: eso lo hace
 * la pasarela de Supabase antes de que la llamada llegue a la función, porque
 * las funciones de agente se despliegan con verify_jwt = true. Sin esa opción,
 * esta comprobación no sería segura.
 */
export function tokenDeLaCabecera(autorizacion: string | null): string {
  return (autorizacion ?? '').replace(/^Bearer\s+/i, '').trim();
}

export function rolDelJwt(token: string): string | null {
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  try {
    const base64 = (partes[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const relleno = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const datos = JSON.parse(atob(relleno)) as { role?: unknown };
    return typeof datos.role === 'string' ? datos.role : null;
  } catch {
    return null;
  }
}

export function tienePermisoDeServicio(autorizacion: string | null, claveDeServicio: string | undefined): boolean {
  const token = tokenDeLaCabecera(autorizacion);
  if (!token) return false;
  if (claveDeServicio && token === claveDeServicio) return true;
  return rolDelJwt(token) === 'service_role';
}
