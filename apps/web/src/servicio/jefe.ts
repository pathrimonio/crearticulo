import {
  entenderCambioConReglas,
  entenderEncargoConReglas,
  type CambioEntendido,
  type ContextoDelCambio,
  type EncargoEntendido,
} from '@crearticulo/agents';

/** Lo que devuelve el Jefe y si lo entendió con el modelo o con sus reglas. */
export interface RespuestaDelJefe<T> {
  resultado: T;
  conModelo: boolean;
}

const LADO_DE_MINIATURA = 384;
export const MINIATURAS_MAXIMAS = 8;

/** Las fotos achicadas (JPG de 384 px) para que el Jefe las mire sin subir archivos grandes. Las que no se pueden leer (HEIC) se saltan. */
export async function miniaturas(fotos: File[]): Promise<{ mime: 'image/jpeg'; base64: string }[]> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return [];
  const salida: { mime: 'image/jpeg'; base64: string }[] = [];
  for (const foto of fotos.slice(0, MINIATURAS_MAXIMAS)) {
    try {
      const bitmap = await createImageBitmap(foto);
      const escala = Math.min(1, LADO_DE_MINIATURA / Math.max(bitmap.width, bitmap.height));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.max(1, Math.round(bitmap.width * escala));
      lienzo.height = Math.max(1, Math.round(bitmap.height * escala));
      lienzo.getContext('2d')?.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height);
      bitmap.close?.();
      const base64 = lienzo.toDataURL('image/jpeg', 0.7).split(',')[1] ?? '';
      if (base64) salida.push({ mime: 'image/jpeg', base64 });
    } catch {
      // Sin miniatura, el Jefe usa el nombre del archivo.
    }
  }
  return salida;
}

export function encargoConReglas(texto: string, fotos: File[]): RespuestaDelJefe<EncargoEntendido> {
  return { resultado: entenderEncargoConReglas(texto, fotos.map((f) => f.name)), conModelo: false };
}

export function cambioConReglas(texto: string, contexto: ContextoDelCambio): RespuestaDelJefe<CambioEntendido> {
  return { resultado: entenderCambioConReglas(texto, contexto), conModelo: false };
}
