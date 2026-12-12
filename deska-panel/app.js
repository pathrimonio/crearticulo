import {
  ChangeError,
  STAGE_LABEL,
  STATUS_LABEL,
  applyChange,
  formatPrice,
  normalize,
  productStatus,
  readCatalog,
  readPhotos,
  stageOf,
  LIMITS,
} from './state.js'
import { FONT_LABEL, buildCatalogHtml, buildCsv, buildWhatsApp, slug } from './catalog.js'

const $ = (id) => document.getElementById(id)

// Acciones de escritura que pueden usar los agentes. Aprobar la marca no está: eso lo hace la persona.
const AGENT_WRITES = new Set([
  'set_business',
  'add_product',
  'update_product',
  'remove_product',
  'set_brand',
  'set_layout',
  'prepare_catalog',
])
const WRITE_ERRORS = new Set(['invalid', 'conflict', 'not_found'])

let state = normalize(null)
let historyCount = 0

// Los cambios van de a uno, para que el panel y un agente no se pisen.
let queue = Promise.resolve()
function serial(fn) {
  const run = queue.then(fn)
  queue = run.catch(() => {})
  return run
}

async function loadState() {
  state = normalize(await deska.storage.get('state'))
  return state
}

async function change(action, input, who) {
  return serial(async () => {
    const prev = await loadState()
    const result = applyChange(prev, action, input, who)
    const history = (await deska.storage.get('history')) ?? []
    // Avisar que está listo no cambia el catálogo: no hace falta poder deshacerlo.
    if (action !== 'prepare_catalog') history.push({ state: prev, label: result.label })
    const kept = history.slice(-LIMITS.history)
    await deska.storage.set('state', result.state)
    await deska.storage.set('history', kept)
    state = result.state
    historyCount = kept.length
    render()
    return result
  })
}

async function undo() {
  return serial(async () => {
    const history = (await deska.storage.get('history')) ?? []
    const last = history.pop()
    if (!last) return
    const current = await loadState()
    const restored = normalize(last.state)
    restored.rev = (current.rev || 0) + 1
    const entry = { at: new Date().toISOString(), who: 'person', label: `deshiciste: ${last.label}` }
    restored.activity = [entry, ...current.activity].slice(0, LIMITS.activity)
    await deska.storage.set('state', restored)
    await deska.storage.set('history', history)
    state = restored
    historyCount = history.length
    render()
  })
}

// Achica la foto a 1200 px como máximo y la guarda en los archivos del panel.
async function keepPhoto(blob) {
  let out = blob
  try {
    const bmp = await createImageBitmap(blob)
    const scale = Math.min(1, 1200 / Math.max(bmp.width, bmp.height))
    const w = Math.round(bmp.width * scale)
    const h = Math.round(bmp.height * scale)
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0, w, h)
    out = canvas.convertToBlob
      ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })
      : await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85))
  } catch {
    out = blob
  }
  const kept = await deska.files.put(out || blob)
  return kept.id
}

// ---------- Acciones de los agentes ----------

let markReady
const whenReady = new Promise((resolve) => (markReady = resolve))

async function answerAgent({ callId, action, input }) {
  await whenReady
  let result
  try {
    if (action === 'read_catalog') {
      result = readCatalog(await loadState())
    } else if (action === 'read_photos') {
      result = readPhotos(await loadState(), input || {})
    } else {
      if (!AGENT_WRITES.has(action)) throw new ChangeError('invalid')
      const data = { ...(input || {}) }
      if (data.photo instanceof Blob) data.photo = await keepPhoto(data.photo)
      else delete data.photo
      const r = await change(action, data, 'agent')
      result = { ok: true, revision: String(r.state.rev) }
      afterAgentWrite(action)
    }
  } catch (err) {
    result =
      action === 'read_catalog' || action === 'read_photos'
        ? action === 'read_photos'
          ? { photos: [], more: false }
          : readCatalog(state)
        : { ok: false, error: WRITE_ERRORS.has(err.code) ? err.code : 'failed' }
  }
  await deska.agent.respond(callId, result).catch((err) => console.warn(`No se pudo responder ${action}: ${err.code}`))
}

