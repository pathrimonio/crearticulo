// Revisa deska-panel/ sin Deska: panel.json contra las reglas publicadas en deska.dev
// (manifiesto y MCP) y las respuestas de lectura contra sus esquemas de salida.
// Uso: node tools/deska-panel/check.mjs
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../deska-panel')
const manifest = JSON.parse(readFileSync(join(root, 'panel.json'), 'utf8'))
const problems = []
const fail = (where, msg) => problems.push(`${where}: ${msg}`)
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤﻿]/

// Manifiesto
const m = manifest
if (m.schema !== 1) fail('schema', 'debe ser 1')
if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(m.id)) fail('id', 'formato')
if (/^(dev-|deska-)/.test(m.id) || ['deska', 'dex', 'claude', 'openai', 'api', 'sdk'].includes(m.id)) fail('id', 'reservado')
if (!m.name || m.name.length > 40) fail('name', 'hasta 40')
if (!m.description || m.description.length > 140 || /\n/.test(m.description)) fail('description', `una línea hasta 140 (tiene ${m.description?.length})`)
if (m.author && m.author.length > 40) fail('author', 'hasta 40')
if (!['productivity', 'media', 'dev', 'ambient', 'other'].includes(m.category)) fail('category', 'valor')
if (!/^\d+\.\d+\.\d+$/.test(m.version)) fail('version', 'semver')
const PERMS = ['notify', 'open-url', 'clipboard-write', 'account', 'agent', 'rooms', 'sync']
for (const p of m.permissions || []) if (!PERMS.includes(p)) fail('permissions', `desconocido ${p}`)
const panel = m.contributes?.panel
if (!panel?.entry?.endsWith('.html')) fail('contributes.panel.entry', 'falta .html')
for (const side of ['width', 'height']) {
  const v = panel?.size?.[side]
  if (v !== undefined && !(Number.isInteger(v) && v >= 120 && v <= 4000)) fail(`size.${side}`, '120 a 4000')
}
for (const f of [m.icon, panel?.entry]) {
  try { readFileSync(join(root, f)) } catch { fail('archivo', `no existe ${f}`) }
}

// MCP
const hasAgent = (m.permissions || []).includes('agent')
if (hasAgent !== Boolean(m.agent)) fail('agent', 'el permiso y el objeto se necesitan')
if (hasAgent) {
  if ((m.sdk || 1) < 4) fail('sdk', 'agent necesita 4')
  if ((m.network || []).length) fail('network', 'con agent no puede tener hosts')
  if (m.embeds || m.signedInEmbeds) fail('embeds', 'no con agent')
  if ((m.permissions || []).some((p) => p === 'account' || p === 'open-url')) fail('permissions', 'account u open-url no con agent')
  const a = m.agent
  for (const k of Object.keys(a)) if (!['summary', 'actions'].includes(k)) fail('agent', `campo ${k}`)
  if (a.summary !== undefined) {
    if ((m.sdk || 1) < 8) fail('agent.summary', 'necesita sdk 8')
    const s = a.summary.trim()
    if (s.length < 1 || s.length > 200) fail('agent.summary', `1 a 200 (tiene ${s.length})`)
    if (INVISIBLE.test(a.summary)) fail('agent.summary', 'caracter invisible')
  }
  if (!Array.isArray(a.actions) || a.actions.length < 1 || a.actions.length > 16) fail('agent.actions', '1 a 16')
  const names = new Set()
  for (const act of a.actions || []) {
    const w = `action ${act.name}`
    for (const k of Object.keys(act)) if (!['name', 'description', 'kind', 'input', 'output'].includes(k)) fail(w, `campo ${k}`)
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(act.name)) fail(w, 'nombre')
    if (names.has(act.name)) fail(w, 'repetido')
    names.add(act.name)
    if (!act.description || act.description.length > 300 || INVISIBLE.test(act.description)) fail(w, `descripción 1 a 300 (tiene ${act.description?.length})`)
    if (!['read', 'write'].includes(act.kind)) fail(w, 'kind')
    checkSchema(act.input, `${w}.input`, 1, 'input')
    if (act.kind === 'read') {
      if (!act.output) fail(w, 'una lectura necesita output')
      else checkSchema(act.output, `${w}.output`, 1, 'output')
    } else if (act.output) fail(w, 'una escritura no lleva output')
    const tool = `${m.id.replaceAll('-', '_')}__${act.name}`
    if (tool.length > 64) fail(w, 'nombre de herramienta pasa de 64')
  }
}

