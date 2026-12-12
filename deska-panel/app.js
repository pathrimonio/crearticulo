import { ChangeError, applyChange, formatPrice, normalize, productStatus, readCatalog, readPhotos, stageOf, LIMITS } from './state.js'
import { buildCatalogHtml, buildCsv, buildWhatsApp, escapeHtml, slug, textOn } from './catalog.js'
import { countColors, proposeBrand } from './brand.js'

const $ = (id) => document.getElementById(id)

// Acciones de escritura que pueden usar los agentes. Aprobar la marca no está: eso lo hace la persona.
const AGENT_WRITES = new Set(['set_business', 'add_product', 'update_product', 'remove_product', 'set_brand', 'set_layout', 'prepare_catalog'])
const WRITE_ERRORS = new Set(['invalid', 'conflict', 'not_found'])
// Si el agente hizo algo en estos minutos, su ayudante se muestra trabajando.
const WORKING_MS = 3 * 60 * 1000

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
    if (!last) return false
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
    return true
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
    const canvas =
      typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })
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

// La marca que el panel propone solo, con los colores de las fotos de los productos.
async function brandFromPhotos(input = {}) {
  const counts = new Map()
  for (const p of state.products.filter((x) => x.photo).slice(0, 12)) {
    try {
      const blob = await deska.files.get(p.photo)
      if (!blob) continue
      const bmp = await createImageBitmap(blob)
      const canvas =
        typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(48, 48) : Object.assign(document.createElement('canvas'), { width: 48, height: 48 })
      const ctx = canvas.getContext('2d')
      ctx.drawImage(bmp, 0, 0, 48, 48)
      countColors(ctx.getImageData(0, 0, 48, 48).data, counts)
    } catch {
      // Una foto que no se puede leer no frena la propuesta.
    }
  }
  const brand = proposeBrand(counts, state.business, input.tone)
  if (input.slogan) brand.slogan = input.slogan
  return brand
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
    } else if (action === 'propose_brand') {
      await loadState()
      if (!state.products.length) throw new ChangeError('invalid', 'sin productos')
      const r = await change('set_brand', await brandFromPhotos(input || {}), 'agent')
      result = { ok: true, revision: String(r.state.rev) }
      afterAgentWrite('set_brand')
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
    if (action === 'read_photos') result = { photos: [], more: false }
    else if (action === 'read_catalog') result = readCatalog(state)
    else result = { ok: false, error: WRITE_ERRORS.has(err.code) ? err.code : 'failed' }
  }
  await deska.agent.respond(callId, result).catch((err) => console.warn(`No se pudo responder ${action}: ${err.code}`))
}

