import { useEffect, useRef, useState } from 'react';
import type { EstiloDePresentacion } from '@crearticulo/agents';
import type { EleccionDeEntregas } from '../preferencias.ts';
import { Aviso, BarraDeAvance, Boton } from './ui.tsx';
import { EleccionDeDiseno, disenoElegido } from './EleccionDeDiseno.tsx';
import { MiniaturaDeDiseno, type ColoresDeMiniatura } from './MiniaturaDeDiseno.tsx';

/** Abre "Visualizar catálogo" desde cualquier parte de la página, por ejemplo desde la conversación con Catalia. */
export const EVENTO_VER_CATALOGO = 'crearticulo:ver-catalogo';
export type PedidoDeVista = { empezar: 'diseno' | 'vista' };
export function pedirVistaDelCatalogo(empezar: PedidoDeVista['empezar']) {
  window.dispatchEvent(new CustomEvent<PedidoDeVista>(EVENTO_VER_CATALOGO, { detail: { empezar } }));
}

/**
 * "Visualizar catálogo": primero el diseño del PDF (los que sugiere el
 * equipo o todos, y cuántos productos por página), luego el catálogo armado
 * para verlo antes de llevárselo, y ahí el botón Descargar. Se abre encima
 * de la página, como la ficha de un producto.
 */
