/**
 * Para cargar muchos productos de una vez, sin llenar uno por uno:
 * - una lista pegada (de WhatsApp, Excel o una nota), un producto por línea;
 * - varias fotos a la vez, una por producto, con el nombre del archivo.
 * Tu equipo después ordena, escribe y estiliza todo el catálogo.
 */

export interface ProductoDeLaLista {
  nombre: string;
  descripcion: string;
  precio: string;
}

const LARGO_DEL_NOMBRE = 80;

/** "S/ 12.50", "12", "$15", "US$ 9,90" al final de la línea. */
const PRECIO_AL_FINAL = /(?:^|[\s,;:|–—-])\s*((?:S\/\.?|US\$|\$|USD|PEN)?\s*\d{1,6}(?:[.,]\d{1,2})?)\s*(?:soles)?\s*$/i;

function limpiar(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/** Lee una línea: nombre, y si los trae, descripción y precio. */
function leerLinea(linea: string): ProductoDeLaLista | null {
  // Sin viñetas ni números de lista al inicio: "1.", "2)", "-", "•", "*".
  let resto = limpiar(linea.replace(/^\s*(?:[-•*·▪●]+|\d{1,3}[.)-])\s*/, ''));
  if (resto === '') return null;
  let precio = '';
  // En Excel las columnas llegan separadas por tabuladores.
  const columnas = linea.includes('\t') ? linea.split('\t').map(limpiar).filter(Boolean) : null;
  if (columnas && columnas.length > 1) {
    const ultima = columnas[columnas.length - 1]!;
    if (/^(?:S\/\.?|US\$|\$)?\s*\d{1,6}(?:[.,]\d{1,2})?$/i.test(ultima)) {
      precio = ultima;
      columnas.pop();
    }
    const [nombre, ...descripcion] = columnas;
    return { nombre: nombre!.slice(0, LARGO_DEL_NOMBRE), descripcion: descripcion.join('. '), precio: soloNumero(precio) };
  }
  const conPrecio = PRECIO_AL_FINAL.exec(resto);
  if (conPrecio && conPrecio.index > 0) {
    precio = conPrecio[1]!;
    resto = limpiar(resto.slice(0, conPrecio.index).replace(/[\s,;:|–—-]+$/, ''));
  }
  // El nombre va antes del primer guion, dos puntos o barra; lo demás es la descripción.
  const partes = resto.split(/\s+[–—-]\s+|\s*:\s+|\s*\|\s*/);
  let nombre = partes[0] ?? '';
  let descripcion = partes.slice(1).join('. ');
  // Sin esos separadores, una coma separa el nombre de la descripción si el nombre queda corto.
  if (partes.length === 1 && resto.includes(',')) {
    const [antes, ...despues] = resto.split(',');
    if (antes!.trim().split(' ').length <= 6) {
      nombre = antes!;
      descripcion = despues.join(',');
    }
  }
  nombre = limpiar(nombre);
  if (nombre === '') return null;
  return { nombre: nombre.slice(0, LARGO_DEL_NOMBRE), descripcion: limpiar(descripcion), precio: soloNumero(precio) };
}

/** El precio como lo espera el formulario: solo el número, con punto decimal. */
function soloNumero(precio: string): string {
  const numero = precio.replace(/[^\d.,]/g, '');
  return numero.includes(',') && !numero.includes('.') ? numero.replace(',', '.') : numero.replace(/,/g, '');
}

/** Un producto por línea. Se saltan las líneas vacías y los títulos sin texto útil. */
export function leerListaDeProductos(texto: string): ProductoDeLaLista[] {
  return texto
    .split(/\r?\n/)
    .map(leerLinea)
    .filter((p): p is ProductoDeLaLista => p !== null);
}

/** Nombres que pone la cámara o el celular: no dicen qué es el producto. */
const NOMBRE_DE_CAMARA = /^(?:img|dsc|dscn|dcim|pxl|mvimg|photo|foto|image|imagen|screenshot|captura|whatsapp|wa|signal|telegram|pic|snapchat|fb|ig)(?:\b|_|\d)/i;

/** El nombre del producto a partir del nombre de su foto, o vacío si el archivo no lo dice. */
export function nombreDesdeArchivo(archivo: string): string {
  const base = archivo.replace(/\.[a-z0-9]{2,5}$/i, '');
  if (NOMBRE_DE_CAMARA.test(base)) return '';
  const texto = limpiar(base.replace(/[_-]+/g, ' ').replace(/\(\d+\)/g, '').replace(/\b\d{6,}\b/g, ''));
  // Si casi todo son números (una fecha o un código), no sirve como nombre.
  const letras = texto.replace(/[^a-záéíóúñü]/gi, '').length;
  if (letras < 3) return '';
  return (texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1)).slice(0, LARGO_DEL_NOMBRE);
}