async function afterAgentWrite(action) {
  const notice =
    action === 'prepare_catalog'
      ? { title: 'Tu catálogo está listo', body: 'Ábrelo en Crearticulo y descárgalo con un toque.' }
      : action === 'set_brand'
        ? { title: 'Tu marca está lista', body: 'Mírala en Crearticulo y dinos si te gusta.' }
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

// ---------- Lo que se le pide al agente ----------

function requestText(kind) {
  const name = state.business.name ? ` Mi negocio se llama ${state.business.name}.` : ''
  const how = 'Usa las acciones del panel Crearticulo, no leas la pantalla.'
  if (kind === 'brand') {
    return `Propón otra marca para mi catálogo en Crearticulo, distinta de la actual: llama a set_brand con colores nuevos, letra, tono y una frase corta que vaya con mis productos.${name} ${how}`
  }
  if (kind === 'folder') {
    return `Arma el catálogo de mi negocio en Crearticulo con las fotos de esta carpeta. Por cada foto llama a add_product con la foto, un nombre claro, un precio sugerido en soles y una descripción corta. Después llama a set_business con el nombre del negocio, a set_brand con colores, letra y frase según mis productos, y a prepare_catalog al terminar. ${how}`
  }
  const lines = state.products.map((p) => {
    const missing = [p.photo ? null : 'foto', p.price == null ? 'precio' : null, p.description ? null : 'descripción'].filter(Boolean)
    const price = p.price != null ? formatPrice(p.price, state.business.currency) : null
    return `- ${p.name}${price ? `: ${price}` : ''}${missing.length ? ` (falta ${missing.join(', ')})` : ' (completo)'}`
  })
  const list = lines.length ? `\n\nMis productos ahora:\n${lines.join('\n')}\n\n` : ' '
  return `Arma mi catálogo en Crearticulo.${name}${list}Por cada producto incompleto llama a update_product con su nombre actual y pon un nombre claro, un precio sugerido en soles, una descripción corta y su categoría; las fotos van adjuntas y read_photos las trae todas. Luego llama a set_brand con colores, letra y una frase que vayan con mis productos (o a propose_brand para que el panel tome los colores de las fotos), y a prepare_catalog cuando todo esté completo. ${how}`.slice(0, 8000)
}

// Fotos para adjuntar: primero las de los productos que faltan.
function offerFiles() {
  const order = [...state.products].sort((a, b) => Number(hasCard(a)) - Number(hasCard(b)))
  return [...new Set(order.map((p) => p.photo).filter(Boolean))].slice(0, 6)
}

// Deja "Send to task" de Deska siempre listo con el catálogo de ahora. Se retira cuando no hay nada que pedir.
let offeredRev = -1
let offerTimer = null
function syncOffer() {
  if (deska.place !== 'panel' || !deska.agent?.offer || state.rev === offeredRev) return
  clearTimeout(offerTimer)
  offerTimer = setTimeout(async () => {
    offeredRev = state.rev
    const { stage } = stageOf(state)
    const content = !state.products.length || stage === 'ready' ? {} : { text: requestText('catalog'), files: offerFiles() }
    try {
      await deska.agent.offer(content)
    } catch (err) {
      console.warn(`Send to task no se actualizó: ${err.code}`)
    }
  }, 800)
}

// Prende el botón de Deska para mandar el pedido a una tarea. Si no se puede, lo copia.
async function askAgent(kind) {
  const files = offerFiles()
  const text = requestText(kind)
  const hint = $('send-hint')
  try {
    if (!deska.agent?.offer) throw Object.assign(new Error('no_offer'), { code: 'no_offer' })
    await deska.agent.offer(kind === 'folder' ? { text } : { text, files })
    offeredRev = state.rev
    hint.textContent = 'Listo. Toca «Send to task» en la barra de Deska y elige una tarea (Claude Code, Codex u otro agente). Dex no puede leer este panel.'
    hint.hidden = false
    return true
  } catch {
    try {
      await deska.clipboard.write(text)
      hint.textContent = 'Copié el pedido. Pégalo en una tarea de Deska (no en Dex) y tu agente empieza.'
      hint.hidden = false
      toast('Pedido copiado.')
      return true
    } catch (err) {
      toast(friendly(err), true)
      return false
    }
  }
}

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
function toast(text, error = false, canUndo = false) {
  $('toast-text').textContent = text
  $('toast').classList.toggle('error', error)
  $('toast-undo').hidden = !canUndo
  $('toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('toast').hidden = true), canUndo ? 6000 : 4000)
}

function friendly(err) {
  if (err instanceof ChangeError) {
    if (err.code === 'conflict') return 'Ya tienes un producto con ese nombre.'
    if (err.code === 'not_found') return 'Ese producto ya no está en tu catálogo.'
    return 'Revisa los datos: algo no está completo.'
  }
  if (err?.code === 'not_focused') return 'Toca el panel y vuelve a intentarlo.'
  if (err?.code === 'storage_full' || err?.code === 'too_large') return 'El panel se quedó sin espacio. Quita algunas fotos.'
  return 'No se pudo hacer. Inténtalo otra vez.'
}

async function personDo(action, input, okText) {
  try {
    const r = await change(action, input, 'person')
    if (okText) toast(okText, false, action !== 'prepare_catalog')
    return r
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

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const hasCard = (p) => p.price != null && Boolean(p.description)
const agentBusy = () => {
  const last = state.activity.find((a) => a.who === 'agent')
  return Boolean(last) && Date.now() - new Date(last.at).getTime() < WORKING_MS
}

// Portada en miniatura con los colores de la marca.
function paintCover(node, line) {
  const brand = state.brand
  const palette = brand?.palette?.length ? brand.palette : ['#1C1917', '#F59E0B', '#FAFAF9']
  const main = palette[0]
  node.style.background = main
  node.style.color = textOn(main)
  node.innerHTML =
    `<b>${escapeHtml(state.business.name || 'Tu negocio')}</b>` +
    `<span>${escapeHtml(line || brand?.slogan || '')}</span>` +
    `<span class="band">${palette.map((c) => `<i style="background:${escapeHtml(c)}"></i>`).join('')}</span>`
}

// Los ayudantes del equipo, con el mismo lenguaje que la web.
function team() {
  const ps = state.products
  const n = ps.length
  const noPhoto = ps.filter((p) => !p.photo).length
  const cards = ps.filter(hasCard).length
  const busy = agentBusy()
  const { stage } = stageOf(state)
  const helpers = [
    {
      name: 'Ordena tus productos',
      status: n && !noPhoto ? 'listo' : n ? 'te_espera' : 'en_espera',
      detail: !n ? 'Esperando tus fotos' : noPhoto ? `Falta la foto de ${plural(noPhoto, 'producto', 'productos')}` : plural(n, 'producto', 'productos'),
    },
    {
      name: 'Escribe tus fichas',
      status: n && cards === n ? 'listo' : 'en_espera',
      detail: n ? `${cards} de ${plural(n, 'ficha lista', 'fichas listas')}` : 'Nombre, precio y descripción',
    },
    {
      name: 'Diseña tu marca',
      status: state.brand?.approved ? 'listo' : state.brand ? 'te_espera' : 'en_espera',
      detail: state.brand?.approved ? 'Aprobada por ti' : state.brand ? 'Revisa tu marca arriba' : 'Colores, letra y una frase',
    },
    {
      name: 'Arma tu catálogo',
      status: stage === 'ready' ? 'listo' : 'en_espera',
      detail: stage === 'ready' ? 'Listo para descargar' : 'Cuando todo lo demás esté listo',
    },
  ]
  // El agente trabaja en lo primero que le toca.
  if (busy) {
    const next = helpers.find((h, i) => (i === 1 || i === 2) && h.status === 'en_espera')
    if (next) next.status = 'trabajando'
  }
  return helpers
}

const STATUS_TEXT = { en_espera: 'En espera', trabajando: 'Trabajando', te_espera: 'Te toca a ti', listo: 'Listo' }
const FILL = { listo: 1, te_espera: 1, trabajando: 0.6, en_espera: 0 }
const HEADER = { empty: 'Sin empezar', products: 'Tu equipo trabaja', brand: 'Te toca ver tu marca', ready: 'Tu catálogo está listo' }

function screenFor(stage) {
  if (stage === 'ready') return 'ready'
  if (!state.products.length && !state.business.name) return 'start'
  return 'work'
}

function render() {
  if (deska.place === 'connector') return
  const { stage } = stageOf(state)
  const b = state.business
  const screen = screenFor(stage)

  $('business-name').textContent = b.name || 'Crearticulo'
  $('stage').textContent = HEADER[stage]
  for (const s of ['start', 'work', 'ready']) $(`screen-${s}`).hidden = s !== screen
  $('change').hidden = screen === 'start'
  $('undo').hidden = historyCount === 0

  if (screen === 'work') renderWork()
  if (screen === 'ready') renderReady()
  if (!$('change').hidden) renderChange()
  syncOffer()

  const n = state.products.length
  try {
    deska.setTitle(`${HEADER[stage]} · ${plural(n, 'producto', 'productos')}`.slice(0, 60))
  } catch {}
}

function renderWork() {
  const brand = state.brand
  $('brand-review').hidden = !brand || brand.approved
  if (brand && !brand.approved) paintCover($('brand-cover'), brand.slogan || brand.tone)

  const helpers = team()
  $('strip').replaceChildren(
    ...helpers.map((h) => {
      const i = el('i')
      i.style.transform = `scaleX(${FILL[h.status]})`
      return el('span', { class: h.status }, i)
    }),
  )
  $('team').replaceChildren(
    ...helpers.map((h) => el('li', {}, el('b', { text: h.name }), el('span', { class: `chip ${h.status}`, text: STATUS_TEXT[h.status] }), el('p', { text: h.detail }))),
  )

  const agentLeft = state.products.some((p) => !hasCard(p)) || !state.brand
  $('nudge').hidden = !agentLeft || agentBusy() || !state.products.length
  $('auto-brand').hidden = Boolean(state.brand) || !state.products.some((p) => p.photo)

  const recent = state.activity.slice(0, 4)
  $('latest-card').hidden = !recent.length
  const fmt = new Intl.DateTimeFormat(init.locale || 'es-PE', { hour: '2-digit', minute: '2-digit' })
  $('latest').replaceChildren(
    ...recent.map((a) => el('li', {}, el('time', { datetime: a.at, text: fmt.format(new Date(a.at)) }), a.who === 'agent' ? `Tu agente ${a.label}` : a.label.charAt(0).toUpperCase() + a.label.slice(1))),
  )
}

function renderReady() {
  const n = state.products.length
  paintCover($('ready-cover'), state.brand?.slogan)
  $('ready-line').textContent = `${plural(n, 'producto', 'productos')} con tu marca, ${state.perPage} por página.`
}

let openSheet = null
function renderChange() {
  for (const btn of $('change-menu').querySelectorAll('[data-open]')) btn.classList.toggle('on', btn.dataset.open === openSheet)
  $('form-business').hidden = openSheet !== 'business'
  $('sheet-products').hidden = openSheet !== 'products'
  $('form-brand').hidden = openSheet !== 'brand'
  $('form-layout').hidden = openSheet !== 'layout'
  if (openSheet === 'products') renderProducts()
  for (const r of $('form-layout').querySelectorAll('input')) r.checked = Number(r.value) === state.perPage
}

const MISSING = { missing_photo: 'Falta la foto', missing_price: 'Falta el precio', missing_description: 'Falta la descripción' }
function renderProducts() {
  const list = $('product-list')
  list.replaceChildren(
    ...state.products.map((p) => {
      const img = el('img', { class: 'thumb', alt: '' })
      if (p.photo) thumbUrl(p.photo).then((u) => u && (img.src = u))
      const status = productStatus(p)
      const btn = el(
        'button',
        { type: 'button', 'aria-label': `Cambiar ${p.name}` },
        img,
        el('span', { class: 'pname' }, el('b', { text: p.name }), el('span', { text: p.price != null ? formatPrice(p.price, state.business.currency) : 'Sin precio' })),
        status === 'complete' ? null : el('span', { class: 'miss', text: MISSING[status] }),
      )
      btn.addEventListener('click', () => openProduct(p.id))
      return el('li', {}, btn)
    }),
  )
}

function fillBusiness() {
  const f = $('form-business').elements
  const b = state.business
  f.name.value = b.name
  f.category.value = b.category
  f.whatsapp.value = b.whatsapp
  f.currency.value = b.currency || 'PEN'
}

function fillBrand() {
  const f = $('form-brand').elements
  const brand = state.brand
  if (!brand) return
  brand.palette.slice(0, 4).forEach((c, i) => (f[`c${i}`].value = c.toLowerCase()))
  f.slogan.value = brand.slogan || ''
}

function show(sheet) {
  openSheet = openSheet === sheet ? null : sheet
  $('form-product').hidden = true
  if (openSheet === 'business') fillBusiness()
  if (openSheet === 'brand') fillBrand()
  renderChange()
}

// ---------- 1. El pedido ----------

let pending = []

const GENERIC = /^(img|dsc|pxl|photo|foto|image|imagen|whatsapp image|screenshot|captura|\d)/i
function nameFromFile(fileName, n) {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!base || GENERIC.test(base)) return `Producto ${n}`
  return (base.charAt(0).toUpperCase() + base.slice(1)).slice(0, 70)
}

function uniqueName(name) {
  let out = name
  const taken = (x) => state.products.some((p) => p.name.toLowerCase() === x.toLowerCase()) || pending.some((p) => p.name.toLowerCase() === x.toLowerCase())
  for (let i = 2; taken(out); i++) out = `${name} ${i}`
  return out
}

$('start-photos').addEventListener('change', async (e) => {
  const files = [...e.target.files]
  e.target.value = ''
  $('drop-title').textContent = 'Preparando tus fotos…'
  for (const file of files) {
    if (pending.length >= LIMITS.products) break
    try {
      const photo = await keepPhoto(file)
      pending.push({ photo, name: uniqueName(nameFromFile(file.name, state.products.length + pending.length + 1)) })
    } catch (err) {
      toast(friendly(err), true)
    }
  }
  const n = pending.length
  $('drop-title').textContent = n ? `${plural(n, 'foto lista', 'fotos listas')}` : 'Sube las fotos de tus productos'
  $('drop-detail').textContent = n ? 'Toca para sumar más.' : 'Una foto por producto. Toca para elegirlas.'
  $('drop-title').closest('.drop').classList.toggle('has', n > 0)
})

$('start-form').addEventListener('submit', async (e) => {
  e.preventDefault()
  const btn = e.currentTarget.querySelector('button[type=submit]')
  btn.disabled = true
  try {
    const name = e.currentTarget.elements.name.value
    if (!(await personDo('set_business', { name }))) return
    for (const p of pending) await personDo('add_product', p)
    pending = []
    if (state.products.length) await askAgent('catalog')
    else await askAgent('folder')
  } finally {
    btn.disabled = false
  }
})

$('copy-start').addEventListener('click', async () => {
  try {
    await deska.clipboard.write(requestText('folder'))
    toast('Pedido copiado. Pégalo en una tarea de Deska.')
  } catch (err) {
    toast(friendly(err), true)
  }
})

// ---------- 2. El equipo trabaja ----------

$('send-agent').addEventListener('click', () => askAgent('catalog'))
$('auto-brand').addEventListener('click', async () => {
  const btn = $('auto-brand')
  btn.disabled = true
  try {
    await personDo('set_brand', { ...(await brandFromPhotos()), approved: false })
  } finally {
    btn.disabled = false
  }
})
$('approve').addEventListener('click', () => personDo('approve_brand', {}, 'Marca aprobada.'))
$('another').addEventListener('click', () => askAgent('brand'))

// ---------- 3. Listo ----------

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
    await saveFile(new Blob([html], { type: 'text/html' }), `catalogo-${slug(state.business.name)}.html`, 'Catálogo descargado. Ábrelo e imprímelo en PDF.')
  } catch (err) {
    toast(friendly(err), true)
  } finally {
    btn.disabled = false
  }
})