async function afterAgentWrite(action) {
  const notice =
    action === 'prepare_catalog'
      ? { title: 'Tu catálogo está listo', body: 'Ábrelo en Crearticulo y guárdalo con un clic.' }
      : action === 'set_brand'
        ? { title: 'Tu agente propuso una marca', body: 'Revísala en Crearticulo y apruébala si te gusta.' }
        : null
  if (!notice) return
  try {
    await deska.notify(notice)
  } catch (err) {
    console.warn(`Aviso no enviado: ${err.code}`)
  }
}

// Escuchar antes de ready(): Deska pudo abrir esta página oculta para una llamada que espera.
deska.on('agent.action', answerAgent)
deska.on('agent.connected', ({ tasks }) => {
  $('mcp-off').hidden = tasks > 0
})

const init = await deska.ready()
await loadState()
historyCount = ((await deska.storage.get('history')) ?? []).length
markReady()

// ---------- Pantalla ----------

const thumbs = new Map()
async function thumbUrl(id) {
  if (thumbs.has(id)) return thumbs.get(id)
  const blob = await deska.files.get(id)
  const url = blob ? URL.createObjectURL(blob) : ''
  thumbs.set(id, url)
  return url
}

let toastTimer = null
function toast(text, error = false) {
  const el = $('toast')
  el.textContent = text
  el.classList.toggle('error', error)
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (el.hidden = true), 4000)
}

function friendly(err) {
  if (err instanceof ChangeError) {
    if (err.code === 'conflict') return 'Ya tienes un producto con ese nombre.'
    if (err.code === 'not_found') return 'Ese producto ya no está en el catálogo.'
    return 'Revisa los datos: algo no está completo.'
  }
  if (err?.code === 'not_focused') return 'Haz clic en el panel y vuelve a intentarlo.'
  if (err?.code === 'storage_full' || err?.code === 'too_large') return 'El panel se quedó sin espacio. Quita algunas fotos.'
  return 'No se pudo completar. Inténtalo otra vez.'
}

async function personDo(action, input) {
  try {
    return await change(action, input, 'person')
  } catch (err) {
    toast(friendly(err), true)
    return null
  }
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v
    else if (k === 'text') node.textContent = v
    else node.setAttribute(k, v)
  }
  for (const c of children) if (c != null) node.append(c)
  return node
}

