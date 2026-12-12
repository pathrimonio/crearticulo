import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Composicion, EstiloDePresentacion, Presentacion, PropuestaMarca } from '@crearticulo/agents';
import { estiloDeFoto, monograma, numeroDeRevista } from '@crearticulo/templates';
import { Girando } from '../componentes/ui.tsx';
import { ProductoRecortado } from './Recortado.tsx';

/**
 * La identidad de marca en la página y las fichas de productos y servicios.
 * El aspecto de la ficha lo decide el Estratega según el rubro (presentación
 * editorial, vitrina, técnica o cercana); los colores y tipografías son los de
 * la marca. Todo lee las variables CSS de la marca (--color-*, --fuente-*), así
 * que va dentro de un contenedor que las define.
 */

const v = (nombre: string) => `var(--${nombre})`;

/**
 * El sello del negocio: su logo, el que subió al iniciar, recortado en círculo
 * (la imagen llena el círculo, sobre blanco por si tiene partes transparentes). Sin logo (o si no se puede cargar),
 * sus iniciales en la tipografía de títulos, sobre el color de acento; y si
 * se le pasa alElegirLogo, encima un botón para subir el logo ahí mismo.
 */
export function Monograma({ nombre, logoUrl, tamano = 'h-14 w-14 text-xl', alElegirLogo, subiendo = false }: {
  nombre: string;
  logoUrl?: string | null;
  tamano?: string;
  alElegirLogo?: (logo: File) => void;
  subiendo?: boolean;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [logoRoto, setLogoRoto] = useState<string | null>(null);
  const conLogo = Boolean(logoUrl) && logoRoto !== logoUrl;
  const anillo = {
    ['--tw-ring-color' as string]: v('color-sobre-primario'),
    ['--tw-ring-offset-color' as string]: v('color-primario'),
  };
  if (conLogo) {
    return (
      <span
        className={`inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-white ring-2 ring-offset-2 ${tamano}`}
        style={anillo}
      >
        {/* El logo llena el sello y el círculo lo recorta, como una máscara. */}
        <img src={logoUrl!} alt={`Logo de ${nombre}`} className="h-full w-full object-cover" onError={() => setLogoRoto(logoUrl!)} />
      </span>
    );
  }
  const siglas = (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold tracking-tight ring-2 ring-offset-2 ${tamano}`}
      style={{ background: v('color-acento'), color: v('color-sobre-acento'), fontFamily: v('fuente-titulos'), ...anillo }}
    >
      {monograma(nombre)}
    </span>
  );
  if (!alElegirLogo) return siglas;
  return (
    <span className="relative inline-flex shrink-0">
      {siglas}
      <button
        type="button"
        aria-label="Subir el logo de tu marca"
        title="Subir el logo de tu marca"
        disabled={subiendo}
        onClick={() => entrada.current?.click()}
        className="absolute -bottom-1.5 -right-1.5 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-stone-900 shadow-md ring-2 ring-black/10 transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait sm:h-10 sm:w-10"
      >
        {subiendo ? (
          <Girando className="h-4 w-4" />
        ) : (
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="9" cy="9" r="1.6" />
            <path d="M21 15.5 16 11l-7 7" />
            <path d="M17.5 3v5M15 5.5h5" />
          </svg>
        )}
      </button>
      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png"
        aria-hidden="true"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          e.target.value = '';
          if (archivo) alElegirLogo(archivo);
        }}
      />
    </span>
  );
}

/** El logo que se puede subir desde la cabecera: JPG o PNG de hasta 5 MB. */
export function problemaDelLogo(logo: Pick<File, 'type' | 'size'>): string | null {
  if (!['image/jpeg', 'image/png'].includes(logo.type)) return 'El logo tiene que ser una imagen JPG o PNG.';
  if (logo.size > 5 * 1024 * 1024) return 'El logo pesa más de 5 MB. Prueba con uno más liviano.';
  return null;
}

/** Las franjas de la paleta, de borde a borde: la firma de color de la marca. */
export function FranjaDePaleta({ marca, alto = 'h-2' }: { marca: Pick<PropuestaMarca, 'paleta'>; alto?: string }) {
  return (
    <div className={`flex w-full ${alto}`} aria-hidden="true">
      {marca.paleta.map((color) => (
        <span key={`${color.rol}-${color.hex}`} className="flex-1" style={{ background: color.hex }} />
      ))}
    </div>
  );
}

/**
 * La cabecera del panel, como la portada de una revista: el logo del negocio
 * (o sus iniciales si no subió uno), el rubro, el nombre en grande con la
 * tipografía de la marca y su frase. Sin marca todavía, sale en tonos neutros
 * con el mismo diseño.
 */
export function CabeceraDeMarca({ nombre, logoUrl, alSubirLogo, rubro, frase, marca, estilo = 'editorial' }: {
  nombre: string;
  /** El logo que el dueño subió al iniciar. Sin él, la cabecera usa sus iniciales. */
  logoUrl?: string | null;
  /** Sin logo, un botón sobre las iniciales deja subirlo desde aquí. */
  alSubirLogo?: (logo: File) => Promise<void>;
  rubro: string;
  frase: string;
  marca: Pick<PropuestaMarca, 'paleta'> | null;
  /** El estilo de presentación cambia el tono de la cabecera: más sobria en la técnica, más amable en la cercana. */
  estilo?: EstiloDePresentacion;
}) {
  const [subiendo, setSubiendo] = useState(false);
  const [errorDelLogo, setErrorDelLogo] = useState<string | null>(null);
  async function elegirLogo(logo: File) {
    if (!alSubirLogo) return;
    const problema = problemaDelLogo(logo);
    setErrorDelLogo(problema);
    if (problema) return;
    setSubiendo(true);
    try {
      await alSubirLogo(logo);
    } catch (e) {
      setErrorDelLogo(`No se pudo subir el logo: ${(e as Error).message}`);
    } finally {
      setSubiendo(false);
    }
  }
  return (
    <header
      aria-label="Cabecera de tu marca"
      className="relative overflow-hidden"
      style={{ background: v('color-primario'), color: v('color-sobre-primario') }}
    >
      {/* Sin logo, la inicial gigante de fondo, como el sello de agua de una portada. Con logo, el logo manda. */}
      {!logoUrl && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 -top-16 select-none text-[16rem] font-bold leading-none opacity-[0.08] sm:-top-24 sm:text-[22rem]"
          style={{ fontFamily: v('fuente-titulos') }}
        >
          {monograma(nombre).charAt(0)}
        </span>
      )}
      <div className="relative flex w-full flex-row items-center gap-4 pb-7 pt-7 sm:items-end sm:gap-8 sm:pb-10 sm:pt-12 px-4 sm:px-6 lg:px-10 2xl:px-14">
        {/* El rubro va debajo del logo, centrado; el nombre y la frase, a su derecha. */}
        <div className="flex shrink-0 flex-col items-center gap-2">
          <Monograma
            nombre={nombre}
            logoUrl={logoUrl}
            alElegirLogo={alSubirLogo ? (logo) => void elegirLogo(logo) : undefined}
            subiendo={subiendo}
            tamano={`h-16 w-16 text-2xl sm:h-24 sm:w-24 sm:text-4xl ${estilo === 'tecnico' ? '!rounded-none' : estilo === 'cercano' ? '!rounded-3xl' : ''}`}
          />
          <p className="max-w-[7rem] break-words pl-[0.3em] text-center text-xs font-semibold uppercase tracking-[0.3em] opacity-80 sm:max-w-[9rem]">{rubro}</p>
        </div>
        <div className="min-w-0 space-y-1 sm:space-y-2">
          <h1
            className={`break-words font-bold leading-[1.02] ${estilo === 'tecnico' ? 'text-2xl uppercase tracking-wide sm:text-5xl' : 'text-3xl sm:text-6xl'}`}
            style={{ fontFamily: v('fuente-titulos') }}
          >
            {nombre}
          </h1>
          {frase && <p className="max-w-2xl text-base italic opacity-90 sm:text-xl">{frase}</p>}
          {errorDelLogo && (
            <p role="alert" className="inline-block rounded-md bg-white px-2.5 py-1 text-sm font-medium text-red-800">{errorDelLogo}</p>
          )}
        </div>
      </div>
      <div className="relative h-1.5 w-full" style={{ background: v('color-acento') }} aria-hidden="true" />
      {marca && <FranjaDePaleta marca={marca} alto="h-1.5" />}
    </header>
  );
}

/**
 * La imagen de la ficha: la foto original (con el encuadre, la luz y el color
 * del Diseñador si ya los hay) o, sin foto, la inicial del producto en grande
 * sobre el color secundario de la marca.
 */
export function FotoDeFicha({ nombre, fotoUrl, composicion, recorteUrl, escenaUrl, marca, tamanoDeInicial = 'text-[9rem] sm:text-[12rem]', alMoverRecorte }: {
  nombre: string;
  /** En el editor, mientras el dueño acomoda el recorte, lo arrastra sobre el fondo. */
  alMoverRecorte?: (dx: number, dy: number) => void;
  /** El tamaño de la inicial cuando no hay foto (en el mosaico, las tarjetas son más chicas). */
  tamanoDeInicial?: string;
  fotoUrl: string | null;
  composicion?: Composicion | null;
  /** El producto recortado por el dueño, que se muestra sobre el fondo de marca que eligió. */
  recorteUrl?: string | null;
  /** La escena con IA que el dueño eligió como imagen. Gana al recorte. */
  escenaUrl?: string | null;
  marca?: Pick<PropuestaMarca, 'paleta'> | null;
}) {
  const conFoto = fotoUrl && composicion?.origen !== 'sin_foto';
  if (conFoto && composicion?.escena && escenaUrl) {
    return <img src={escenaUrl} alt={`${nombre} en una escena de tu marca`} className="absolute inset-0 h-full w-full object-cover" />;
  }
  if (conFoto && composicion?.recorte && recorteUrl && marca) {
    return (
      <ProductoRecortado
        url={recorteUrl}
        nombre={nombre}
        fondo={composicion.recorte.fondo}
        posicion={composicion.recorte.posicion}
        marca={marca}
        filtro={estiloDeFoto(composicion).filter}
        caja={{ x: 0.08, y: 0.08, ancho: 0.84, alto: 0.8 }}
        alMover={alMoverRecorte}
      />
    );
  }
  if (conFoto) {
    return (
      <img
        src={fotoUrl}
        alt={nombre}
        className="absolute inset-0 h-full w-full object-cover"
        style={composicion ? (estiloDeFoto(composicion) as CSSProperties) : undefined}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 flex items-center justify-center overflow-hidden"
      style={{ background: v('color-secundario'), color: v('color-sobre-secundario') }}
    >
      <span className={`select-none font-bold leading-none opacity-90 ${tamanoDeInicial}`} style={{ fontFamily: v('fuente-titulos') }}>
        {nombre.trim().charAt(0).toUpperCase()}
      </span>
    </div>
  );
}

export interface DatosDeFicha {
  nombre: string;
  descripcion: string;
  caracteristicas: string[];
  /** "S/ 75.00" o "Precio a consultar". */
  precio: string;
  servicio?: boolean;
  /** Arriba del título: la sección o el rubro. */
  antetitulo: string;
  /** Su número en el catálogo (1, 2…). */
  numero?: number;
}

interface PropsDeFicha {
  ficha: DatosDeFicha;
  imagen: ReactNode;
  /** Alterna el lado de la imagen entre fichas (editorial y técnica en pantallas anchas). */
  invertida?: boolean;
  /** Lo que va al pie del texto (tags, por ejemplo). */
  children?: ReactNode;
}

const ESQUINAS: Record<Presentacion['esquinas'], string> = { rectas: 'rounded-none', suaves: 'rounded-xl', redondas: 'rounded-3xl' };
const RELLENO: Record<Presentacion['densidad'], string> = {
  aireada: 'gap-5 p-6 sm:p-10',
  equilibrada: 'gap-4 p-5 sm:p-8',
  compacta: 'gap-3 p-4 sm:p-6',
};

const tituloDeLista = (ficha: DatosDeFicha, tecnico = false) =>
  tecnico ? 'Especificaciones' : ficha.servicio ? 'Lo que incluye' : 'Lo que lo hace especial';

const separador = { borderColor: 'color-mix(in srgb, currentColor 18%, transparent)' };

/**
 * Editorial, como una revista: la imagen a sangre de un lado y, del otro, el
 * antetítulo, el nombre en grande, una entrada con letra capitular, lo que lo
 * hace especial y el precio como sello.
 */
function FichaEditorial({ ficha, imagen, invertida, children, presentacion }: PropsDeFicha & { presentacion: Presentacion }) {
  const numero = ficha.numero != null ? numeroDeRevista(ficha.numero) : null;
  return (
    <div
      className={`grid overflow-hidden md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] ${ESQUINAS[presentacion.esquinas]}`}
      style={{ background: v('color-fondo'), color: v('color-texto'), fontFamily: v('fuente-cuerpo') }}
    >
      <div className={`relative aspect-[4/3] md:aspect-auto md:min-h-[26rem] ${invertida ? 'md:order-2' : ''}`}>
        {imagen}
        {numero && (
          <span
            aria-hidden="true"
            className="absolute left-4 top-3 text-5xl font-bold leading-none sm:text-6xl"
            style={{ fontFamily: v('fuente-titulos'), color: '#FFFFFF', textShadow: '0 2px 12px rgba(0,0,0,.35)' }}
          >
            {numero}
          </span>
        )}
        <span
          className="absolute bottom-4 right-4 inline-flex -rotate-3 flex-col items-center rounded-sm px-4 py-2 text-center shadow-lg"
          style={{ background: v('color-acento'), color: v('color-sobre-acento') }}
        >
          <span className="text-[0.6rem] font-semibold uppercase tracking-[0.25em] opacity-80">{ficha.servicio ? 'Servicio' : 'Precio'}</span>
          <span className="text-xl font-bold leading-tight tabular-nums sm:text-2xl" style={{ fontFamily: v('fuente-titulos') }}>{ficha.precio}</span>
        </span>
      </div>

      <div className={`flex flex-col ${RELLENO[presentacion.densidad]}`}>
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.3em]" style={{ color: v('color-primario-legible') }}>
          {ficha.antetitulo}{numero ? ` · Nº ${numero}` : ''}
        </p>
        <h4 className="break-words text-3xl font-bold leading-[1.05] sm:text-4xl lg:text-5xl" style={{ fontFamily: v('fuente-titulos') }}>
          {ficha.nombre}
        </h4>
        <span className="block h-1 w-16" style={{ background: v('color-acento') }} aria-hidden="true" />
        {ficha.descripcion && <p className="capitular text-base leading-relaxed sm:text-lg">{ficha.descripcion}</p>}
        {ficha.caracteristicas.length > 0 && (
          <div className="space-y-2 border-t pt-4" style={separador}>
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.25em] opacity-70">{tituloDeLista(ficha)}</p>
            <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {ficha.caracteristicas.map((c, i) => (
                <li key={`${c}-${i}`} className="flex gap-3 text-sm leading-snug">
                  <span className="shrink-0 font-bold" style={{ fontFamily: v('fuente-titulos'), color: v('color-primario-legible') }} aria-hidden="true">
                    {numeroDeRevista(i + 1)}
                  </span>
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/**
 * Vitrina comercial: el producto al frente, el precio en una banda bien
 * visible y lo esencial en pocas líneas, para recorrer muchos de un vistazo.
 */
function FichaVitrina({ ficha, imagen, children, presentacion }: PropsDeFicha & { presentacion: Presentacion }) {
  return (
    <div
      className={`grid overflow-hidden shadow-sm ring-1 ring-black/10 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] ${ESQUINAS[presentacion.esquinas]}`}
      style={{ background: v('color-fondo'), color: v('color-texto'), fontFamily: v('fuente-cuerpo') }}
    >
      <div className="relative aspect-square sm:aspect-auto sm:min-h-[16rem]">
        {imagen}
        {ficha.servicio && (
          <span className="absolute left-3 top-3 rounded px-2 py-0.5 text-xs font-bold uppercase tracking-wide" style={{ background: v('color-primario'), color: v('color-sobre-primario') }}>
            Servicio
          </span>
        )}
      </div>
      <div className="flex flex-col">
        <div className={`flex flex-1 flex-col ${RELLENO[presentacion.densidad]}`}>
          <p className="text-xs font-semibold uppercase tracking-wider opacity-70">{ficha.antetitulo}</p>
          <h4 className="break-words text-2xl font-bold leading-tight sm:text-3xl" style={{ fontFamily: v('fuente-titulos') }}>{ficha.nombre}</h4>
          {ficha.descripcion && <p className="text-sm leading-relaxed sm:text-base">{ficha.descripcion}</p>}
          {ficha.caracteristicas.length > 0 && (
            <ul aria-label={tituloDeLista(ficha)} className="flex flex-wrap gap-2">
              {ficha.caracteristicas.map((c, i) => (
                <li key={`${c}-${i}`} className="rounded-full px-3 py-1 text-xs font-medium" style={{ background: v('color-secundario'), color: v('color-sobre-secundario') }}>
                  {c}
                </li>
              ))}
            </ul>
          )}
          {children}
        </div>
        <div className="flex items-center justify-between gap-3 px-5 py-3 sm:px-8" style={{ background: v('color-acento'), color: v('color-sobre-acento') }}>
          <span className="text-xs font-semibold uppercase tracking-widest opacity-80">{ficha.servicio ? 'Desde' : 'Precio'}</span>
          <span className="text-2xl font-extrabold tabular-nums sm:text-3xl" style={{ fontFamily: v('fuente-titulos') }}>{ficha.precio}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Ficha técnica: ordenada como una hoja de especificaciones, con referencia,
 * los datos en filas y el precio o la cotización al pie. Para rubros donde se
 * compra por datos y confianza (industria, transporte, servicios a empresas).
 */
function FichaTecnica({ ficha, imagen, invertida, children, presentacion }: PropsDeFicha & { presentacion: Presentacion }) {
  const referencia = ficha.numero != null ? `Ref. ${numeroDeRevista(ficha.numero)}` : null;
  return (
    <div
      className={`overflow-hidden border-2 ${ESQUINAS[presentacion.esquinas]}`}
      style={{ background: v('color-fondo'), color: v('color-texto'), fontFamily: v('fuente-cuerpo'), borderColor: v('color-primario') }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em]" style={{ background: v('color-primario'), color: v('color-sobre-primario') }}>
        <span className="truncate">{ficha.antetitulo}{ficha.servicio ? ' · Servicio' : ''}</span>
        {referencia && <span className="shrink-0">{referencia}</span>}
      </div>
      <div className="grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={`relative aspect-[4/3] border-b-2 md:aspect-auto md:min-h-[18rem] md:border-b-0 ${invertida ? 'md:order-2 md:border-l-2' : 'md:border-r-2'}`} style={{ borderColor: v('color-primario') }}>
          {imagen}
        </div>
        <div className={`flex flex-col ${RELLENO[presentacion.densidad]}`}>
          <h4 className="break-words text-2xl font-bold uppercase leading-tight tracking-wide sm:text-3xl" style={{ fontFamily: v('fuente-titulos') }}>
            {ficha.nombre}
          </h4>
          {ficha.descripcion && <p className="text-sm leading-relaxed sm:text-base">{ficha.descripcion}</p>}
          {ficha.caracteristicas.length > 0 && (
            <table className="w-full border-collapse text-sm">
              <caption className="pb-1 text-left text-xs font-bold uppercase tracking-[0.2em]" style={{ color: v('color-primario-legible') }}>
                {tituloDeLista(ficha, true)}
              </caption>
              <tbody>
                {ficha.caracteristicas.map((c, i) => (
                  <tr key={`${c}-${i}`} className="border-t" style={separador}>
                    <th scope="row" className="w-10 py-1.5 pr-3 text-left align-top font-mono text-xs font-bold opacity-70">{numeroDeRevista(i + 1)}</th>
                    <td className="py-1.5">{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="mt-auto flex items-center justify-between gap-3 border-t-2 pt-3" style={{ borderColor: v('color-acento') }}>
            <span className="text-xs font-bold uppercase tracking-[0.2em] opacity-70">{ficha.servicio ? 'Tarifa' : 'Precio'}</span>
            <span className="text-xl font-bold tabular-nums sm:text-2xl" style={{ fontFamily: v('fuente-titulos') }}>{ficha.precio}</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Cercana y artesanal: una tarjeta cálida, la foto con bordes amables, los
 * beneficios con check y el precio en una pastilla, de tú a tú.
 */
function FichaCercana({ ficha, imagen, children, presentacion }: PropsDeFicha & { presentacion: Presentacion }) {
  const esquinas = ESQUINAS[presentacion.esquinas];
  return (
    <div
      className={`grid gap-0 overflow-hidden p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-2 ${esquinas}`}
      style={{ background: 'color-mix(in srgb, var(--color-secundario) 35%, var(--color-fondo))', color: v('color-texto'), fontFamily: v('fuente-cuerpo') }}
    >
      <div className={`relative aspect-square overflow-hidden ${esquinas}`}>{imagen}</div>
      <div className={`flex flex-col ${RELLENO[presentacion.densidad]}`}>
        <p className="text-sm font-semibold" style={{ color: v('color-primario-legible') }}>{ficha.antetitulo}</p>
        <h4 className="break-words text-2xl font-bold leading-snug sm:text-3xl" style={{ fontFamily: v('fuente-titulos') }}>{ficha.nombre}</h4>
        {ficha.descripcion && <p className="leading-relaxed">{ficha.descripcion}</p>}
        {ficha.caracteristicas.length > 0 && (
          <ul aria-label={tituloDeLista(ficha)} className="space-y-1.5">
            {ficha.caracteristicas.map((c, i) => (
              <li key={`${c}-${i}`} className="flex items-start gap-2 text-sm">
                <span aria-hidden="true" className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ background: v('color-acento'), color: v('color-sobre-acento') }}>✓</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="self-start rounded-full px-4 py-1.5 text-lg font-bold tabular-nums" style={{ background: v('color-primario'), color: v('color-sobre-primario'), fontFamily: v('fuente-titulos') }}>
          {ficha.precio}
        </p>
        {children}
      </div>
    </div>
  );
}

/**
 * La ficha de un producto o servicio con la presentación que decidió el
 * Estratega para el rubro. En el celular, la imagen siempre va arriba.
 */
export function FichaDeProducto({ presentacion, ...props }: PropsDeFicha & { presentacion: Presentacion }) {
  const Ficha = { editorial: FichaEditorial, vitrina: FichaVitrina, tecnico: FichaTecnica, cercano: FichaCercana }[presentacion.estilo];
  return (
    <div data-presentacion={presentacion.estilo}>
      <Ficha {...props} presentacion={presentacion} />
    </div>
  );
}
