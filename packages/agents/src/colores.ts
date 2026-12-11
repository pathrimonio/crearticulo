/**
 * Los colores del logo del negocio y cómo se vuelven paleta. El dueño que
 * sube su logo recibe una primera marca con esos colores, y puede quitar los
 * que no le gusten antes de pedirla o al ajustarla a mano.
 */
import { hexARgb, luminancia, textoLegibleSobre } from './contraste.ts';
import type { ColorDeMarca, PropuestaMarca, RolDeColor } from './esquemas.ts';

const aHex = (r: number, g: number, b: number) =>
  `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

function distancia(a: [number, number, number], b: [number, number, number]): number {
  // Distancia "redmean": más cercana a cómo se ven los colores que la distancia RGB pura.
  const media = (a[0] + b[0]) / 2;
  const [dr, dg, db] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return Math.sqrt((2 + media / 256) * dr * dr + 4 * dg * dg + (2 + (255 - media) / 256) * db * db);
}

/** Casi blanco: lo que suele ser el fondo del logo, no un color de la marca. */
export const esCasiBlanco = (hex: string) => luminancia(hex) > 0.86;
/** Casi negro: el color del texto del logo. */
export const esCasiNegro = (hex: string) => luminancia(hex) < 0.025;

/**
 * Los colores que más se ven en una imagen, del más usado al menos usado.
 * Recibe los píxeles en RGBA (como los da un lienzo), deja fuera lo
 * transparente y el blanco del fondo, junta los tonos parecidos (el borde
 * suavizado de las letras, por ejemplo) y descarta lo que ocupa muy poco.
 */
export function coloresDominantes(pixeles: ArrayLike<number>, maximo = 5): string[] {
  const grupos = new Map<number, { suma: [number, number, number]; cantidad: number }>();
  let opacos = 0;
  for (let i = 0; i + 3 < pixeles.length; i += 4) {
    if (pixeles[i + 3]! < 128) continue;
    const [r, g, b] = [pixeles[i]!, pixeles[i + 1]!, pixeles[i + 2]!];
    opacos += 1;
    const clave = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const grupo = grupos.get(clave) ?? { suma: [0, 0, 0], cantidad: 0 };
    grupo.suma[0] += r;
    grupo.suma[1] += g;
    grupo.suma[2] += b;
    grupo.cantidad += 1;
    grupos.set(clave, grupo);
  }
  if (opacos === 0) return [];

  const ordenados = [...grupos.values()]
    .map((g) => ({ rgb: g.suma.map((s) => s / g.cantidad) as [number, number, number], cantidad: g.cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad);
  const juntos: { rgb: [number, number, number]; cantidad: number }[] = [];
  for (const grupo of ordenados) {
    const parecido = juntos.find((j) => distancia(j.rgb, grupo.rgb) < 90);
    if (parecido) parecido.cantidad += grupo.cantidad;
    else juntos.push({ ...grupo });
  }
  return juntos
    .sort((a, b) => b.cantidad - a.cantidad)
    .filter((j) => j.cantidad / opacos >= 0.03)
    .map((j) => aHex(...j.rgb))
    .filter((hex) => !esCasiBlanco(hex))
    .slice(0, maximo);
}

/** Un nombre corto en español para un color, como "Azul oscuro" o "Naranja". */
export function nombreDeColor(hex: string): string {
  const [r, g, b] = hexARgb(hex).map((c) => c / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const claridad = (max + min) / 2;
  const saturacion = max === min ? 0 : (max - min) / (1 - Math.abs(2 * claridad - 1));
  if (saturacion < 0.12 || max - min < 0.06) {
    if (claridad < 0.12) return 'Negro';
    if (claridad > 0.92) return 'Blanco';
    return claridad < 0.45 ? 'Gris oscuro' : 'Gris';
  }
  let tono = 0;
  if (max === r) tono = ((g - b) / (max - min)) % 6;
  else if (max === g) tono = (b - r) / (max - min) + 2;
  else tono = (r - g) / (max - min) + 4;
  tono = (tono * 60 + 360) % 360;
  const base = tono < 15 || tono >= 345 ? 'Rojo'
    : tono < 40 ? (claridad < 0.4 ? 'Marrón' : 'Naranja')
      : tono < 65 ? (claridad < 0.35 ? 'Oliva' : 'Amarillo')
        : tono < 160 ? 'Verde'
          : tono < 195 ? 'Turquesa'
            : tono < 255 ? 'Azul'
              : tono < 290 ? 'Morado'
                : 'Rosa';
  if (base === 'Marrón' || base === 'Oliva') return base;
  if (claridad < 0.3) return `${base} oscuro`;
  if (claridad > 0.78) return `${base} claro`;
  return base;
}

const ROLES_DE_LA_MARCA: RolDeColor[] = ['primario', 'acento', 'secundario', 'apoyo'];

/**
 * La paleta con los colores del dueño (los de su logo, o los que escribió):
 * el más usado es el primario, el siguiente el acento, y así. El fondo y el
 * texto se conservan de la propuesta, salvo que el dueño traiga un color muy
 * claro o muy oscuro que sirva para eso; el texto siempre se lee sobre el fondo.
 * Si al dueño le quedan pocos colores, la paleta se completa con los de la propuesta.
 */
export function paletaConColores<T extends Pick<PropuestaMarca, 'paleta'>>(propuesta: T, colores: string[]): T {
  const unicos = [...new Set(colores.map((c) => c.toUpperCase()))].filter((c) => /^#[0-9A-F]{6}$/.test(c));
  if (unicos.length === 0) return propuesta;
  const deLaPropuesta = (rol: RolDeColor) => propuesta.paleta.find((c) => c.rol === rol);

  const claro = unicos.find(esCasiBlanco);
  const oscuro = unicos.find(esCasiNegro);
  const deMarca = unicos.filter((c) => c !== claro && c !== oscuro).slice(0, ROLES_DE_LA_MARCA.length);

  const fondoHex = claro ?? deLaPropuesta('fondo')?.hex ?? '#FFFFFF';
  const fondo: ColorDeMarca = claro
    ? { hex: claro, rol: 'fondo', nombre: nombreDeColor(claro) }
    : { ...(deLaPropuesta('fondo') ?? { hex: fondoHex, nombre: nombreDeColor(fondoHex) }), rol: 'fondo' };
  const textoPreferido = oscuro ?? deLaPropuesta('texto')?.hex;
  const textoHex = textoLegibleSobre(fondo.hex, textoPreferido).toUpperCase();
  const texto: ColorDeMarca = textoHex === deLaPropuesta('texto')?.hex.toUpperCase()
    ? { ...deLaPropuesta('texto')!, rol: 'texto' }
    : { hex: textoHex, rol: 'texto', nombre: nombreDeColor(textoHex) };

  const marca: ColorDeMarca[] = deMarca.map((hex, i) => ({ hex, rol: ROLES_DE_LA_MARCA[i]!, nombre: nombreDeColor(hex) }));
  if (marca.length === 0) {
    // El logo es solo blanco y negro: el primario sigue siendo el de la propuesta.
    const primario = deLaPropuesta('primario');
    if (primario) marca.push({ ...primario });
  }
  // Si falta para llegar a 4, se completa con los de la propuesta en los usos que quedan libres.
  const usados = new Set<RolDeColor>(['fondo', 'texto', ...marca.map((c) => c.rol)]);
  for (const rol of ROLES_DE_LA_MARCA) {
    if (marca.length + 2 >= 4) break;
    const delAgente = deLaPropuesta(rol);
    if (!usados.has(rol) && delAgente) {
      marca.push({ ...delAgente });
      usados.add(rol);
    }
  }
  if (marca.length + 2 < 4) {
    // Último recurso: un tono suave del primario como color de apoyo.
    const [r, g, b] = hexARgb(marca[0]?.hex ?? fondo.hex);
    const suave = aHex(r + (255 - r) * 0.7, g + (255 - g) * 0.7, b + (255 - b) * 0.7);
    marca.push({ hex: suave, rol: usados.has('apoyo') ? 'secundario' : 'apoyo', nombre: nombreDeColor(suave) });
  }
  return { ...propuesta, paleta: [...marca, fondo, texto] };
}

/** Si un color se puede quitar de la paleta: los usos primario, fondo y texto son obligatorios, y quedan al menos 4. */
export function sePuedeQuitarColor(paleta: Pick<ColorDeMarca, 'rol'>[], indice: number): boolean {
  const color = paleta[indice];
  if (!color || paleta.length <= 4) return false;
  return !(['primario', 'fondo', 'texto'] as RolDeColor[]).includes(color.rol);
}

