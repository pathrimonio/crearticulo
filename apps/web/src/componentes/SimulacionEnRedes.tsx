import { useState, type ReactNode } from 'react';

/**
 * Vistas de cómo se vería cada pieza ya publicada: el feed, una historia, un
 * post de página, la portada, una ficha de tienda o de catálogo y una
 * novedad del perfil del negocio. Todo está dibujado por nosotros, con los
 * colores de la marca y sin logos ni marcas de las plataformas. Son solo
 * vistas: tocar un ícono no publica nada.
 */

export interface Perfil {
  /** El usuario sin @, o el nombre del negocio si no tiene. */
  usuario: string;
  logoUrl?: string | null;
  /** El color principal de la marca. */
  color: string;
}

const ICONO = 'h-6 w-6 fill-none stroke-current';
const TRAZO = { strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Separa el texto en partes y marca los hashtags, que en las apps se ven en otro color. */
function conHashtags(texto: string) {
  return texto.split(/(#[\p{L}\p{N}_]+)/u).map((parte, i) =>
    parte.startsWith('#') ? <span key={i} className="text-sky-800">{parte}</span> : parte,
  );
}

/** Texto oscuro sobre un color de marca claro y blanco sobre uno oscuro, para que siempre se lea. */
function sobre(hex: string) {
  const n = Number.parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (Number.isNaN(n)) return '#FFFFFF';
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#1C1917' : '#FFFFFF';
}

function iniciales(nombre: string) {
  return nombre.replace(/^@/, '').split(/[\s._]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '·';
}

function Avatar({ perfil, tamano = 'h-8 w-8', anillo = true }: { perfil: Perfil; tamano?: string; anillo?: boolean }) {
  const cara = perfil.logoUrl
    ? <img src={perfil.logoUrl} alt="" className={`${tamano} rounded-full bg-white object-cover`} />
    : <span className={`flex ${tamano} items-center justify-center rounded-full text-xs font-bold`} style={{ background: perfil.color, color: sobre(perfil.color) }}>{iniciales(perfil.usuario)}</span>;
  if (!anillo) return cara;
  return (
    <span className="shrink-0 rounded-full p-[2px]" style={{ background: perfil.color }}>
      <span className="block rounded-full bg-white p-[2px]">{cara}</span>
    </span>
  );
}

function Puntos() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-current"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>;
}

/** El marco del celular con su barra de estado. */
export function MarcoDeCelular({ children, oscuro = false, ancho = 'max-w-[22rem]' }: { children: ReactNode; oscuro?: boolean; ancho?: string }) {
  return (
    <div className={`w-full ${ancho} overflow-hidden rounded-[1.75rem] shadow-md ring-1 ring-black/10 ${oscuro ? 'bg-stone-950 text-white' : 'bg-white text-stone-950'}`}>
      <div aria-hidden="true" className="flex items-center justify-between px-5 pb-1 pt-2.5 text-[0.7rem] font-semibold">
        <span>9:41</span>
        <span className={`h-1.5 w-14 rounded-full ${oscuro ? 'bg-white/80' : 'bg-stone-900/80'}`} />
        <span className="flex items-center gap-1">
          <span className={`h-2 w-3 rounded-[2px] ${oscuro ? 'bg-white/80' : 'bg-stone-900/80'}`} />
          <span className={`h-2 w-4 rounded-[2px] ring-1 ${oscuro ? 'ring-white/80' : 'ring-stone-900/80'}`} />
        </span>
      </div>
      {children}
    </div>
  );
}

/** Un texto largo plegado en pocas líneas, con «más» para abrirlo. */
function TextoPlegado({ texto, usuario, lineas = 2 }: { texto: string; usuario?: string; lineas?: 2 | 3 }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="text-sm">
      <p className={`whitespace-pre-line break-words ${abierto ? '' : lineas === 2 ? 'line-clamp-2' : 'line-clamp-3'}`}>
        {usuario && <span className="mr-1 font-semibold">{usuario}</span>}
        {conHashtags(texto)}
      </p>
      {!abierto && <button type="button" onClick={() => setAbierto(true)} className="text-stone-500">más</button>}
    </div>
  );
}

/** Un post del feed: cabecera, la imagen (o una lámina del carrusel), los íconos y el texto debajo. */
export function PostDeFeed({ perfil, medio, ancho, alto, texto, lamina, alAnterior, alSiguiente }: {
  perfil: Perfil;
  /** La imagen o la lámina que va en el post. */
  medio: ReactNode;
  ancho: number;
  alto: number;
  texto: string | null;
  lamina?: { actual: number; total: number } | null;
  alAnterior?: () => void;
  alSiguiente?: () => void;
}) {
  const [meGusta, setMeGusta] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const puntos = lamina ? Math.min(lamina.total, 10) : 0;
  const flecha = 'absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-lg leading-none text-stone-900 shadow disabled:opacity-0';

  return (
    <MarcoDeCelular>
      <div className="flex items-center gap-2.5 px-3 py-2">
        <Avatar perfil={perfil} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{perfil.usuario}</span>
          <span className="block text-[0.7rem] text-stone-500">Publicación de ejemplo</span>
        </span>
        <Puntos />
      </div>

      <div className="relative overflow-hidden bg-stone-100" style={{ aspectRatio: `${ancho} / ${alto}` }}>
        {medio}
        {lamina && lamina.total > 1 && (
          <span aria-hidden="true" className="absolute right-2.5 top-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[0.7rem] font-semibold text-white">
            {lamina.actual}/{lamina.total}
          </span>
        )}
        {alAnterior && (
          <button type="button" aria-label="Lámina anterior" onClick={alAnterior} disabled={lamina?.actual === 1} className={`${flecha} left-2`}>‹</button>
        )}
        {alSiguiente && (
          <button type="button" aria-label="Lámina siguiente" onClick={alSiguiente} disabled={lamina?.actual === lamina?.total} className={`${flecha} right-2`}>›</button>
        )}
      </div>

      <div className="space-y-1.5 px-3 pb-4 pt-2">
        <div className="relative flex items-center gap-3.5">
          <button type="button" aria-pressed={meGusta} aria-label="Me gusta (solo en esta vista)" onClick={() => setMeGusta((v) => !v)} className="-m-1 rounded-full p-1">
            <svg key={String(meGusta)} viewBox="0 0 24 24" className={`${ICONO} ${meGusta ? 'animate-sello fill-red-500 stroke-red-500' : ''}`} {...TRAZO}>
              <path d="M12 20.3s-7.6-4.6-7.6-10.1A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.6 2.6c0 5.5-7.6 10.1-7.6 10.1z" />
            </svg>
          </button>
          <svg aria-hidden="true" viewBox="0 0 24 24" className={ICONO} {...TRAZO}><path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.5L3.5 20.5l1.4-4.6a8.4 8.4 0 1 1 15.6-4.3z" /></svg>
          <svg aria-hidden="true" viewBox="0 0 24 24" className={ICONO} {...TRAZO}><path d="M21 3.5 10.2 13.3M21 3.5l-6.6 17-4.2-7.2-7.4-3.9z" /></svg>
          {puntos > 1 && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 flex justify-center gap-1">
              {Array.from({ length: puntos }, (_, i) => (
                <span key={i} className={`h-1.5 w-1.5 rounded-full transition-colors ${i === Math.min(lamina!.actual - 1, puntos - 1) ? 'bg-sky-500' : 'bg-stone-300'}`} />
              ))}
            </span>
          )}
          <button type="button" aria-pressed={guardado} aria-label="Guardar (solo en esta vista)" onClick={() => setGuardado((v) => !v)} className="-m-1 ml-auto rounded-full p-1">
            <svg viewBox="0 0 24 24" className={`${ICONO} ${guardado ? 'fill-current' : ''}`} {...TRAZO}><path d="M18.5 20.5 12 15.2l-6.5 5.3V4.8c0-.7.6-1.3 1.3-1.3h10.4c.7 0 1.3.6 1.3 1.3z" /></svg>
          </button>
        </div>
        <p className="text-sm font-semibold">{meGusta ? 'Te gusta esto' : 'Sé el primero en darle me gusta'}</p>
        {texto && <TextoPlegado key={texto} texto={texto} usuario={perfil.usuario} />}
        <p className="text-[0.7rem] uppercase tracking-wide text-stone-400">Ahora</p>
      </div>
    </MarcoDeCelular>
  );
}

