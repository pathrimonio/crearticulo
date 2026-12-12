import { ProductoEntrada, problemaDeFotoSubida } from '@crearticulo/agents';
import type { ProductoNuevo } from './tipos.ts';

/**
 * Revisa un producto que el dueño registra desde el catálogo con las mismas
 * reglas del alta, y avisa en palabras del dueño lo primero que falta.
 */
export function leerProductoNuevo(nuevo: ProductoNuevo): ProductoEntrada {
  const lectura = ProductoEntrada.safeParse({
    tipo: nuevo.tipo,
    nombre: nuevo.nombre,
    precio: nuevo.precio,
    notas_dueno: nuevo.notas_dueno?.trim() || undefined,
    ...(nuevo.marca_modelo?.trim() ? { es_comercial: true, marca_modelo: nuevo.marca_modelo.trim() } : {}),
  });
  if (!lectura.success) throw new Error(lectura.error.issues[0]?.message ?? 'Revisa los datos del producto.');
  const problema = nuevo.foto ? problemaDeFotoSubida(nuevo.foto) : null;
  if (problema) throw new Error(problema);
  return lectura.data;
}