$('save-csv').addEventListener('click', () =>
  saveFile(new Blob([buildCsv(state)], { type: 'text/csv' }), `catalogo-${slug(state.business.name)}.csv`, 'Lista descargada. Ábrela en Excel.'),
)

$('copy-wa').addEventListener('click', async () => {
  try {
    await deska.clipboard.write(buildWhatsApp(state))
    toast('Copiado. Pégalo en WhatsApp.')
  } catch (err) {
    toast(friendly(err), true)
  }
})

// ---------- Cambiar algo ----------

$('change-menu').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-open]')
  if (btn) show(btn.dataset.open)
})
for (const btn of document.querySelectorAll('[data-close]')) btn.addEventListener('click', () => show(null))

$('form-business').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.currentTarget.elements
  const r = await personDo(
    'set_business',
    { name: f.name.value, category: f.category.value, whatsapp: f.whatsapp.value, currency: f.currency.value },
    'Guardé los datos de tu negocio.',
  )
  if (r) show(null)
})

const productForm = $('form-product')
function openProduct(id) {
  const p = state.products.find((x) => x.id === id)
  if (!p) return
  const f = productForm.elements
  f.id.value = p.id
  f.name.value = p.name
  f.price.value = p.price ?? ''
  f.description.value = p.description || ''
  f.photo.value = ''
  productForm.hidden = false
  f.name.focus()
}