/** Una historia a pantalla completa: barras de avance, el perfil arriba y la caja para responder abajo. */
export function Historia({ perfil, imagen, alt }: { perfil: Perfil; imagen: string; alt: string }) {
  return (
    <MarcoDeCelular oscuro ancho="max-w-[18rem]">
      <div className="relative" style={{ aspectRatio: '1080 / 1920' }}>
        <img src={imagen} alt={alt} className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden="true" className="absolute inset-x-0 top-0 space-y-2 bg-gradient-to-b from-black/45 to-transparent p-2.5 pb-6">
          <div className="flex gap-1">
            <span className="h-0.5 flex-1 rounded-full bg-white" />
            <span className="h-0.5 flex-1 rounded-full bg-white/40" />
            <span className="h-0.5 flex-1 rounded-full bg-white/40" />
          </div>
          <div className="flex items-center gap-2 text-white">
            <Avatar perfil={perfil} tamano="h-7 w-7" anillo={false} />
            <span className="truncate text-xs font-semibold">{perfil.usuario}</span>
            <span className="text-xs text-white/70">ahora</span>
            <span className="ml-auto"><Puntos /></span>
          </div>
        </div>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-black/45 to-transparent p-3 pt-8 text-white">
          <span className="flex-1 rounded-full px-3.5 py-2 text-xs text-white/85 ring-1 ring-white/70">Enviar mensaje</span>
          <svg viewBox="0 0 24 24" className={ICONO} {...TRAZO}><path d="M12 20.3s-7.6-4.6-7.6-10.1A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.6 2.6c0 5.5-7.6 10.1-7.6 10.1z" /></svg>
          <svg viewBox="0 0 24 24" className={ICONO} {...TRAZO}><path d="M21 3.5 10.2 13.3M21 3.5l-6.6 17-4.2-7.2-7.4-3.9z" /></svg>
        </div>
      </div>
    </MarcoDeCelular>
  );
}

