/**
 * Contraste de lectura según WCAG 2.1. HU02: el texto sobre los colores de la
 * paleta tiene que leerse (contraste mínimo 4.5 a 1 para texto normal).
 */

export const CONTRASTE_MINIMO = 4.5;

export function hexARgb(hex: string): [number, number, number] {
  const limpio = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(limpio)) {
    throw new Error(`Color no válido: ${hex}`);
  }
  return [0, 2, 4].map((i) => parseInt(limpio.slice(i, i + 2), 16)) as [number, number, number];
}

function canal(valor: number): number {
  const c = valor / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminancia(hex: string): number {
  const [r, g, b] = hexARgb(hex);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  const [claro, oscuro] = la > lb ? [la, lb] : [lb, la];
  return (claro + 0.05) / (oscuro + 0.05);
}

export function cumpleContraste(texto: string, fondo: string, minimo = CONTRASTE_MINIMO): boolean {
  return contraste(texto, fondo) >= minimo;
}

/**
 * Color de texto para escribir sobre un fondo: el preferido de la marca si se
 * lee bien, si no, negro o blanco (lo que contraste más). Negro o blanco
 * siempre alcanzan 4.5 a 1 sobre cualquier color.
 */
export function textoLegibleSobre(fondo: string, preferido?: string): string {
  if (preferido && cumpleContraste(preferido, fondo)) return preferido;
  return contraste('#000000', fondo) >= contraste('#FFFFFF', fondo) ? '#000000' : '#FFFFFF';
}
