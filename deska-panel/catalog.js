// Arma los archivos que guarda la persona: el catálogo en HTML (listo para imprimir en PDF),
// la hoja de cálculo en CSV y el texto para WhatsApp. Funciones puras, sin DOM.

import { formatPrice } from './state.js'

export const FONT_STACKS = {
  serif: "Georgia, 'Times New Roman', serif",
  sans: "'Helvetica Neue', Arial, system-ui, sans-serif",
  rounded: "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif",
  slab: "Rockwell, 'Roboto Slab', 'Courier New', serif",
}

export const FONT_LABEL = { serif: 'Clásica', sans: 'Moderna', rounded: 'Amigable', slab: 'Con carácter' }

const DEFAULT_PALETTE = ['#8C3B2E', '#F59E0B', '#FFFFFF', '#1C1917']

export function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

function luminance(hexColor) {
  const n = parseInt(hexColor.slice(1), 16)
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

export const textOn = (hexColor) => (luminance(hexColor) > 0.4 ? '#1C1917' : '#FFFFFF')

export function slug(text) {
  return (
    String(text || 'catalogo')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'catalogo'
  )
}

function chunk(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

function waLink(number) {
  const digits = String(number || '').replace(/\D/g, '')
  if (digits.length < 7) return ''
  return `https://wa.me/${digits.length === 9 ? '51' + digits : digits}`
}

// photos: { [fileId]: dataUrl }
export function buildCatalogHtml(state, photos = {}, today = new Date()) {
  const b = state.business
  const brand = state.brand || { palette: DEFAULT_PALETTE, font: 'sans', tone: '', slogan: '' }
  const [primary, accent = primary] = brand.palette
  const ink = '#1C1917'
  const font = FONT_STACKS[brand.font] || FONT_STACKS.sans
  const perPage = state.perPage || 3
  const pages = chunk(state.products, perPage)
  const name = escapeHtml(b.name || 'Mi negocio')
  const wa = waLink(b.whatsapp)
  const date = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(today)

  const card = (p) => {
    const src = p.photo && photos[p.photo]
    const tags = String(p.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 4)
    return `<article class="card">
      <div class="photo">${src ? `<img src="${src}" alt="${escapeHtml(p.name)}">` : '<span>Sin foto</span>'}</div>
      <div class="info">
        ${p.category ? `<p class="cat">${escapeHtml(p.category)}</p>` : ''}
        <h3>${escapeHtml(p.name)}</h3>
        ${p.description ? `<p class="desc">${escapeHtml(p.description)}</p>` : ''}
        ${tags.length ? `<p class="tags">${tags.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</p>` : ''}
        ${p.price != null ? `<p class="price">${escapeHtml(formatPrice(p.price, b.currency))}</p>` : ''}
      </div>
    </article>`
  }

  const footer = (n) => `<footer><span>${name}</span>${b.whatsapp ? `<span>WhatsApp ${escapeHtml(b.whatsapp)}</span>` : ''}<span>${n}</span></footer>`

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Catálogo de ${name}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #E7E5E4; color: ${ink}; font-family: ${font}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .tip { max-width: 210mm; margin: 16px auto; padding: 10px 14px; background: #FFF7E6; border: 1px solid #F59E0B; border-radius: 10px; font: 14px/1.4 system-ui, sans-serif; }
  .page { width: 210mm; height: 297mm; margin: 16px auto; background: #FFFFFF; position: relative; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 4px 18px rgba(0,0,0,.12); page-break-after: always; break-after: page; }
  .cover { background: ${primary}; color: ${textOn(primary)}; justify-content: center; padding: 28mm 22mm; }
  .cover .band { position: absolute; left: 0; right: 0; bottom: 0; height: 14mm; display: flex; }
  .cover .band i { flex: 1; }
  .cover h1 { font-size: 46pt; line-height: 1.05; margin: 0 0 8mm; }
  .cover .slogan { font-size: 18pt; margin: 0 0 14mm; opacity: .92; }
  .cover .meta { font-size: 12pt; opacity: .85; margin: 2mm 0; }
  .cover .badge { display: inline-block; margin-top: 10mm; padding: 3mm 6mm; border-radius: 999px; background: ${accent}; color: ${textOn(accent)}; font-size: 12pt; }
  .head { padding: 10mm 14mm 4mm; display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2mm solid ${accent}; }
  .head h2 { margin: 0; font-size: 18pt; color: ${primary}; }
  .head span { font-size: 10pt; color: #78716C; }
  .grid { flex: 1; padding: 8mm 14mm; display: grid; gap: 7mm; }
  .per-2 .grid { grid-template-rows: 1fr 1fr; }
  .per-3 .grid { grid-template-rows: 1fr 1fr 1fr; }
  .per-4 .grid { grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; }
  .card { display: flex; gap: 6mm; border: 1px solid #E7E5E4; border-radius: 5mm; overflow: hidden; background: #FFFFFF; min-height: 0; }
  .per-4 .card { flex-direction: column; gap: 0; }
  .photo { flex: 0 0 45%; background: #F5F5F4; display: flex; align-items: center; justify-content: center; color: #A8A29E; min-height: 0; }
  .per-4 .photo { flex: 0 0 52%; }
  .photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .info { padding: 6mm 6mm 6mm 0; display: flex; flex-direction: column; gap: 2mm; min-width: 0; }
  .per-4 .info { padding: 4mm 5mm; }
  .cat { margin: 0; font-size: 9pt; text-transform: uppercase; letter-spacing: .08em; color: ${primary}; }
  h3 { margin: 0; font-size: 16pt; line-height: 1.15; }
  .per-4 h3 { font-size: 13pt; }
  .desc { margin: 0; font-size: 10.5pt; line-height: 1.45; color: #44403C; overflow: hidden; }
  .per-4 .desc { font-size: 9.5pt; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; }
  .tags { margin: 0; display: flex; flex-wrap: wrap; gap: 1.5mm; }
  .tags span { font-size: 8.5pt; padding: .8mm 2.5mm; border-radius: 999px; background: #F5F5F4; color: #57534E; }
  .price { margin: auto 0 0; font-size: 17pt; font-weight: 700; color: ${primary}; }
  footer { display: flex; justify-content: space-between; padding: 4mm 14mm 7mm; font-size: 9pt; color: #78716C; }
  .back { justify-content: center; align-items: center; text-align: center; padding: 30mm; background: ${accent}; color: ${textOn(accent)}; }
  .back h2 { font-size: 28pt; margin: 0 0 6mm; }
  .back p { font-size: 14pt; margin: 2mm 0; }
  .back a { color: inherit; }
  @media print { body { background: none; } .tip { display: none; } .page { margin: 0; box-shadow: none; } }
</style>
</head>
<body>
<p class="tip">Para tenerlo en PDF: ábrelo en tu navegador, elige <b>Imprimir</b> y luego <b>Guardar como PDF</b>.</p>
<section class="page cover">
  <h1>${name}</h1>
  ${brand.slogan ? `<p class="slogan">${escapeHtml(brand.slogan)}</p>` : ''}
  ${b.category ? `<p class="meta">${escapeHtml(b.category)}</p>` : ''}
  ${b.city ? `<p class="meta">${escapeHtml(b.city)}</p>` : ''}
  <span class="badge">Catálogo · ${escapeHtml(date)}</span>
  <div class="band">${brand.palette.map((c) => `<i style="background:${c}"></i>`).join('')}</div>
</section>
${pages
  .map(
    (group, i) => `<section class="page per-${perPage}">
  <div class="head"><h2>${name}</h2><span>Página ${i + 2}</span></div>
  <div class="grid">${group.map(card).join('')}</div>
  ${footer(i + 2)}
</section>`,
  )
  .join('\n')}
<section class="page back">
  <h2>¿Te gustó algo?</h2>
  ${b.whatsapp ? `<p>Escríbenos por WhatsApp al ${escapeHtml(b.whatsapp)}</p>` : ''}
  ${wa ? `<p><a href="${wa}">${escapeHtml(wa.replace('https://', ''))}</a></p>` : ''}
  <p>${name}${b.city ? ` · ${escapeHtml(b.city)}` : ''}</p>
</section>
</body>
</html>
`
}

const csvCell = (value) => {
  const s = String(value ?? '')
  // Evita que la hoja de cálculo tome una celda como fórmula.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function buildCsv(state) {
  const head = ['Producto', 'Precio', 'Moneda', 'Categoría', 'Descripción', 'Etiquetas']
  const rows = state.products.map((p) => [p.name, p.price ?? '', state.business.currency, p.category, p.description, p.tags])
  return '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function buildWhatsApp(state) {
  const b = state.business
  const lines = [`*${b.name || 'Mi catálogo'}*`]
  if (state.brand?.slogan) lines.push(`_${state.brand.slogan}_`)
  lines.push('')
  for (const p of state.products) {
    const pr = p.price != null ? ` · ${formatPrice(p.price, b.currency)}` : ''
    lines.push(`• ${p.name}${pr}`)
  }
  lines.push('')
  lines.push('Escríbeme para separar el tuyo.')
  return lines.join('\n').slice(0, 60000)
}
