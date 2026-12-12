import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Boton } from './ui.tsx';

export interface ImagenDelVisor {
  id: string;
  url: string;
  alt: string;
  /** Nombre del archivo al descargar, sin extensión. */
  nombre: string;
}

/** El nombre de archivo de una descarga: sin tildes ni signos. */
export function nombreDeArchivo(texto: string, extension: string): string {
  const base = texto.toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'imagen';
  return `${base}.${extension}`;
}

/**
 * Descarga la imagen sin salir de la página. Primero la baja y la guarda; si
 * el navegador no deja leerla, le pide a Supabase que la mande como descarga.
 */
export async function descargarImagen(url: string, nombre: string): Promise<void> {
  const guardar = (href: string, archivo: string) => {
    const enlace = document.createElement('a');
    enlace.href = href;
    enlace.download = archivo;
    enlace.rel = 'noopener';
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
  };
  try {
    const respuesta = await fetch(url);
    if (!respuesta.ok) throw new Error(String(respuesta.status));
    const blob = await respuesta.blob();
    const extension = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const local = URL.createObjectURL(blob);
    guardar(local, nombreDeArchivo(nombre, extension));
    setTimeout(() => URL.revokeObjectURL(local), 10_000);
  } catch {
    const archivo = nombreDeArchivo(nombre, 'jpg');
    const conDescarga = url.startsWith('data:') ? url : `${url}${url.includes('?') ? '&' : '?'}download=${encodeURIComponent(archivo)}`;
    guardar(conDescarga, archivo);
  }
}

/**
 * Una imagen en pantalla completa, dentro de la app. Se cierra con la X, con
 * Escape o tocando fuera de la imagen. Con varias imágenes se pasa con las
 * flechas, el teclado o deslizando el dedo. Las acciones de la imagen (usar,
 * descargar) van abajo, al alcance del pulgar.
 */
export function VisorDeImagen({ imagenes, inicial, titulo, alCerrar, acciones }: {
  imagenes: ImagenDelVisor[];
  inicial: number;
  titulo: string;
  alCerrar: () => void;
  /** Botones propios de la imagen que se está viendo. */
  acciones?: (imagen: ImagenDelVisor, indice: number) => ReactNode;
}) {
  const [indice, setIndice] = useState(() => Math.min(Math.max(inicial, 0), imagenes.length - 1));
  const [descargando, setDescargando] = useState(false);
  const cerrar = useRef<HTMLButtonElement>(null);
  const toque = useRef<number | null>(null);
  const imagen = imagenes[indice];
  const varias = imagenes.length > 1;

  const mover = (paso: number) => setIndice((i) => (i + paso + imagenes.length) % imagenes.length);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    const desborde = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cerrar.current?.focus();
    return () => {
      document.body.style.overflow = desborde;
      anterior?.focus?.();
    };
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') alCerrar();
      else if (varias && e.key === 'ArrowRight') mover(1);
      else if (varias && e.key === 'ArrowLeft') mover(-1);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  useEffect(() => {
    if (indice >= imagenes.length) setIndice(Math.max(0, imagenes.length - 1));
  }, [imagenes.length, indice]);

  if (!imagen) return null;

  async function descargar() {
    setDescargando(true);
    try {
      await descargarImagen(imagen!.url, imagen!.nombre);
    } finally {
      setDescargando(false);
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-50 flex flex-col animate-desvanecer bg-stone-950/95 text-white"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="min-w-0 truncate text-sm font-medium">
          {titulo}
          {varias && <span className="ml-2 text-white/60">{indice + 1} de {imagenes.length}</span>}
        </p>
        <button
          ref={cerrar}
          type="button"
          onClick={alCerrar}
          aria-label="Cerrar la imagen"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-2xl leading-none hover:bg-white/20"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2"
        onClick={(e) => { if (e.target === e.currentTarget) alCerrar(); }}
        onTouchStart={(e) => { toque.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => {
          const inicio = toque.current;
          const fin = e.changedTouches[0]?.clientX;
          toque.current = null;
          if (!varias || inicio == null || fin == null || Math.abs(fin - inicio) < 50) return;
          mover(fin < inicio ? 1 : -1);
        }}
      >
        {/* Al pasar a la siguiente, la imagen nueva funde en vez de cambiar de golpe. */}
        <img key={imagen.url} src={imagen.url} alt={imagen.alt} className="max-h-full max-w-full animate-aparecer select-none rounded-lg object-contain" draggable={false} />
        {varias && (
          <>
            <button type="button" onClick={() => mover(-1)} aria-label="Imagen anterior" className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-2xl hover:bg-black/70">
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" onClick={() => mover(1)} aria-label="Imagen siguiente" className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-2xl hover:bg-black/70">
              <span aria-hidden="true">›</span>
            </button>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-4">
        {acciones?.(imagen, indice)}
        <Boton variante="contorno" cargando={descargando} onClick={() => void descargar()}>Descargar</Boton>
      </div>
    </div>,
    document.body,
  );
}