/** Un post de página: el texto va arriba de la imagen y abajo las acciones con palabras. */
export function PostDePagina({ perfil, imagen, alt, ancho, alto, texto }: { perfil: Perfil; imagen: string; alt: string; ancho: number; alto: number; texto: string | null }) {
  return (
    <MarcoDeCelular>
      <div className="flex items-center gap-2.5 px-3 pb-2 pt-1">
        <Avatar perfil={perfil} tamano="h-9 w-9" anillo={false} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{perfil.usuario}</span>
          <span className="flex items-center gap-1 text-[0.7rem] text-stone-500">
            Ahora ·
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3 fill-none stroke-current" strokeWidth={2}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.6 2.6 15.4 0 18M12 3c-2.6 2.6-2.6 15.4 0 18" /></svg>
          </span>
        </span>
        <Puntos />
      </div>
      {texto && <div className="px-3 pb-2"><TextoPlegado key={texto} texto={texto} lineas={3} /></div>}
      <div className="bg-stone-100" style={{ aspectRatio: `${ancho} / ${alto}` }}>
        <img src={imagen} alt={alt} className="h-full w-full object-cover" />
      </div>
      <div aria-hidden="true" className="mx-3 flex justify-between border-t border-stone-200 py-2.5 text-xs font-semibold text-stone-600">
        <span className="flex items-center gap-1.5"><svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" {...TRAZO}><path d="M7 10v10H4V10zM7 10l4-7c1.7 0 2.6 1.2 2.2 2.8L12.6 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7" /></svg>Me gusta</span>
        <span className="flex items-center gap-1.5"><svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" {...TRAZO}><path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.5L3.5 20.5l1.4-4.6a8.4 8.4 0 1 1 15.6-4.3z" /></svg>Comentar</span>
        <span className="flex items-center gap-1.5"><svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" {...TRAZO}><path d="M14 5l7 7-7 7M21 12H9a6 6 0 0 0-6 6" /></svg>Compartir</span>
      </div>
    </MarcoDeCelular>
  );
}