function render() {
  if (deska.place === 'connector') return
  const { stage, missing } = stageOf(state)
  const b = state.business

  $('stage').textContent = STAGE_LABEL[stage]
  $('undo').hidden = historyCount === 0
  $('intro').hidden = stage !== 'empty'

  const done = {
    business: Boolean(b.name),
    products: state.products.length > 0 && state.products.every((p) => productStatus(p) === 'complete'),
    brand: Boolean(state.brand?.approved),
    ready: stage === 'ready',
  }
  let nowSet = false
  for (const li of $('steps').children) {
    const key = li.dataset.step
    li.classList.toggle('done', done[key])
    const now = !done[key] && !nowSet
    li.classList.toggle('now', now)
    if (now) nowSet = true
  }

  // Negocio
  $('business-line').textContent = b.name ? [b.name, b.category].filter(Boolean).join(' · ') : 'Sin datos'
  const bf = $('business-form')
  if (!bf.contains(document.activeElement)) {
    for (const k of ['name', 'category', 'city', 'currency', 'whatsapp']) bf.elements[k].value = b[k] || (k === 'currency' ? 'PEN' : '')
  }

  // Productos
  const complete = state.products.filter((p) => productStatus(p) === 'complete').length
  $('products-line').textContent = state.products.length ? `${complete} de ${state.products.length} completos` : 'Ninguno'
  const list = $('product-list')
  list.replaceChildren()
  if (!state.products.length) list.append(el('li', { class: 'empty', text: 'Todavía no hay productos.' }))
  for (const p of state.products) {
    const img = el('img', { class: 'thumb', alt: '' })
    if (p.photo) thumbUrl(p.photo).then((u) => u && (img.src = u))
    const status = productStatus(p)
    const btn = el(
      'button',
      { type: 'button', 'aria-label': `Editar ${p.name}` },
      img,
      el('span', { class: 'pname' }, el('b', { text: p.name }), el('span', { text: p.price != null ? formatPrice(p.price, b.currency) : 'Sin precio' })),
      el('span', { class: `chip${status === 'complete' ? ' ok' : ''}`, text: STATUS_LABEL[status] }),
    )
    btn.addEventListener('click', () => openProduct(p.id))
    list.append(el('li', {}, btn))
  }

  // Marca
  const brand = state.brand
  const view = $('brand-view')
  view.replaceChildren()
  if (!brand) {
    $('brand-line').textContent = 'Sin proponer'
    view.append(el('p', { class: 'empty', text: 'Tu agente puede proponerla, o puedes elegirla tú.' }))
  } else {
    $('brand-line').textContent = brand.approved ? 'Aprobada' : 'Propuesta'
    view.append(el('div', { class: 'swatches' }, ...brand.palette.map((c) => el('i', { style: `background:${c}`, title: c }))))
    view.append(el('span', { class: 'font', text: `Letra ${FONT_LABEL[brand.font] || 'Moderna'}` }))
    if (brand.slogan) view.append(el('span', { text: `“${brand.slogan}”` }))
    if (brand.tone) view.append(el('span', { class: 'tone', text: brand.tone }))
  }
  $('approve-brand').hidden = !brand || brand.approved

  // Catálogo
  $('export-line').textContent = stage === 'ready' ? 'Listo' : `${state.perPage} por página`
  for (const r of $('per-page').querySelectorAll('input')) r.checked = Number(r.value) === state.perPage
  $('missing').textContent = missing
  const hasProducts = state.products.length > 0
  for (const id of ['save-html', 'save-csv', 'copy-wa']) $(id).disabled = !hasProducts

  // Actividad
  const act = $('activity')
  act.replaceChildren()
  if (!state.activity.length) act.append(el('li', { class: 'empty', text: 'Aquí verás lo que hacen tú y tus agentes.' }))
  for (const a of state.activity.slice(0, 8)) {
    const time = new Intl.DateTimeFormat(init.locale || 'es-PE', { hour: '2-digit', minute: '2-digit' }).format(new Date(a.at))
    act.append(el('li', {}, el('time', { datetime: a.at, text: time }), el('span', {}, el('b', { text: a.who === 'agent' ? 'Agente: ' : 'Tú: ' }), a.label)))
  }

  const n = state.products.length
  const title = `${STAGE_LABEL[stage]} · ${n} ${n === 1 ? 'producto' : 'productos'}`
  try {
    deska.setTitle(title.slice(0, 60))
  } catch {}
}

// ---------- Formularios ----------

$('business-form').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.currentTarget.elements
  const r = await personDo('set_business', {
    name: f.name.value,
    category: f.category.value,
    city: f.city.value,
    currency: f.currency.value,
    whatsapp: f.whatsapp.value,
  })
  if (r) toast('Negocio guardado.')
})

const productForm = $('product-form')
function openProduct(id) {
  const p = id ? state.products.find((x) => x.id === id) : null
  const f = productForm.elements
  f.id.value = p?.id || ''
  f.name.value = p?.name || ''
  f.price.value = p?.price ?? ''
  f.category.value = p?.category || ''
  f.description.value = p?.description || ''
  f.tags.value = p?.tags || ''
  f.photo.value = ''
  $('product-remove').hidden = !p
  productForm.hidden = false
  f.name.focus()
}

$('add-product').addEventListener('click', () => openProduct(null))
$('product-cancel').addEventListener('click', () => (productForm.hidden = true))
$('product-remove').addEventListener('click', async () => {
  const r = await personDo('remove_product', { id: productForm.elements.id.value })
  if (r) {
    productForm.hidden = true
    toast(`Quitaste un producto. Puedes deshacerlo.`)
  }
})

productForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = productForm.elements
  const data = {
    name: f.name.value,
    price: f.price.value === '' ? null : Number(f.price.value),
    category: f.category.value,
    description: f.description.value,
    tags: f.tags.value,
  }
  const file = f.photo.files?.[0]
  if (file) data.photo = await keepPhoto(file)
  const r = f.id.value ? await personDo('update_product', { ...data, id: f.id.value }) : await personDo('add_product', data)
  if (r) productForm.hidden = true
})

function nameFromFile(fileName) {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
  return (base.charAt(0).toUpperCase() + base.slice(1)).slice(0, 70) || 'Producto'
}