function checkSchema(node, where, depth, side) {
  if (depth > 4) return fail(where, 'más de 4 niveles')
  if (!node || typeof node !== 'object') return fail(where, 'falta')
  if (depth === 1 && node.type !== 'object') fail(where, 'la raíz es object')
  if (node.description !== undefined && (node.description.length < 1 || node.description.length > 200)) fail(where, 'description')
  const allowed = {
    object: ['type', 'properties', 'required', 'additionalProperties', 'description'],
    string: ['type', 'maxLength', 'enum', 'format', 'description'],
    number: ['type', 'minimum', 'maximum', 'description'],
    integer: ['type', 'minimum', 'maximum', 'description'],
    boolean: ['type', 'description'],
    array: ['type', 'items', 'maxItems', 'description'],
  }[node.type]
  if (!allowed) return fail(where, `tipo ${node.type}`)
  for (const k of Object.keys(node)) if (!allowed.includes(k)) fail(where, `palabra ${k}`)
  if (node.type === 'object') {
    const props = node.properties || {}
    if (Object.keys(props).length > 32) fail(where, 'más de 32 propiedades')
    for (const [k, v] of Object.entries(props)) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(k)) fail(where, `propiedad ${k}`)
      checkSchema(v, `${where}.${k}`, depth + 1, side)
    }
    for (const r of node.required || []) if (!(r in props)) fail(where, `required ${r}`)
    if (node.additionalProperties !== undefined && node.additionalProperties !== false) fail(where, 'additionalProperties')
  }
  if (node.type === 'string') {
    if (!Number.isInteger(node.maxLength) || node.maxLength < 1 || node.maxLength > 4000) fail(where, 'maxLength 1 a 4000')
    if (node.enum) {
      if (node.enum.length < 1 || node.enum.length > 50 || new Set(node.enum).size !== node.enum.length) fail(where, 'enum')
      for (const e of node.enum) if (!/^[A-Za-z0-9 ._-]{1,64}$/.test(e) || e.length > node.maxLength) fail(where, `valor ${e}`)
      if (node.format) fail(where, 'format con enum')
    }
    if (node.format && !((side === 'input' && node.format === 'deska-image') || (side === 'output' && node.format === 'deska-file'))) fail(where, `format ${node.format}`)
  }
  if (node.type === 'array') {
    if (!Number.isInteger(node.maxItems) || node.maxItems < 1 || node.maxItems > 100) fail(where, 'maxItems 1 a 100')
    checkSchema(node.items, `${where}[]`, depth + 1, side)
  }
}

// Valida un valor contra un esquema (como hará Deska con las respuestas).
export function conforms(schema, value, where = '$') {
  const errs = []
  const walk = (s, v, w) => {
    if (s.type === 'object') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return errs.push(`${w} no es objeto`)
      for (const k of Object.keys(v)) if (!(k in (s.properties || {}))) errs.push(`${w}.${k} no está en el esquema`)
      for (const r of s.required || []) if (!(r in v)) errs.push(`${w}.${r} falta`)
      for (const [k, sub] of Object.entries(s.properties || {})) if (k in v) walk(sub, v[k], `${w}.${k}`)
    } else if (s.type === 'array') {
      if (!Array.isArray(v)) return errs.push(`${w} no es lista`)
      if (v.length > s.maxItems) errs.push(`${w} pasa de ${s.maxItems}`)
      v.forEach((x, i) => walk(s.items, x, `${w}[${i}]`))
    } else if (s.type === 'string') {
      if (typeof v !== 'string') return errs.push(`${w} no es texto`)
      if (v.length > s.maxLength) errs.push(`${w} pasa de ${s.maxLength}`)
      if (s.enum && !s.enum.includes(v)) errs.push(`${w} fuera de enum: ${v}`)
    } else if (s.type === 'number' || s.type === 'integer') {
      if (typeof v !== 'number') return errs.push(`${w} no es número`)
      if (s.type === 'integer' && !Number.isInteger(v)) errs.push(`${w} no es entero`)
      if (s.minimum !== undefined && v < s.minimum) errs.push(`${w} menor que ${s.minimum}`)
      if (s.maximum !== undefined && v > s.maximum) errs.push(`${w} mayor que ${s.maximum}`)
    } else if (s.type === 'boolean' && typeof v !== 'boolean') errs.push(`${w} no es booleano`)
  }
  walk(schema, value, where)
  return errs
}

// Recorre un caso completo con la lógica del panel y revisa cada respuesta.
const { applyChange, emptyState, readCatalog, readPhotos, stageOf } = await import(join(root, 'state.js'))
const { buildCatalogHtml, buildCsv, buildWhatsApp } = await import(join(root, 'catalog.js'))
const { countColors, proposeBrand } = await import(join(root, 'brand.js'))
const out = Object.fromEntries((m.agent?.actions || []).filter((a) => a.output).map((a) => [a.name, a.output]))
const ins = Object.fromEntries((m.agent?.actions || []).map((a) => [a.name, a.input]))
const step = (s, action, input, who = 'agent') => {
  if (ins[action]) {
    const e = conforms(ins[action], input)
    if (e.length) fail(`entrada ${action}`, e.join('; '))
  }
  return applyChange(s, action, input, who).state
}
const expectError = (s, action, input, code, who = 'agent') => {
  try { applyChange(s, action, input, who); fail(`error ${action}`, `esperaba ${code}`) } catch (e) { if (e.code !== code) fail(`error ${action}`, `${e.code} en vez de ${code}`) }
}