export function VistaDelCatalogo({ pedido, alCerrar, eleccion, alCambiar, rubro, estilo, colores, archivo, armar, alDescargar, descargando }: {
  pedido: PedidoDeVista | null;
  alCerrar: () => void;
  eleccion: EleccionDeEntregas;
  alCambiar: (eleccion: EleccionDeEntregas) => void;
  rubro: string;
  estilo: EstiloDePresentacion;
  colores: ColoresDeMiniatura;
  archivo: string;
  /** Arma el PDF con el diseño elegido. */
  armar: () => Promise<Blob>;
  /** Guarda el PDF ya armado en el equipo de la persona. */
  alDescargar: (pdf: Blob) => Promise<void>;
  descargando: boolean;
}) {
  const hoja = useRef<HTMLDialogElement>(null);
  const [fase, setFase] = useState<'diseno' | 'vista'>('diseno');
  const [pdf, setPdf] = useState<{ clave: string; blob: Blob; url: string } | null>(null);
  const [armando, setArmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Algunos navegadores no muestran un PDF dentro de la página (el celular, o Chrome si descarga los PDF en vez de abrirlos):
  // ahí la vista previa quedaba en blanco. Entonces se muestra la tarjeta para abrirlo y el botón de descarga.
  const [verAqui] = useState(() => typeof navigator === 'undefined' || navigator.pdfViewerEnabled !== false);
  const { diseno, porPagina } = disenoElegido(eleccion, rubro, estilo);
  const clave = `${diseno.id}-${porPagina}`;

  useEffect(() => {
    const dialogo = hoja.current;
    if (!dialogo) return;
    if (pedido) {
      setFase(pedido.empezar);
      setError(null);
      if (!dialogo.open) dialogo.showModal?.();
    } else if (dialogo.open) dialogo.close();
  }, [pedido]);

  // El PDF se arma al entrar a la vista y cada vez que cambia el diseño.
  useEffect(() => {
    if (!pedido || fase !== 'vista' || pdf?.clave === clave) return;
    let vigente = true;
    setArmando(true);
    setError(null);
    armar()
      .then((blob) => {
        if (!vigente) return;
        setPdf((antes) => {
          if (antes) URL.revokeObjectURL(antes.url);
          return { clave, blob, url: URL.createObjectURL(blob) };
        });
      })
      .catch((e: Error) => vigente && setError(`No pudimos armar tu catálogo: ${e.message}`))
      .finally(() => vigente && setArmando(false));
    return () => { vigente = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido, fase, clave]);

  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf.url); }, [pdf]);

  const listo = pdf && pdf.clave === clave && !armando;
  return (
    <dialog
      ref={hoja}
      aria-label="Tu catálogo en PDF"
      onClose={alCerrar}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="hoja-animada fixed inset-x-0 bottom-0 top-auto m-0 max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-stone-50 p-0 text-stone-900 shadow-2xl backdrop:bg-stone-950/60 backdrop:backdrop-blur-sm sm:inset-0 sm:m-auto sm:max-h-[92dvh] sm:max-w-4xl sm:rounded-3xl"
    >
      <div className="flex max-h-[94dvh] flex-col sm:max-h-[92dvh]">
        <div className="flex items-center gap-3 border-b border-black/5 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-tight sm:text-xl">{fase === 'diseno' ? '¿Cómo quieres tu catálogo en PDF?' : 'Tu catálogo en PDF'}</h2>
            <p className="text-sm text-stone-600">
              {fase === 'diseno' ? 'Tu equipo te sugiere estos diseños para tu negocio, con tus colores y tu logo.' : `Diseño ${diseno.nombre}, ${porPagina} ${porPagina === 1 ? 'producto' : 'productos'} por página.`}
            </p>
          </div>
          <button type="button" onClick={() => hoja.current?.close()} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold hover:bg-black/5">
            Cerrar <span aria-hidden="true">✕</span>
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain p-4 sm:p-5">
          {fase === 'diseno' ? (
            <EleccionDeDiseno eleccion={eleccion} alCambiar={alCambiar} rubro={rubro} estilo={estilo} colores={colores} grupo="diseno-en-la-vista" />
          ) : (
            <div className="space-y-3">
              {error && <Aviso tono="error" role="alert">{error}</Aviso>}
              {!listo && !error && (
                <div className="flex flex-col items-center gap-3 rounded-2xl bg-white p-6 ring-1 ring-black/10">
                  <MiniaturaDeDiseno id={diseno.id} porPagina={porPagina} colores={colores} className="w-28 rounded-md bg-stone-100 p-1.5" />
                  <BarraDeAvance valor={null} etiqueta="Armando tu catálogo" className="w-full max-w-xs text-stone-900" />
                  <p role="status" className="text-sm text-stone-600">Armando tu catálogo con el diseño {diseno.nombre}…</p>
                </div>
              )}
              {listo && (verAqui ? (
                <>
                  <object key={pdf.url} data={pdf.url} type="application/pdf" aria-label={`Vista previa de ${archivo}`} className="block h-[62dvh] w-full rounded-2xl bg-white ring-1 ring-black/10">
                    <CatalogoParaAbrir url={pdf.url} diseno={diseno.id} porPagina={porPagina} colores={colores} />
                  </object>
                  <p className="text-center text-sm text-stone-600">
                    ¿No lo ves? <a href={pdf.url} target="_blank" rel="noreferrer" className="font-semibold text-stone-900 underline underline-offset-2">Ábrelo en otra pestaña</a> o descárgalo con el botón de abajo.
                  </p>
                </>
              ) : (
                <div role="group" aria-label={`Vista previa de ${archivo}`} className="rounded-2xl bg-white ring-1 ring-black/10">
                  <CatalogoParaAbrir url={pdf.url} diseno={diseno.id} porPagina={porPagina} colores={colores} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/5 bg-white px-4 py-3 sm:px-5">
          {fase === 'diseno' ? (
            <Boton onClick={() => setFase('vista')}>Ver mi catálogo</Boton>
          ) : (
            <>
              <Boton variante="secundario" onClick={() => setFase('diseno')} disabled={armando}>Cambiar diseño</Boton>
              <Boton onClick={() => listo && void alDescargar(pdf.blob)} disabled={!listo} cargando={descargando}>Descargar catálogo</Boton>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** Cuando el PDF no se puede ver dentro de la página: su miniatura y un botón para abrirlo completo. */
function CatalogoParaAbrir({ url, diseno, porPagina, colores }: { url: string; diseno: Parameters<typeof MiniaturaDeDiseno>[0]['id']; porPagina: number; colores: ColoresDeMiniatura }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <MiniaturaDeDiseno id={diseno} porPagina={porPagina} colores={colores} className="w-32 rounded-md bg-stone-100 p-1.5" />
      <p className="text-sm text-stone-600">Tu catálogo está listo. Ábrelo para verlo completo o descárgalo con el botón de abajo.</p>
      <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-100">Abrir el catálogo</a>
    </div>
  );
}
