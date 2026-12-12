import { paletaConColores } from './colores.ts';
import { PropuestaMarca, type ColorDeMarca } from './esquemas.ts';

/**
 * Las paletas que Catalia pone a elegir antes de aprobar la marca: la que
 * propone el equipo (o la del logo, si la persona lo subió) y dos más,
 * distintas entre sí y de la primera. Cada una conserva el fondo y el texto
 * legibles de la propuesta; solo cambian los colores de la marca.
 */
export interface PaletaParaElegir {
  nombre: string;
  detalle: string;
  paleta: ColorDeMarca[];
}

/** Paletas pensadas para negocios pequeños: cada una con su color principal primero. */
export const PALETAS_CURADAS: { nombre: string; detalle: string; colores: string[] }[] = [
  { nombre: 'Cálida', detalle: 'Terracota y mostaza: cercana y casera', colores: ['#B5482E', '#E2A33B', '#6B3A2A'] },
  { nombre: 'Fresca', detalle: 'Verde menta y turquesa: limpia y natural', colores: ['#1F8A70', '#4CC9B0', '#0E4D4A'] },
  { nombre: 'Elegante', detalle: 'Vino y dorado: fina y especial', colores: ['#6D1F3B', '#C9A227', '#2B1B24'] },
  { nombre: 'Dulce', detalle: 'Rosado y durazno: tierna y alegre', colores: ['#D9577F', '#F2A27C', '#7A2E4A'] },
  { nombre: 'Profunda', detalle: 'Azul noche y celeste: seria y confiable', colores: ['#1D3557', '#4C9BD6', '#A8DADC'] },
  { nombre: 'Vibrante', detalle: 'Naranja y morado: llamativa y joven', colores: ['#F2662B', '#6A3FB5', '#FFC23D'] },
  { nombre: 'Natural', detalle: 'Oliva y arena: tranquila y artesanal', colores: ['#5E6B2F', '#C2A878', '#3B3A2A'] },
];

function tono(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

const distanciaDeTono = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const primario = (paleta: Pick<ColorDeMarca, 'rol' | 'hex'>[]) => paleta.find((c) => c.rol === 'primario')?.hex ?? paleta[0]?.hex ?? '#000000';

/** La propuesta primero; después las dos curadas más lejanas en tono de la propuesta y entre sí. */
export function paletasParaElegir(propuesta: PropuestaMarca, opciones: { delLogo?: boolean } = {}): PaletaParaElegir[] {
  const base = tono(primario(propuesta.paleta));
  const primera: PaletaParaElegir = {
    nombre: opciones.delLogo ? 'De tu logo' : 'La de tu equipo',
    detalle: opciones.delLogo ? 'Sale de los colores de tu logo' : propuesta.estilo.charAt(0).toUpperCase() + propuesta.estilo.slice(1),
    paleta: propuesta.paleta,
  };
  const elegidas: PaletaParaElegir[] = [];
  const tonos = [base];
  const candidatas = PALETAS_CURADAS
    .map((c) => ({ c, t: tono(c.colores[0]!) }))
    .filter(({ t }) => distanciaDeTono(t, base) >= 35);
  while (elegidas.length < 2 && candidatas.length > 0) {
    candidatas.sort((x, y) => Math.min(...tonos.map((t) => distanciaDeTono(y.t, t))) - Math.min(...tonos.map((t) => distanciaDeTono(x.t, t))));
    const { c, t } = candidatas.shift()!;
    const paleta = paletaConColores(propuesta, c.colores).paleta;
    // Solo si sigue siendo una marca válida (fondo y texto legibles, roles completos).
    if (!PropuestaMarca.safeParse({ ...propuesta, paleta }).success) continue;
    elegidas.push({ nombre: c.nombre, detalle: c.detalle, paleta });
    tonos.push(t);
  }
  return [primera, ...elegidas];
}
