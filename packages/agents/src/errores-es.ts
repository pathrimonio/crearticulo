import { z } from 'zod';

/**
 * Mensajes de validación en español, para que el dueño nunca vea los textos
 * de zod en inglés (por ejemplo "Expected number, received nan").
 * Los mensajes propios de cada esquema tienen prioridad sobre estos.
 */
export const mapaDeErroresEs: z.ZodErrorMap = (problema, contexto) => {
  switch (problema.code) {
    case z.ZodIssueCode.invalid_type:
      if (problema.received === 'undefined' || problema.received === 'null') return { message: 'Falta este dato' };
      if (problema.expected === 'number') return { message: 'Escribe un número, por ejemplo 25.50' };
      if (problema.expected === 'string') return { message: 'Escribe un texto' };
      return { message: 'Este dato no tiene el formato esperado' };
    case z.ZodIssueCode.too_small:
      if (problema.type === 'string') {
        return { message: problema.minimum === 1 ? 'Falta este dato' : `Escribe al menos ${problema.minimum} caracteres` };
      }
      if (problema.type === 'array') return { message: `Agrega al menos ${problema.minimum}` };
      return { message: `Debe ser ${problema.inclusive ? 'como mínimo' : 'mayor que'} ${problema.minimum}` };
    case z.ZodIssueCode.too_big:
      if (problema.type === 'string') return { message: `Admite hasta ${problema.maximum} caracteres` };
      if (problema.type === 'array') return { message: `Admite hasta ${problema.maximum}` };
      return { message: `Debe ser ${problema.inclusive ? 'como máximo' : 'menor que'} ${problema.maximum}` };
    case z.ZodIssueCode.invalid_enum_value:
      return { message: `Elige una de estas opciones: ${problema.options.join(', ')}` };
    case z.ZodIssueCode.invalid_string:
      return { message: 'El texto no tiene el formato esperado' };
    case z.ZodIssueCode.not_finite:
      return { message: 'Escribe un número, por ejemplo 25.50' };
    default:
      return { message: contexto.defaultError === 'Required' ? 'Falta este dato' : 'Revisa este dato' };
  }
};

const ETIQUETAS_DEL_ALTA: Record<string, string> = {
  nombre: 'Nombre',
  frase: 'Frase',
  rubro: 'Rubro',
  publico: 'Público',
  moneda: 'Moneda',
  precio: 'Precio',
  tipo: 'Tipo',
  notas_dueno: 'Descripción',
  es_comercial: 'Marca comercial',
  marca_modelo: 'Marca y modelo',
  enlace_oficial: 'Enlace de la marca',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  colores: 'Colores',
  tipografias: 'Tipografías',
  notas: 'Notas de tu marca',
};

/**
 * Convierte los errores del alta en frases para el dueño, diciendo en qué
 * fila y en qué campo está cada uno: "Producto 2 (Pie de manzana), precio: Escribe un número…".
 * Sin la ruta técnica (productos.1.precio) ni textos en inglés.
 */
export function describirErroresDelAlta(
  error: z.ZodError,
  productos: { tipo?: string | null; nombre?: string | null }[] = [],
): string[] {
  const vistos = new Set<string>();
  const mensajes: string[] = [];
  for (const problema of error.issues) {
    const [primero, segundo, tercero] = problema.path;
    let lugar = '';
    if (primero === 'productos' && typeof segundo === 'number') {
      const fila = productos[segundo];
      const clase = fila?.tipo === 'servicio' ? 'Servicio' : 'Producto';
      const nombre = fila?.nombre?.trim();
      lugar = `${clase} ${segundo + 1}${nombre ? ` (${nombre})` : ''}`;
      if (typeof tercero === 'string' && tercero !== 'nombre') lugar += `, ${(ETIQUETAS_DEL_ALTA[tercero] ?? tercero).toLowerCase()}`;
    } else if (primero === 'negocio' && typeof segundo === 'string' && segundo !== 'nombre' && segundo !== 'frase' && segundo !== 'rubro') {
      const campo = typeof tercero === 'string' ? tercero : segundo;
      lugar = ETIQUETAS_DEL_ALTA[campo] ?? '';
    }
    // Los mensajes que ya dicen qué falta ("Falta el nombre del negocio") van solos.
    const mensaje = lugar && !problema.message.startsWith('Falta el') && !problema.message.startsWith('Falta la')
      ? `${lugar}: ${problema.message}`
      : problema.message;
    if (!vistos.has(mensaje)) {
      vistos.add(mensaje);
      mensajes.push(mensaje);
    }
  }
  return mensajes;
}

// Se instala para todo el paquete: los mensajes propios de cada esquema siguen
// teniendo prioridad, y lo que no tiene mensaje propio sale en español.
z.setErrorMap(mapaDeErroresEs);