$('photos-input').addEventListener('change', async (e) => {
  const files = [...e.target.files]
  e.target.value = ''
  let added = 0
  for (const file of files) {
    const photo = await keepPhoto(file)
    let name = nameFromFile(file.name)
    for (let n = 2; state.products.some((p) => p.name.toLowerCase() === name.toLowerCase()); n++) name = `${nameFromFile(file.name)} ${n}`
    if (await personDo('add_product', { name, photo })) added++
  }
  if (added) toast(`Agregaste ${added} ${added === 1 ? 'producto' : 'productos'}. Completa su precio y descripción, o pídeselo a tu agente.`)
})

$('approve-brand').addEventListener('click', async () => {
  if (await personDo('approve_brand', {})) toast('Marca aprobada.')
})

const brandForm = $('brand-form')
$('edit-brand').addEventListener('click', () => {
  const f = brandForm.elements
  const brand = state.brand
  if (brand) {
    brand.palette.slice(0, 4).forEach((c, i) => (f[`c${i}`].value = c.toLowerCase()))
    f.font.value = brand.font
    f.slogan.value = brand.slogan || ''
    f.tone.value = brand.tone || ''
  }
  brandForm.hidden = false
})
$('brand-cancel').addEventListener('click', () => (brandForm.hidden = true))
brandForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = brandForm.elements
  const r = await personDo('set_brand', {
    palette: [0, 1, 2, 3].map((i) => f[`c${i}`].value),
    font: f.font.value,
    slogan: f.slogan.value,
    tone: f.tone.value,
    approved: true,
  })
  if (r) {
    brandForm.hidden = true
    toast('Marca guardada y aprobada.')
  }
})

$('per-page').addEventListener('change', (e) => {
  if (e.target.name === 'per_page') personDo('set_layout', { per_page: e.target.value })
})

$('undo').addEventListener('click', () => undo().catch((err) => toast(friendly(err), true)))

// ---------- Guardar ----------

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function saveFile(blob, name, okText) {
  try {
    const saved = await deska.files.save(blob, name)
    if (saved) toast(okText)
  } catch (err) {
    toast(friendly(err), true)
  }
}

$('save-html').addEventListener('click', async () => {
  const btn = $('save-html')
  btn.disabled = true
  try {
    const photos = {}
    for (const p of state.products) {
      if (!p.photo || photos[p.photo]) continue
      const blob = await deska.files.get(p.photo)
      if (blob) photos[p.photo] = await blobToDataUrl(blob)
    }
    const html = buildCatalogHtml(state, photos)
    await saveFile(new Blob([html], { type: 'text/html' }), `catalogo-${slug(state.business.name)}.html`, 'Catálogo guardado. Ábrelo e imprímelo en PDF.')
  } catch (err) {
    toast(friendly(err), true)
  } finally {
    btn.disabled = false
  }
})

$('save-csv').addEventListener('click', () =>
  saveFile(new Blob([buildCsv(state)], { type: 'text/csv' }), `catalogo-${slug(state.business.name)}.csv`, 'Hoja de cálculo guardada.'),
)

$('copy-wa').addEventListener('click', async () => {
  try {
    await deska.clipboard.write(buildWhatsApp(state))
    toast('Copiado. Pégalo en WhatsApp.')
  } catch (err) {
    toast(friendly(err), true)
  }
})

// ---------- Ideas para pedirle al agente ----------

const PROMPTS = [
  'Mira las fotos de mi carpeta de productos y arma mi catálogo en Crearticulo: un producto por foto, con nombre, precio sugerido en soles y una descripción corta.',
  'Revisa mi catálogo en Crearticulo y completa lo que falta en cada producto.',
  'Propón la marca de mi negocio en Crearticulo según mis productos: colores, letra, tono y una frase corta.',
]
for (const text of PROMPTS) {
  const copy = el('button', { type: 'button', class: 'small secondary', text: 'Copiar' })
  copy.addEventListener('click', async () => {
    try {
      await deska.clipboard.write(text)
      toast('Copiado. Pégalo en una tarea de Deska.')
    } catch (err) {
      toast(friendly(err), true)
    }
  })
  $('prompts').append(el('li', {}, el('p', { text: text }), copy))
}

// ---------- Cambios desde otra copia del panel ----------

deska.on('storage', ({ key }) => {
  if (key !== 'state' && key !== 'history') return
  serial(async () => {
    await loadState()
    historyCount = ((await deska.storage.get('history')) ?? []).length
    render()
  })
})

render()