/** La cabecera de una página de negocio: la portada, el logo encima y los botones. */
export function PortadaDePagina({ perfil, imagen, alt, frase }: { perfil: Perfil; imagen: string; alt: string; frase: string }) {
  return (
    <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white text-stone-950 shadow-md ring-1 ring-black/10">
      <div className="bg-stone-100" style={{ aspectRatio: '1702 / 630' }}>
        <img src={imagen} alt={alt} className="h-full w-full object-cover" />
      </div>
      <div className="relative px-4 pb-4">
        <span className="absolute -top-9 left-4 rounded-full bg-white p-1 shadow-sm"><Avatar perfil={perfil} tamano="h-16 w-16" anillo={false} /></span>
        <div className="pl-[5.5rem] pt-2">
          <p className="truncate text-base font-bold">{perfil.usuario}</p>
          <p className="truncate text-xs text-stone-500">{frase}</p>
        </div>
        <div aria-hidden="true" className="mt-3 flex gap-2 text-xs font-semibold">
          <span className="flex-1 rounded-lg py-2 text-center" style={{ background: perfil.color, color: sobre(perfil.color) }}>Seguir</span>
          <span className="flex-1 rounded-lg bg-stone-100 py-2 text-center">Enviar mensaje</span>
        </div>
      </div>
    </div>
  );
}

/** Un producto como se ve en la tienda o el catálogo de un negocio: foto, nombre, precio, descripción y botón. */
export function FichaDeTienda({ perfil, imagen, alt, nombre, precio, descripcion, detalle, boton }: {
  perfil: Perfil;
  imagen: string;
  alt: string;
  nombre: string;
  precio: string | null;
  descripcion: string | null;
  /** Una línea más: el código del artículo o la categoría. */
  detalle?: string | null;
  boton: string;
}) {
  return (
    <MarcoDeCelular>
      <div className="flex items-center gap-2 px-3 py-2 text-sm">
        <span aria-hidden="true" className="text-lg leading-none">‹</span>
        <Avatar perfil={perfil} tamano="h-6 w-6" anillo={false} />
        <span className="min-w-0 flex-1 truncate font-semibold">{perfil.usuario}</span>
        <Puntos />
      </div>
      <div className="aspect-square bg-stone-100">
        <img src={imagen} alt={alt} className="h-full w-full object-cover" />
      </div>
      <div className="space-y-2 px-4 pb-4 pt-3">
        <div>
          <p className="text-base font-semibold leading-snug">{nombre}</p>
          {precio && <p className="text-base">{precio}</p>}
        </div>
        {descripcion && <TextoPlegado key={descripcion} texto={descripcion} lineas={3} />}
        {detalle && <p className="text-xs text-stone-500">{detalle}</p>}
        <p aria-hidden="true" className="rounded-lg py-2.5 text-center text-sm font-semibold" style={{ background: perfil.color, color: sobre(perfil.color) }}>{boton}</p>
      </div>
    </MarcoDeCelular>
  );
}

/** Una novedad en el perfil del negocio en el mapa: nombre, estrellas, la imagen, el texto y el botón. */
export function NovedadDePerfil({ perfil, imagen, alt, ancho, alto, texto, boton }: { perfil: Perfil; imagen: string; alt: string; ancho: number; alto: number; texto: string | null; boton: string | null }) {
  return (
    <MarcoDeCelular>
      <div className="space-y-0.5 px-4 pb-2 pt-1">
        <p className="truncate text-base font-semibold">{perfil.usuario}</p>
        <p aria-hidden="true" className="flex items-center gap-1 text-xs text-stone-500">
          <span className="text-amber-500">★★★★★</span> · Abierto
        </p>
      </div>
      <div aria-hidden="true" className="flex gap-4 border-b border-stone-200 px-4 text-xs font-semibold text-stone-500">
        <span className="pb-2">Resumen</span>
        <span className="border-b-2 pb-2 text-stone-900" style={{ borderColor: perfil.color }}>Novedades</span>
        <span className="pb-2">Opiniones</span>
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-center gap-2">
          <Avatar perfil={perfil} tamano="h-7 w-7" anillo={false} />
          <span className="text-xs"><span className="block font-semibold">{perfil.usuario}</span><span className="text-stone-500">Hoy</span></span>
        </div>
        <div className="overflow-hidden rounded-lg bg-stone-100" style={{ aspectRatio: `${ancho} / ${alto}` }}>
          <img src={imagen} alt={alt} className="h-full w-full object-cover" />
        </div>
        {texto && <TextoPlegado key={texto} texto={texto} lineas={3} />}
        {boton && <p aria-hidden="true" className="inline-block rounded-full px-4 py-1.5 text-xs font-semibold ring-1" style={{ color: perfil.color, borderColor: perfil.color }}>{boton}</p>}
      </div>
    </MarcoDeCelular>
  );
}