let s = emptyState()
const check = (label) => {
  for (const [name, fn] of [['read_catalog', readCatalog], ['read_photos', readPhotos]]) {
    const e = conforms(out[name], fn(s, {}))
    if (e.length) fail(`${label} ${name}`, e.join('; '))
  }
}
check('vacío')
if (stageOf(s).stage !== 'empty') fail('etapa', 'vacío')
s = step(s, 'set_business', { name: 'Pathrimonio Club', category: 'Aire libre', city: 'Lima', currency: 'PEN', whatsapp: '987 654 321' })
s = step(s, 'add_product', { name: 'Bicicleta de montaña', price: 1890, photo: 'f1' })
s = step(s, 'add_product', { name: 'Carpa para 4 personas', price: 620, description: 'Liviana y fácil de armar.', photo: 'f2', tags: 'camping, lluvia' })
expectError(s, 'add_product', { name: 'bicicleta de MONTANA' }, 'conflict')
expectError(s, 'update_product', { product: 'Kayak', price: 1 }, 'not_found')
expectError(s, 'approve_brand', {}, 'invalid', 'agent')
expectError(s, 'set_brand', { palette: ['#123'] }, 'invalid')
expectError(s, 'prepare_catalog', {}, 'invalid')
check('cargando')
if (stageOf(s).stage !== 'products') fail('etapa', 'productos')
s = step(s, 'update_product', { product: 'bicicleta de montana', description: 'Aro 29, 21 cambios.' })
s = step(s, 'set_brand', { palette: ['#8C3B2E', '#F59E0B', '#fff', '#1C1917'], font: 'serif', tone: 'Cercano', slogan: 'Todo para salir' })
if (stageOf(s).stage !== 'brand') fail('etapa', 'marca')
if (s.brand.approved) fail('marca', 'una propuesta del agente no queda aprobada')
s = applyChange(s, 'approve_brand', {}, 'person').state
if (stageOf(s).stage !== 'ready') fail('etapa', 'listo')
s = step(s, 'set_layout', { per_page: '4' })
s = step(s, 'prepare_catalog', {})
check('listo')
for (let i = 0; i < 12; i++) s = step(s, 'add_product', { name: `Extra ${i}`, photo: `x${i}` })
const page = readPhotos(s, {})
if (page.photos.length !== 10 || !page.more) fail('read_photos', 'paginado')
check('muchos')
s = step(s, 'remove_product', { product: 'Extra 0' })
const html = buildCatalogHtml(s, { f1: 'data:image/png;base64,AAAA' })
if (!html.includes('Pathrimonio Club') || !html.includes('per-4') || !html.includes('wa.me/51987654321')) fail('catálogo', 'contenido')
if (buildCatalogHtml({ ...s, business: { ...s.business, name: '<script>x</script>' } }).includes('<script>x')) fail('catálogo', 'sin escapar')
if (!buildCsv(s).includes('Carpa para 4 personas')) fail('csv', 'contenido')
if (!buildWhatsApp(s).includes('S/ 1,890') && !buildWhatsApp(s).includes('S/ 1.890')) fail('whatsapp', 'precio')

// La marca que el panel propone con los colores de las fotos
const px = []
for (let i = 0; i < 300; i++) px.push(180, 40, 40, 255) // rojo de la foto
for (let i = 0; i < 120; i++) px.push(240, 190, 40, 255) // amarillo
for (let i = 0; i < 500; i++) px.push(250, 250, 250, 255) // fondo blanco, no cuenta
const proposed = proposeBrand(countColors(new Uint8ClampedArray(px)), { category: 'Postres caseros' })
if (proposed.font !== 'rounded') fail('propose_brand', 'letra según rubro')
if (!/^#[0-9A-F]{6}$/.test(proposed.palette[0]) || proposed.palette.length !== 4) fail('propose_brand', 'colores')
if (parseInt(proposed.palette[0].slice(1, 3), 16) <= parseInt(proposed.palette[0].slice(3, 5), 16)) fail('propose_brand', 'el principal sale de la foto')
if (proposeBrand(new Map(), { category: 'Ferretería' }).palette[0] !== '#1F4E5F') fail('propose_brand', 'reserva sin fotos')
const fromPhotos = step(s, 'set_brand', proposed, 'agent')
if (fromPhotos.brand.approved) fail('propose_brand', 'queda pendiente')

if (problems.length) {
  console.error(`Hay ${problems.length} problemas:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log(`panel.json y la lógica del panel pasan (${m.agent?.actions.length || 0} acciones).`)
