import { coloresDominantes } from '@crearticulo/agents';

/**
 * Los colores del logo, del más usado al menos usado, leídos en el navegador.
 * Si el logo no se deja leer (otro sitio sin permiso, archivo dañado), no hay
 * colores y la marca se arma como si no hubiera logo.
 */
export async function coloresDelLogo(fuente: File | string | null | undefined, maximo = 5): Promise<string[]> {
  if (!fuente) return [];
  const url = typeof fuente === 'string' ? fuente : URL.createObjectURL(fuente);
  try {
    const imagen = await new Promise<HTMLImageElement>((resolver, rechazar) => {
      const img = new Image();
      if (!url.startsWith('blob:') && !url.startsWith('data:')) img.crossOrigin = 'anonymous';
      img.onload = () => resolver(img);
      img.onerror = () => rechazar(new Error('No se pudo leer el logo'));
      img.src = url;
    });
    const lado = 64;
    const escala = Math.min(1, lado / Math.max(imagen.naturalWidth, imagen.naturalHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
    lienzo.height = Math.max(1, Math.round(imagen.naturalHeight * escala));
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    return coloresDominantes(ctx.getImageData(0, 0, lienzo.width, lienzo.height).data, maximo);
  } catch {
    return [];
  } finally {
    if (typeof fuente !== 'string') URL.revokeObjectURL(url);
  }
}
