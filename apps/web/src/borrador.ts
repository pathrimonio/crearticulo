/**
 * HU01: el borrador del formulario sobrevive a recargar la página o a un corte
 * de conexión. Se guarda el texto, no las fotos (el navegador no deja guardar
 * archivos así).
 */

export const CLAVE_BORRADOR = 'crearticulo:borrador-alta';

export type TipoDeFila = 'producto' | 'servicio';

export interface ProductoDelFormulario {
  tipo: TipoDeFila;
  nombre: string;
  precio: string;
}

export interface BorradorAlta {
  nombre: string;
  frase: string;
  rubro: string;
  publico: string;
  moneda: string;
  instagram: string;
  whatsapp: string;
  colores: string[];
  tipografias: string;
  notas_branding: string;
  productos: ProductoDelFormulario[];
}

export const borradorVacio = (): BorradorAlta => ({
  nombre: '',
  frase: '',
  rubro: '',
  publico: '',
  moneda: 'PEN',
  instagram: '',
  whatsapp: '',
  colores: [],
  tipografias: '',
  notas_branding: '',
  productos: [filaVacia()],
});

export const filaVacia = (tipo: TipoDeFila = 'producto'): ProductoDelFormulario => ({ tipo, nombre: '', precio: '' });

type Almacen = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function leerBorrador(almacen: Almacen): BorradorAlta {
  try {
    const guardado = JSON.parse(almacen.getItem(CLAVE_BORRADOR) ?? 'null') as Partial<BorradorAlta> | null;
    if (!guardado || typeof guardado !== 'object') return borradorVacio();
    const productos = Array.isArray(guardado.productos) && guardado.productos.length > 0
      ? guardado.productos.map((p) => ({
        tipo: (p?.tipo === 'servicio' ? 'servicio' : 'producto') as TipoDeFila,
        nombre: String(p?.nombre ?? ''),
        precio: String(p?.precio ?? ''),
      }))
      : borradorVacio().productos;
    return { ...borradorVacio(), ...guardado, productos };
  } catch {
    return borradorVacio();
  }
}

export function guardarBorrador(almacen: Almacen, borrador: BorradorAlta): void {
  almacen.setItem(CLAVE_BORRADOR, JSON.stringify(borrador));
}

export function borrarBorrador(almacen: Almacen): void {
  almacen.removeItem(CLAVE_BORRADOR);
}

/** Convierte el texto del formulario en la entrada que valida AltaNegocio. */
export function borradorAAlta(b: BorradorAlta) {
  const tipografias = b.tipografias.split(',').map((t) => t.trim()).filter(Boolean);
  const hayBranding = b.colores.length > 0 || tipografias.length > 0 || b.notas_branding.trim() !== '';
  return {
    negocio: {
      nombre: b.nombre,
      frase: b.frase,
      rubro: b.rubro,
      publico: b.publico.trim() || undefined,
      moneda: b.moneda,
      redes_sociales: {
        instagram: b.instagram.trim() || undefined,
        whatsapp: b.whatsapp.trim() || undefined,
      },
      branding_previo: hayBranding
        ? { colores: b.colores, tipografias, notas: b.notas_branding.trim() || undefined }
        : undefined,
    },
    productos: b.productos
      .filter((p) => p.nombre.trim() !== '' || p.precio.trim() !== '')
      .map((p) => ({ tipo: p.tipo, nombre: p.nombre, precio: leerPrecio(p.precio) })),
  };
}

/**
 * Lee el precio que escribió el dueño. Acepta "75", "75.50", "75,50",
 * "S/ 75", "S/. 1,250.00" o "1.250,00". Vacío es null (sin precio).
 * Si no es un número devuelve NaN, y la validación pide corregirlo en español.
 */
export function leerPrecio(texto: string): number | null {
  let limpio = texto.replace(/s\/\.?|\$|pen|soles?/gi, '').replace(/\s+/g, '');
  if (limpio === '') return null;
  const coma = limpio.lastIndexOf(',');
  const punto = limpio.lastIndexOf('.');
  if (coma !== -1 && punto !== -1) {
    // El separador que va al final es el de los decimales.
    limpio = coma > punto ? limpio.replace(/\./g, '').replace(',', '.') : limpio.replace(/,/g, '');
  } else if (coma !== -1) {
    // "1,250" con 3 cifras al final son miles; "75,50" son decimales.
    limpio = /,\d{3}$/.test(limpio) && limpio.indexOf(',') === coma ? limpio.replace(',', '') : limpio.replace(',', '.');
  }
  if (!/^\d+(\.\d+)?$/.test(limpio)) return Number.NaN;
  return Number(limpio);
}
