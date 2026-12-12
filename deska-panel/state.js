// Estado del panel y reglas puras: sin window.deska ni DOM, para poder probarlo en Node.
// El panel y las acciones de los agentes cambian el estado solo por applyChange().

export const LIMITS = { products: 60, history: 15, activity: 30 }
export const FONTS = ['serif', 'sans', 'rounded', 'slab']
export const PER_PAGE = [2, 3, 4]

export class ChangeError extends Error {
  // code es uno de los que acepta una respuesta de escritura: invalid, conflict, not_found, failed
  constructor(code, message) {
    super(message || code)
    this.code = code
  }
}

export function emptyState() {
  return {
    v: 1,
    rev: 0,
    business: { name: '', category: '', city: '', currency: 'PEN', whatsapp: '' },
    brand: null,
    products: [],
    perPage: 3,
    activity: [],
  }
}

// Repara un estado guardado por una versión anterior o a medias.
export function normalize(saved) {
  const base = emptyState()
  if (!saved || typeof saved !== 'object') return base
  return {
    ...base,
    ...saved,
    business: { ...base.business, ...(saved.business || {}) },
    products: Array.isArray(saved.products) ? saved.products : [],
    activity: Array.isArray(saved.activity) ? saved.activity : [],
    perPage: PER_PAGE.includes(saved.perPage) ? saved.perPage : 3,
  }
}

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const key = (name) =>
  clean(name, 80)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

export function findProduct(state, name) {
  const wanted = key(name)
  return state.products.find((p) => key(p.name) === wanted) || null
}

export function productStatus(p) {
  if (!p.photo) return 'missing_photo'
  if (p.price == null) return 'missing_price'
  if (!p.description) return 'missing_description'
  return 'complete'
}

export const STATUS_LABEL = {
  complete: 'Completo',
  missing_photo: 'Falta foto',
  missing_price: 'Falta precio',
  missing_description: 'Falta descripción',
}

// Etapa del catálogo y una frase con lo que falta, para la persona y para el agente.
export function stageOf(state) {
  const missing = []
  if (!state.business.name) missing.push('el nombre del negocio')
  if (state.products.length === 0) missing.push('al menos un producto')
  const incomplete = state.products.filter((p) => productStatus(p) !== 'complete')
  if (incomplete.length) {
    const names = incomplete.slice(0, 3).map((p) => `${p.name} (${STATUS_LABEL[productStatus(p)].toLowerCase()})`)
    const rest = incomplete.length > 3 ? ` y ${incomplete.length - 3} más` : ''
    missing.push(`completar ${names.join(', ')}${rest}`)
  }
  if (!state.brand) missing.push('proponer la marca')
  else if (!state.brand.approved) missing.push('que la persona apruebe la marca')

  let stage = 'ready'
  if (!state.business.name && state.products.length === 0) stage = 'empty'
  else if (!state.business.name || state.products.length === 0 || incomplete.length) stage = 'products'
  else if (!state.brand || !state.brand.approved) stage = 'brand'

  const text = missing.length ? `Falta ${missing.join('; ')}.` : 'Nada: el catálogo está listo para guardar.'
  return { stage, missing: text.slice(0, 400) }
}

export const STAGE_LABEL = {
  empty: 'Sin empezar',
  products: 'Cargando productos',
  brand: 'Falta aprobar la marca',
  ready: 'Listo para guardar',
}

function hex(value) {
  const v = String(value || '').trim()
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toUpperCase()
  if (/^#[0-9a-fA-F]{3}$/.test(v)) return ('#' + [...v.slice(1)].map((c) => c + c).join('')).toUpperCase()
  return null
}

function price(value) {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) throw new ChangeError('invalid', 'precio')
  return Math.round(n * 100) / 100
}

let idSeed = 0
const newId = () => `p${Date.now().toString(36)}${(idSeed++).toString(36)}`

function setProductFields(p, input) {
  if (input.name !== undefined) {
    const name = clean(input.name, 80)
    if (!name) throw new ChangeError('invalid', 'nombre vacío')
    p.name = name
  }
  const pr = price(input.price)
  if (pr !== undefined) p.price = pr
  if (input.description !== undefined) p.description = clean(input.description, 400)
  if (input.category !== undefined) p.category = clean(input.category, 60)
  if (input.tags !== undefined) p.tags = clean(input.tags, 200)
  if (input.photo !== undefined) p.photo = input.photo || null
}

