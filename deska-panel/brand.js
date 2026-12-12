// La marca que el panel propone por sí mismo, sin internet: colores sacados de las fotos
// de los productos y una letra según el rubro. Puro, para poder probarlo en Node.

const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()

function hsl(r, g, b) {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  return { h: (h * 60 + 360) % 360, s, l }
}

// Cuenta los colores de píxeles RGBA (de fotos ya achicadas), en cajas de 16 tonos por canal.
// Deja fuera el fondo: casi blanco, casi negro y grises.
export function countColors(pixels, counts = new Map()) {
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]
    const { s, l } = hsl(r, g, b)
    if (l > 0.9 || l < 0.08 || s < 0.18) continue
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const c = counts.get(key) || { n: 0, r: 0, g: 0, b: 0 }
    c.n++
    c.r += r
    c.g += g
    c.b += b
    counts.set(key, c)
  }
  return counts
}

function hueGap(a, b) {
  const d = Math.abs(a - b)
  return Math.min(d, 360 - d)
}

// Oscurece un color hasta que el texto blanco se lea encima.
function deepen([r, g, b]) {
  const lum = (v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  for (let k = 0; k < 10; k++) {
    const L = 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b)
    if (1.05 / (L + 0.05) >= 4.5) break
    r *= 0.85
    g *= 0.85
    b *= 0.85
  }
  return [r, g, b]
}

const FONT_BY_WORD = [
  [/dulce|postre|torta|pastel|helad|panad|cafe|café|juguet|niñ|bebé|bebe|mascota/i, 'rounded'],
  [/moda|ropa|joya|boutique|belleza|cosm|vino|flor|decor|arte/i, 'serif'],
  [/ferret|taller|bici|auto|moto|herram|construc|deport|gym|cerve/i, 'slab'],
]
// Colores de reserva por rubro, cuando no hay fotos con color.
const FALLBACK = { rounded: ['#B4536A', '#F2A65A'], serif: ['#2F3E46', '#C9A227'], slab: ['#1F4E5F', '#E4572E'], sans: ['#1C1917', '#F59E0B'] }

export function fontFor(words) {
  for (const [re, font] of FONT_BY_WORD) if (re.test(words || '')) return font
  return 'sans'
}

// Devuelve la marca para set_brand: { palette, font, tone }.
export function proposeBrand(counts, business = {}, hint = '') {
  const font = fontFor(`${hint} ${business.category || ''} ${business.name || ''}`)
  const groups = [...counts.values()].filter((c) => c.n > 0).sort((a, b) => b.n - a.n)
  const picked = []
  for (const c of groups) {
    const rgb = [c.r / c.n, c.g / c.n, c.b / c.n]
    const h = hsl(...rgb).h
    if (picked.every((p) => hueGap(p.h, h) > 35)) picked.push({ rgb, h })
    if (picked.length === 2) break
  }
  let main
  let accent
  if (picked.length === 0) {
    ;[main, accent] = FALLBACK[font]
  } else {
    main = toHex(...deepen(picked[0].rgb))
    accent = picked[1] ? toHex(...picked[1].rgb) : FALLBACK[font][1]
  }
  return {
    palette: [main, accent, '#FAFAF9', '#1C1917'],
    font,
    tone: (hint || 'Colores tomados de las fotos de tus productos').slice(0, 120),
  }
}
