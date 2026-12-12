import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { CatalogoExportable, ProductoExportable } from '@crearticulo/templates/descargas';
import { Boton, Girando } from '../componentes/ui.tsx';
import { PostDeFeed, type Perfil } from '../componentes/SimulacionEnRedes.tsx';

type Lamina =
  | { clave: string; tipo: 'portada'; titulo: string; texto: string; nombre: string }
  | { clave: string; tipo: 'seccion'; titulo: string; texto: string; seccion: string; cuantos: number }
  | { clave: string; tipo: 'producto'; titulo: string; texto: string; producto: ProductoExportable };

/**
 * Los textos del catálogo para redes, cada uno con su imagen: la portada, la
 * página de cada sección y cada producto. Se ven como un carrusel publicado
 * (el texto de la lámina va debajo del post) o como una lista donde cada
 * imagen lleva su texto al lado. Copiar texto y Descargar su JPG siguen en
 * cada pieza.
 */
export function TextosParaRedes({ catalogo, perfil, armar, ocupado, alDescargar, Pie }: {
  catalogo: CatalogoExportable;
  perfil: Perfil;
  /** La imagen del producto que baja con «Descargar su JPG». */
  armar: (productoId: string) => Promise<Blob>;
  ocupado: string | null;
  alDescargar: (producto: ProductoExportable) => void;
  Pie: ComponentType<{ titulo: string; texto: string }>;
}) {
  const laminas = useMemo<Lamina[]>(() => [
    { clave: 'portada', tipo: 'portada', titulo: 'Portada del catálogo', texto: catalogo.portada.pie, nombre: catalogo.negocio.nombre },
    ...catalogo.secciones.flatMap((s): Lamina[] => [
      { clave: `seccion-${s.id}`, tipo: 'seccion', titulo: `Página de ${s.nombre}`, texto: s.pie, seccion: s.nombre, cuantos: s.productos.length },
      ...s.productos.map((p): Lamina => ({ clave: `producto-${p.id}`, tipo: 'producto', titulo: p.nombre, texto: p.pie, producto: p })),
    ]),
  ], [catalogo]);
  const [enCarrusel, setEnCarrusel] = useState(true);
  const [actual, setActual] = useState(0);
  const indice = Math.min(actual, laminas.length - 1);
  const lamina = laminas[indice]!;

  // En el carrusel se arman la lámina que se ve y la siguiente; en la lista, todas.
  const pedidas = useMemo(() => {
    const deProducto = (l: Lamina | undefined) => (l?.tipo === 'producto' ? [l.producto.id] : []);
    return enCarrusel ? [...deProducto(laminas[indice]), ...deProducto(laminas[indice + 1])] : laminas.flatMap(deProducto);
  }, [enCarrusel, laminas, indice]);
  const imagenes = useImagenes(pedidas, armar);

  const deLamina = (l: Lamina) => (
    l.tipo === 'producto'
      ? (
        <article aria-label={`Texto de ${l.producto.nombre}`} className="space-y-2">
          <Pie titulo={l.titulo} texto={l.texto} />
          <Boton tamano="sm" variante="secundario" cargando={ocupado === `jpg-${l.producto.id}`} disabled={ocupado !== null} onClick={() => alDescargar(l.producto)}>
            {ocupado === `jpg-${l.producto.id}` ? 'Armando…' : 'Descargar su JPG'}
          </Boton>
        </article>
      )
      : <Pie titulo={l.titulo} texto={l.texto} />
  );

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Cómo ver los textos" className="inline-flex flex-wrap rounded-full bg-stone-100 p-1 text-sm font-semibold">
        {([[true, 'Como carrusel de Instagram'], [false, 'Cada imagen con su texto']] as const).map(([valor, texto]) => (
          <button key={texto} type="button" role="radio" aria-checked={enCarrusel === valor} onClick={() => setEnCarrusel(valor)}
            className={`min-h-10 rounded-full px-3.5 py-1.5 transition-colors ${enCarrusel === valor ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'}`}>
            {texto}
          </button>
        ))}
      </div>

      {enCarrusel ? (
        <div key="carrusel" className="grid animate-desvanecer gap-5 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:items-start">
          <div className="flex justify-center rounded-2xl bg-stone-100 p-3 sm:p-5">
            <PostDeFeed
              perfil={perfil}
              ancho={1080}
              alto={1080}
              texto={lamina.texto}
              lamina={{ actual: indice + 1, total: laminas.length }}
              alAnterior={() => setActual(Math.max(0, indice - 1))}
              alSiguiente={() => setActual(Math.min(laminas.length - 1, indice + 1))}
              medio={<VistaDeLamina key={lamina.clave} lamina={lamina} perfil={perfil} imagen={lamina.tipo === 'producto' ? imagenes[lamina.producto.id] : undefined} />}
            />
          </div>
          <div className="min-w-0 space-y-4">
            <ol aria-label="Láminas del carrusel" className="flex gap-2 overflow-x-auto pb-1">
              {laminas.map((l, i) => (
                <li key={l.clave} className="shrink-0">
                  <button type="button" aria-current={i === indice ? 'true' : undefined} onClick={() => setActual(i)}
                    className={`min-h-10 max-w-[11rem] truncate rounded-lg px-3 py-1.5 text-left text-xs font-semibold ring-1 transition-colors ${i === indice ? 'bg-stone-900 text-white ring-stone-900' : 'bg-white text-stone-700 ring-stone-200 hover:bg-stone-50'}`}>
                    {i + 1}. {l.titulo}
                  </button>
                </li>
              ))}
            </ol>
            <div key={lamina.clave} className="animate-desvanecer">
              {lamina.tipo === 'seccion'
                ? <section aria-label={`Textos de ${lamina.seccion}`}>{deLamina(lamina)}</section>
                : deLamina(lamina)}
            </div>
          </div>
        </div>
      ) : (
        <div key="lista" className="animate-desvanecer space-y-3">
          <Fila lamina={laminas[0]!} perfil={perfil} imagen={undefined}>{deLamina(laminas[0]!)}</Fila>
          {catalogo.secciones.map((s) => (
            <section key={s.id} aria-label={`Textos de ${s.nombre}`} className="space-y-3 border-t border-stone-100 pt-3">
              {laminas.filter((l) => (l.tipo === 'seccion' && l.clave === `seccion-${s.id}`) || (l.tipo === 'producto' && s.productos.includes(l.producto))).map((l) => (
                <Fila key={l.clave} lamina={l} perfil={perfil} imagen={l.tipo === 'producto' ? imagenes[l.producto.id] : undefined}>{deLamina(l)}</Fila>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/** Una imagen con su texto al lado, como pie de imagen. */
function Fila({ lamina, perfil, imagen, children }: { lamina: Lamina; perfil: Perfil; imagen: string | undefined; children: ReactNode }) {
  return (
    <figure className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-start">
      <div className="relative aspect-square w-28 overflow-hidden rounded-lg bg-stone-100 ring-1 ring-black/5 sm:w-36">
        <VistaDeLamina lamina={lamina} perfil={perfil} imagen={imagen} />
      </div>
      <figcaption className="min-w-0">{children}</figcaption>
    </figure>
  );
}

/** Lo que se ve en una lámina: la portada y las secciones se dibujan con la marca; el producto es su imagen. */
function VistaDeLamina({ lamina, perfil, imagen }: { lamina: Lamina; perfil: Perfil; imagen: string | undefined }) {
  if (lamina.tipo === 'producto') {
    return imagen
      ? <img src={imagen} alt={`Imagen de ${lamina.producto.nombre}`} className="absolute inset-0 h-full w-full animate-desvanecer object-cover" />
      : <span className="absolute inset-0 flex items-center justify-center text-stone-400"><Girando /></span>;
  }
  const portada = lamina.tipo === 'portada';
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 flex flex-col items-center justify-center gap-[3cqw] p-[8cqw] text-center"
      style={{
        containerType: 'inline-size',
        background: portada ? 'var(--color-primario)' : 'var(--color-secundario)',
        color: portada ? 'var(--color-sobre-primario)' : 'var(--color-sobre-secundario)',
      }}
    >
      {portada ? (
        <>
          {perfil.logoUrl && <img src={perfil.logoUrl} alt="" className="h-[22cqw] w-[22cqw] rounded-full bg-white object-cover" />}
          <span className="text-[5cqw] font-semibold uppercase tracking-[0.2em] opacity-80">Catálogo</span>
          <span className="text-[11cqw] font-bold leading-tight" style={{ fontFamily: 'var(--fuente-titulos)' }}>{lamina.nombre}</span>
        </>
      ) : (
        <>
          <span className="h-[1.2cqw] w-[14cqw] rounded-full" style={{ background: 'var(--color-acento)' }} />
          <span className="text-[10cqw] font-bold leading-tight" style={{ fontFamily: 'var(--fuente-titulos)' }}>{lamina.seccion}</span>
          <span className="text-[5cqw] opacity-75">{lamina.cuantos} {lamina.cuantos === 1 ? 'producto' : 'productos'}</span>
        </>
      )}
    </div>
  );
}

/** Arma de a una las imágenes pedidas y las guarda mientras la vista está abierta. */
function useImagenes(ids: string[], armar: (id: string) => Promise<Blob>): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const hechas = useRef(new Map<string, string>());
  const enCamino = useRef(new Set<string>());
  const clave = ids.join('|');

  useEffect(() => {
    let vigente = true;
    void (async () => {
      for (const id of ids) {
        if (!vigente) return;
        if (hechas.current.has(id) || enCamino.current.has(id) || typeof URL.createObjectURL !== 'function') continue;
        enCamino.current.add(id);
        try {
          const url = URL.createObjectURL(await armar(id));
          hechas.current.set(id, url);
          setUrls(Object.fromEntries(hechas.current));
        } catch {
          // Sin imagen se queda la espera; el texto y la descarga siguen disponibles.
        } finally {
          enCamino.current.delete(id);
        }
      }
    })();
    return () => { vigente = false; };
    // armar cambia en cada render del padre; lo que importa son los productos pedidos.
  }, [clave]);

  useEffect(() => () => {
    for (const url of hechas.current.values()) URL.revokeObjectURL(url);
  }, []);

  return urls;
}