for (const btn of document.querySelectorAll('[data-close-product]')) btn.addEventListener('click', () => (productForm.hidden = true))

$('product-remove').addEventListener('click', async () => {
  const r = await personDo('remove_product', { id: productForm.elements.id.value }, 'Quitaste el producto.')
  if (r) productForm.hidden = true
})

productForm.addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = productForm.elements
  const data = {
    id: f.id.value,
    name: f.name.value,
    price: f.price.value === '' ? null : Number(f.price.value),
    description: f.description.value,
  }
  const file = f.photo.files?.[0]
  if (file) data.photo = await keepPhoto(file)
  if (await personDo('update_product', data, 'Guardé el producto.')) productForm.hidden = true
})

$('more-photos').addEventListener('change', async (e) => {
  const files = [...e.target.files]
  e.target.value = ''
  let added = 0
  for (const file of files) {
    const photo = await keepPhoto(file)
    const name = uniqueName(nameFromFile(file.name, state.products.length + 1))
    if (await personDo('add_product', { name, photo })) added++
  }
  if (added) toast(`Sumaste ${plural(added, 'producto', 'productos')}. Pídele a tu agente que escriba sus fichas.`, false, true)
})

$('form-brand').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.currentTarget.elements
  const r = await personDo(
    'set_brand',
    {
      palette: [0, 1, 2, 3].map((i) => f[`c${i}`].value),
      font: state.brand?.font || 'sans',
      tone: state.brand?.tone || '',
      slogan: f.slogan.value,
      approved: true,
    },
    'Usé tus colores.',
  )
  if (r) show(null)
})

$('form-layout').addEventListener('change', (e) => {
  if (e.target.name === 'per_page') personDo('set_layout', { per_page: e.target.value }, `Ahora van ${e.target.value} productos por página.`)
})

async function undoLast() {
  try {
    if (await undo()) toast('Deshice el último cambio.')
  } catch (err) {
    toast(friendly(err), true)
  }
}
$('undo').addEventListener('click', undoLast)
$('toast-undo').addEventListener('click', () => {
  $('toast').hidden = true
  undoLast()
})

// ---------- Cambios desde otra copia del panel ----------

deska.on('storage', ({ key }) => {
  if (key !== 'state' && key !== 'history') return
  serial(async () => {
    await loadState()
    historyCount = ((await deska.storage.get('history')) ?? []).length
    render()
  })
})

// "Trabajando" depende de la hora: se revisa cada medio minuto mientras el panel se ve.
if (deska.place !== 'connector') setInterval(() => document.visibilityState !== 'hidden' && render(), 30000)

render()
