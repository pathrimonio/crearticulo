/**
 * Recorte rápido, sin modelo: separa el producto del fondo de la foto por
 * color, empezando por los bordes. Sirve para fotos sobre un fondo parejo
 * (una mesa, una pared, una cartulina) y como respaldo si el recorte con
 * inteligencia artificial no se puede cargar. Todo corre en el navegador.
 */

export class SinContraste extends Error {
  constructor() {
    super('No pudimos distinguir el producto del fondo de la foto. Prueba con una foto sobre un fondo más parejo.');
  }
}

const distancia = (px: Uint8ClampedArray, i: number, r: number, g: number, b: number) =>
  Math.hypot(px[i]! - r, px[i + 1]! - g, px[i + 2]! - b);

const mediana = (valores: number[]) => {
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.floor(orden.length / 2)] ?? 0;
};

/** Suaviza el borde de la máscara para que el recorte no se vea dentado. */
function suavizar(alfa: Uint8ClampedArray, ancho: number, alto: number): Uint8ClampedArray {
  const salida = new Uint8ClampedArray(alfa.length);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let suma = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= ancho || yy >= alto) continue;
          suma += alfa[yy * ancho + xx]!;
          n += 1;
        }
      }
      salida[y * ancho + x] = suma / n;
    }
  }
  return salida;
}

/**
 * Devuelve la transparencia de cada píxel (0 fondo, 255 producto) de una
 * imagen RGBA. Lanza SinContraste si casi todo es fondo o casi nada lo es.
 */
export function mascaraPorColorDeFondo(px: Uint8ClampedArray, ancho: number, alto: number): Uint8ClampedArray {
  const borde: number[] = [];
  for (let x = 0; x < ancho; x++) borde.push(x, (alto - 1) * ancho + x);
  for (let y = 1; y < alto - 1; y++) borde.push(y * ancho, y * ancho + ancho - 1);

  const r = mediana(borde.map((p) => px[p * 4]!));
  const g = mediana(borde.map((p) => px[p * 4 + 1]!));
  const b = mediana(borde.map((p) => px[p * 4 + 2]!));
  const dispersion = borde.reduce((s, p) => s + distancia(px, p * 4, r, g, b), 0) / borde.length;
  const tolerancia = Math.min(80, Math.max(24, dispersion * 2.5 + 18));

  const fondo = new Uint8Array(ancho * alto);
  const cola = new Int32Array(ancho * alto);
  let inicio = 0;
  let fin = 0;
  for (const p of borde) {
    if (fondo[p] || distancia(px, p * 4, r, g, b) > tolerancia) continue;
    fondo[p] = 1;
    cola[fin++] = p;
  }
  while (inicio < fin) {
    const p = cola[inicio++]!;
    const x = p % ancho;
    const vecinos = [x > 0 ? p - 1 : -1, x < ancho - 1 ? p + 1 : -1, p - ancho, p + ancho];
    for (const q of vecinos) {
      if (q < 0 || q >= ancho * alto || fondo[q]) continue;
      const alColor = distancia(px, q * 4, r, g, b);
      // Acepta un fondo con sombras suaves: cerca del color del borde o muy parecido al vecino.
      const alVecino = distancia(px, q * 4, px[p * 4]!, px[p * 4 + 1]!, px[p * 4 + 2]!);
      if (alColor <= tolerancia || (alVecino <= 6 && alColor <= tolerancia * 1.6)) {
        fondo[q] = 1;
        cola[fin++] = q;
      }
    }
  }

  const alfa = new Uint8ClampedArray(ancho * alto);
  let producto = 0;
  for (let i = 0; i < alfa.length; i++) {
    alfa[i] = fondo[i] ? 0 : 255;
    if (!fondo[i]) producto += 1;
  }
  const parte = producto / alfa.length;
  if (parte < 0.02 || parte > 0.97) throw new SinContraste();
  return suavizar(alfa, ancho, alto);
}

/** El rectángulo que ocupa el producto (transparencia mayor a 16), con un margen. */
export function cajaDelProducto(alfa: Uint8ClampedArray, ancho: number, alto: number, margen = 0.03) {
  let [x0, y0, x1, y1] = [ancho, alto, -1, -1];
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      if (alfa[y * ancho + x]! <= 16) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { x: 0, y: 0, ancho, alto };
  const m = Math.round(Math.max(x1 - x0, y1 - y0) * margen);
  const x = Math.max(0, x0 - m);
  const y = Math.max(0, y0 - m);
  return { x, y, ancho: Math.min(ancho, x1 + m + 1) - x, alto: Math.min(alto, y1 + m + 1) - y };
}