// Aplica un cambio y devuelve { state, label }. who es 'agent' o 'person'.
// input.photo, si viene, ya es el id de un archivo guardado en deska.files.
export function applyChange(prev, action, input = {}, who = 'person', now = new Date()) {
  const state = structuredClone(prev)
  let label

  switch (action) {
    case 'set_business': {
      const b = state.business
      if (input.name !== undefined) b.name = clean(input.name, 80)
      if (input.category !== undefined) b.category = clean(input.category, 60)
      if (input.city !== undefined) b.city = clean(input.city, 60)
      if (input.currency !== undefined) {
        if (!['PEN', 'USD'].includes(input.currency)) throw new ChangeError('invalid', 'moneda')
        b.currency = input.currency
      }
      if (input.whatsapp !== undefined) b.whatsapp = clean(input.whatsapp, 20).replace(/[^\d+ ]/g, '')
      label = who === 'agent' ? 'guardó los datos del negocio' : 'guardaste los datos del negocio'
      break
    }
    case 'add_product': {
      const name = clean(input.name, 80)
      if (!name) throw new ChangeError('invalid', 'nombre vacío')
      if (findProduct(state, name)) throw new ChangeError('conflict', 'ya existe')
      if (state.products.length >= LIMITS.products) throw new ChangeError('invalid', 'límite de productos')
      const p = { id: newId(), name, price: null, description: '', category: '', tags: '', photo: null }
      setProductFields(p, { ...input, name })
      state.products.push(p)
      label = `${who === 'agent' ? 'agregó' : 'agregaste'} ${name}`
      break
    }
    case 'update_product': {
      const p = input.id ? state.products.find((x) => x.id === input.id) : findProduct(state, input.product)
      if (!p) throw new ChangeError('not_found', 'producto')
      if (input.name !== undefined) {
        const other = findProduct(state, input.name)
        if (other && other.id !== p.id) throw new ChangeError('conflict', 'ya existe')
      }
      setProductFields(p, input)
      label = `${who === 'agent' ? 'cambió' : 'cambiaste'} ${p.name}`
      break
    }
    case 'remove_product': {
      const p = input.id ? state.products.find((x) => x.id === input.id) : findProduct(state, input.product)
      if (!p) throw new ChangeError('not_found', 'producto')
      state.products = state.products.filter((x) => x.id !== p.id)
      label = `${who === 'agent' ? 'quitó' : 'quitaste'} ${p.name}`
      break
    }
    case 'set_brand': {
      const palette = (input.palette || []).map(hex)
      if (palette.length < 2 || palette.length > 6 || palette.some((c) => !c)) throw new ChangeError('invalid', 'colores')
      const font = input.font ?? state.brand?.font ?? 'sans'
      if (!FONTS.includes(font)) throw new ChangeError('invalid', 'letra')
      state.brand = {
        palette,
        font,
        tone: input.tone !== undefined ? clean(input.tone, 120) : state.brand?.tone || '',
        slogan: input.slogan !== undefined ? clean(input.slogan, 80) : state.brand?.slogan || '',
        // Una propuesta del agente siempre vuelve a pedir la aprobación de la persona.
        approved: who === 'person' && Boolean(input.approved),
        by: who,
      }
      label = who === 'agent' ? 'propuso la marca' : 'elegiste la marca'
      break
    }
    case 'approve_brand': {
      // Solo desde el panel: no es una acción de los agentes.
      if (who !== 'person') throw new ChangeError('invalid', 'solo la persona aprueba')
      if (!state.brand) throw new ChangeError('not_found', 'marca')
      state.brand.approved = true
      label = 'aprobaste la marca'
      break
    }
    case 'set_layout': {
      const n = Number(input.per_page)
      if (!PER_PAGE.includes(n)) throw new ChangeError('invalid', 'productos por página')
      state.perPage = n
      label = `${who === 'agent' ? 'puso' : 'pusiste'} ${n} productos por página`
      break
    }
    case 'prepare_catalog': {
      if (stageOf(state).stage !== 'ready') throw new ChangeError('invalid', 'falta algo')
      label = who === 'agent' ? 'dejó el catálogo listo para guardar' : 'dejaste el catálogo listo'
      break
    }
    default:
      throw new ChangeError('invalid', 'acción desconocida')
  }

  state.rev = (prev.rev || 0) + 1
  const entry = { at: now.toISOString(), who, label }
  state.activity = [entry, ...state.activity].slice(0, LIMITS.activity)
  return { state, label, entry }
}

// Lo que responde read_catalog. Debe cumplir el esquema de salida de panel.json.
export function readCatalog(state) {
  const { stage, missing } = stageOf(state)
  const b = state.business
  const brand = state.brand
  return {
    business: { name: b.name, category: b.category, city: b.city, currency: b.currency, whatsapp: b.whatsapp },
    brand: brand
      ? {
          proposed: true,
          approved: Boolean(brand.approved),
          palette: brand.palette.slice(0, 6),
          font: brand.font,
          tone: brand.tone,
          slogan: brand.slogan,
        }
      : { proposed: false, approved: false },
    products: state.products.slice(0, LIMITS.products).map((p) => {
      const out = {
        name: p.name,
        description: p.description,
        category: p.category,
        tags: p.tags,
        has_photo: Boolean(p.photo),
        status: productStatus(p),
      }
      if (p.price != null) out.price = p.price
      return out
    }),
    per_page: String(state.perPage),
    stage,
    missing,
  }
}

// Lo que responde read_photos (sin leer los archivos: Deska los lee por su id).
export function readPhotos(state, input = {}) {
  let list = state.products.filter((p) => p.photo)
  if (input.product) {
    const p = findProduct(state, input.product)
    list = p && p.photo ? [p] : []
  }
  const from = Math.max(0, Math.min(Number(input.from) || 0, LIMITS.products))
  const page = list.slice(from, from + 10)
  return {
    photos: page.map((p) => ({ product: p.name, photo: p.photo })),
    more: from + 10 < list.length,
  }
}

export function formatPrice(value, currency = 'PEN') {
  if (value == null) return ''
  const whole = Number.isInteger(value)
  const n = new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value)
  return `${currency === 'USD' ? 'US$' : 'S/'} ${n}`
}
