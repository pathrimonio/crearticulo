import { useState } from 'react';

/** Separa el texto en partes y marca los hashtags, que en la app se ven en otro color. */
function conHashtags(texto: string) {
  return texto.split(/(#[\p{L}\p{N}_]+)/u).map((parte, i) =>
    parte.startsWith('#') ? <span key={i} className="text-[#00376B]">{parte}</span> : parte,
  );
}

const ICONO = 'h-6 w-6 fill-none stroke-current';
const TRAZO = { strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/**
 * Cómo se vería la publicación en el feed, dentro de un marco de celular:
 * la cabecera con el logo y el usuario, la imagen, los íconos de reacciones y
 * el texto plegado con «más». Los íconos son dibujos genéricos nuestros: no usa
 * logos ni marcas de la app. Es solo una vista; nada se publica desde aquí.
 */
export function SimulacionDeInstagram({ imagen, alt, ancho, alto, usuario, logoUrl, colorDeMarca, texto, lamina }: {
  imagen: string;
  alt: string;
  ancho: number;
  alto: number;
  /** El usuario de Instagram sin @, o el nombre del negocio si no tiene. */
  usuario: string;
  logoUrl: string | null | undefined;
  colorDeMarca: string;
  texto: string | null;
  /** En un carrusel: qué lámina es y cuántas tiene. */
  lamina?: { actual: number; total: number } | null;
}) {
  const [abierto, setAbierto] = useState(false);
  const [meGusta, setMeGusta] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const iniciales = usuario.replace(/^@/, '').split(/[\s._]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '·';
  const puntos = lamina ? Math.min(lamina.total, 10) : 0;

  return (
    <div className="w-full max-w-[22rem] overflow-hidden rounded-[1.75rem] bg-white text-[#0f0f0f] shadow-md ring-1 ring-black/10">
      {/* Barra de estado del celular. */}
      <div aria-hidden="true" className="flex items-center justify-between px-5 pb-1 pt-2.5 text-[0.7rem] font-semibold">
        <span>9:41</span>
        <span className="h-1.5 w-14 rounded-full bg-stone-900/80" />
        <span className="flex items-center gap-1">
          <span className="h-2 w-3 rounded-[2px] bg-stone-900/80" />
          <span className="h-2 w-4 rounded-[2px] ring-1 ring-stone-900/80" />
        </span>
      </div>

      <div className="flex items-center gap-2.5 px-3 py-2">
        <span className="rounded-full p-[2px]" style={{ background: colorDeMarca }}>
          <span className="block rounded-full bg-white p-[2px]">
            {logoUrl ? (
              <img src={logoUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: colorDeMarca }}>{iniciales}</span>
            )}
          </span>
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{usuario}</span>
          <span className="block text-[0.7rem] text-stone-500">Publicación de ejemplo</span>
        </span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-current"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
      </div>

      <div className="relative bg-stone-100" style={{ aspectRatio: `${ancho} / ${alto}` }}>
        <img src={imagen} alt={alt} className="h-full w-full object-cover" />
        {lamina && lamina.total > 1 && (
          <span aria-hidden="true" className="absolute right-2.5 top-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[0.7rem] font-semibold text-white">
            {lamina.actual}/{lamina.total}
          </span>
        )}
      </div>

      <div className="space-y-1.5 px-3 pb-4 pt-2">
        <div className="relative flex items-center gap-3.5">
          <button
            type="button"
            aria-pressed={meGusta}
            aria-label="Me gusta (solo en esta vista)"
            onClick={() => setMeGusta((v) => !v)}
            className="-m-1 rounded-full p-1"
          >
            <svg key={String(meGusta)} viewBox="0 0 24 24" className={`${ICONO} ${meGusta ? 'animate-sello fill-[#ED4956] stroke-[#ED4956]' : ''}`} {...TRAZO}>
              <path d="M12 20.3s-7.6-4.6-7.6-10.1A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.6 2.6c0 5.5-7.6 10.1-7.6 10.1z" />
            </svg>
          </button>
          <svg aria-hidden="true" viewBox="0 0 24 24" className={ICONO} {...TRAZO}>
            <path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.5L3.5 20.5l1.4-4.6a8.4 8.4 0 1 1 15.6-4.3z" />
          </svg>
          <svg aria-hidden="true" viewBox="0 0 24 24" className={ICONO} {...TRAZO}>
            <path d="M21 3.5 10.2 13.3M21 3.5l-6.6 17-4.2-7.2-7.4-3.9z" />
          </svg>
          {puntos > 1 && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 flex justify-center gap-1">
              {Array.from({ length: puntos }, (_, i) => (
                <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === Math.min(lamina!.actual - 1, puntos - 1) ? 'bg-sky-500' : 'bg-stone-300'}`} />
              ))}
            </span>
          )}
          <button
            type="button"
            aria-pressed={guardado}
            aria-label="Guardar (solo en esta vista)"
            onClick={() => setGuardado((v) => !v)}
            className="-m-1 ml-auto rounded-full p-1"
          >
            <svg viewBox="0 0 24 24" className={`${ICONO} ${guardado ? 'fill-current' : ''}`} {...TRAZO}>
              <path d="M18.5 20.5 12 15.2l-6.5 5.3V4.8c0-.7.6-1.3 1.3-1.3h10.4c.7 0 1.3.6 1.3 1.3z" />
            </svg>
          </button>
        </div>

        <p className="text-sm font-semibold">{meGusta ? 'Te gusta esto' : 'Sé el primero en darle me gusta'}</p>

        {texto && (
          <div className="text-sm">
            <p className={`whitespace-pre-line break-words ${abierto ? '' : 'line-clamp-2'}`}>
              <span className="mr-1 font-semibold">{usuario}</span>
              {conHashtags(texto)}
            </p>
            {!abierto && (
              <button type="button" onClick={() => setAbierto(true)} className="text-stone-500">más</button>
            )}
          </div>
        )}
        <p className="text-[0.7rem] uppercase tracking-wide text-stone-400">Ahora</p>
      </div>
    </div>
  );
}
