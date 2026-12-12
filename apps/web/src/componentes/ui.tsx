import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

/**
 * Piezas de interfaz de Crearticulo: botones, avisos, tarjetas y estados de
 * carga, para que todas las pantallas se vean y se comporten igual. El panel
 * del negocio las viste con los colores de su marca; el resto usa tonos
 * neutros para que la marca del negocio sea la protagonista.
 */

const VARIANTES = {
  principal: 'bg-stone-900 text-white shadow-sm hover:bg-stone-800 active:bg-stone-950',
  secundario: 'bg-white text-stone-900 shadow-sm ring-1 ring-inset ring-stone-300 hover:bg-stone-50 active:bg-stone-100',
  fantasma: 'text-stone-700 hover:bg-stone-900/5 active:bg-stone-900/10',
  claro: 'bg-white text-stone-900 shadow-sm hover:bg-stone-100',
  contorno: 'text-white ring-1 ring-inset ring-white/60 hover:bg-white/10',
  peligro: 'bg-white text-red-700 ring-1 ring-inset ring-red-300 hover:bg-red-50',
} as const;

const TAMANOS = {
  // En el celular, todo botón mide al menos 44 px de alto para tocarlo sin errar.
  sm: 'min-h-11 gap-1.5 rounded-lg px-3 py-1.5 text-sm sm:min-h-9',
  md: 'min-h-11 gap-2 rounded-xl px-4 py-2 text-sm sm:text-base',
  lg: 'min-h-12 gap-2 rounded-xl px-5 py-3 text-base',
} as const;

export type VarianteDeBoton = keyof typeof VARIANTES;

export function clasesDeBoton(variante: VarianteDeBoton = 'principal', tamano: keyof typeof TAMANOS = 'md', extra = '') {
  return `inline-flex items-center justify-center font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${VARIANTES[variante]} ${TAMANOS[tamano]} ${extra}`;
}

export function Boton({ variante = 'principal', tamano = 'md', cargando = false, icono, className = '', children, disabled, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: VarianteDeBoton;
  tamano?: keyof typeof TAMANOS;
  /** Muestra un indicador de carga y deshabilita el botón. */
  cargando?: boolean;
  icono?: ReactNode;
}) {
  return (
    <button type={type} disabled={disabled || cargando} aria-busy={cargando || undefined} className={clasesDeBoton(variante, tamano, className)} {...props}>
      {cargando ? <Girando /> : icono}
      {children}
    </button>
  );
}

/** Indicador de que algo está en curso. Es decorativo: el texto del botón o del aviso dice qué pasa. */
export function Girando({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`shrink-0 animate-spin ${className}`} fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const TONOS = {
  info: { caja: 'bg-sky-50 text-sky-950 ring-sky-200', icono: 'i' },
  exito: { caja: 'bg-emerald-50 text-emerald-950 ring-emerald-200', icono: '✓' },
  atencion: { caja: 'bg-amber-50 text-amber-950 ring-amber-300', icono: '!' },
  error: { caja: 'bg-red-50 text-red-900 ring-red-200', icono: '!' },
} as const;

const FONDO_DEL_ICONO = { info: 'bg-sky-600', exito: 'bg-emerald-600', atencion: 'bg-amber-500', error: 'bg-red-600' } as const;

/** Un mensaje para el dueño. Pasa role="alert" o role="status" cuando deba anunciarse. */
export function Aviso({ tono = 'info', titulo, children, className = '', ...props }: HTMLAttributes<HTMLDivElement> & {
  tono?: keyof typeof TONOS;
  titulo?: ReactNode;
}) {
  return (
    <div className={`flex gap-3 rounded-xl p-3 text-sm ring-1 sm:p-4 ${TONOS[tono].caja} ${className}`} {...props}>
      {/* El símbolo va como contenido de CSS para que no forme parte del texto del aviso. */}
      <span
        aria-hidden="true"
        data-icono={TONOS[tono].icono}
        className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white before:content-[attr(data-icono)] ${FONDO_DEL_ICONO[tono]}`}
      />
      <div className="min-w-0 flex-1 space-y-1">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children && <div className="leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}

/** Una tarjeta blanca con borde suave: la base de cada bloque del panel. */
export function Tarjeta({ className = '', children, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-900/10 sm:p-6 ${className}`} {...props}>
      {children}
    </section>
  );
}

/** El título de un bloque, con una línea de apoyo. */
export function Encabezado({ titulo, detalle, antetitulo, accion, nivel = 2 }: {
  titulo: ReactNode;
  detalle?: ReactNode;
  antetitulo?: ReactNode;
  accion?: ReactNode;
  nivel?: 2 | 3;
}) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 space-y-1">
        {antetitulo && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-500">{antetitulo}</p>}
        <Titulo className={nivel === 2 ? 'text-2xl font-bold tracking-tight sm:text-3xl' : 'text-lg font-semibold'}>{titulo}</Titulo>
        {detalle && <p className="text-stone-600">{detalle}</p>}
      </div>
      {accion}
    </header>
  );
}

/** Una etiqueta pequeña de estado. */
export function Insignia({ tono = 'neutro', children }: { tono?: 'neutro' | 'exito' | 'atencion' | 'info'; children: ReactNode }) {
  const clase = {
    neutro: 'bg-stone-100 text-stone-700',
    exito: 'bg-emerald-100 text-emerald-800',
    atencion: 'bg-amber-100 text-amber-900',
    info: 'bg-sky-100 text-sky-900',
  }[tono];
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${clase}`}>{children}</span>;
}

/** Barra de avance de 0 a 1. Sin valor, se mueve sin indicar cuánto falta. */
export function BarraDeAvance({ valor, etiqueta, className = '' }: { valor: number | null; etiqueta: string; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={valor === null ? undefined : Math.round(valor * 100)}
      className={`h-2 w-full overflow-hidden rounded-full bg-black/10 ${className}`}
    >
      {/* Crece con transform (no con el ancho) para que no trabe a los celulares sencillos. */}
      <div
        className={`h-full rounded-full bg-current ${valor === null ? 'barra-indeterminada w-1/3 animate-[deslizar_1.2s_ease-in-out_infinite]' : 'w-full origin-left transition-transform duration-500 ease-salida'}`}
        style={valor === null ? undefined : { transform: `scaleX(${Math.max(0.04, valor)})` }}
      />
    </div>
  );
}

/** El sello de Crearticulo: un catálogo abierto con una chispa. */
export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#1C1917" />
      <path d="M8 10.5c2.6-1.2 5.3-1.2 8 0v12c-2.7-1.2-5.4-1.2-8 0z" fill="#F5F5F4" />
      <path d="M16 10.5c2.6-1.2 5.3-1.2 8 0v12c-2.7-1.2-5.4-1.2-8 0z" fill="#E7E5E4" />
      <path d="M23.5 4.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="#F97316" />
    </svg>
  );
}

/** La marca de la aplicación, con su nombre. */
export function MarcaCrearticulo({ claro = false }: { claro?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 text-lg font-bold tracking-tight ${claro ? 'text-white' : 'text-stone-900'}`}>
      <Logo className="h-8 w-8" />
      Crearticulo
    </span>
  );
}

/** Lo que se ve mientras algo carga. */
export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-stone-600" aria-live="polite">
      <Logo className="h-12 w-12 animate-pulse" />
      <p className="flex items-center gap-2"><Girando /> {texto}</p>
    </div>
  );
}
