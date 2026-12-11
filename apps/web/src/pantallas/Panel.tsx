import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ETAPAS } from '@crearticulo/agents';
import { Avance } from '../componentes/Avance.tsx';
import { conFotosDeLaMarca, SITUACION_VACIA, type NegocioGuardado, type Servicio, type Situacion } from '../servicio/tipos.ts';
import { Catalogo } from './Catalogo.tsx';
import { Imagenes } from './Imagenes.tsx';
import { VistaMarca } from './VistaMarca.tsx';

// Las descargas (HU10) cargan pdf-lib: se traen solo al llegar a esa etapa.
const Descargas = lazy(() => import('./Descargas.tsx'));

/** Si un paso sigue en cola este tiempo, se pide relanzarlo (por ejemplo, tras un corte). */
const ESPERA_ANTES_DE_REANUDAR_MS = 90_000;

/** Lo que ve el dueño después de cargar su negocio: el avance en vivo, su marca y su catálogo. */
export function Panel({ servicio, negocio: guardado }: { servicio: Servicio; negocio: NegocioGuardado }) {
  const [situacion, setSituacion] = useState<Situacion>(SITUACION_VACIA);
  // US-CRE-21: donde el dueño aprobó una foto de la marca, se diseña y se exporta con ella.
  const negocio = useMemo(() => conFotosDeLaMarca(guardado, situacion), [guardado, situacion]);
  useEffect(() => servicio.observar(negocio.id, setSituacion), [servicio, negocio.id]);

  // Un paso que quedó en cola mucho tiempo se vuelve a lanzar, una vez por carga de la página.
  const reanudado = useRef(false);
  useEffect(() => {
    // En la revisión de imágenes la ejecución espera al dueño, pero una pieza que pidió rehacer puede quedar en cola.
    const puedeTenerCola = situacion.ejecucion?.estado === 'activa' || situacion.ejecucion?.etapa === 'revision_imagenes';
    if (reanudado.current || !puedeTenerCola) return;
    const viejo = situacion.pasos.some((p) => p.estado === 'en_cola' && Date.now() - Date.parse(p.created_at) > ESPERA_ANTES_DE_REANUDAR_MS);
    if (!viejo) return;
    reanudado.current = true;
    void servicio.reanudar(negocio.id).catch(() => undefined);
  }, [servicio, negocio.id, situacion]);

  const aprobada = situacion.marcas.find((m) => m.estado === 'aprobada');
  const etapa = situacion.ejecucion?.etapa;
  const conCatalogo = etapa !== undefined && ETAPAS.indexOf(etapa) >= ETAPAS.indexOf('estructura');

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <header>
        <p className="text-sm text-stone-500">{negocio.rubro}</p>
        <h1 className="text-3xl font-bold">{negocio.nombre}</h1>
      </header>

      <Avance situacion={situacion} alReintentar={() => void servicio.reintentar(negocio.id)} />

      {aprobada && etapa !== 'aprobacion_marca' && etapa !== 'marca' ? (
        <section className="rounded-lg bg-green-50 p-4 ring-1 ring-green-200" role="status">
          <h2 className="text-xl font-semibold">Tu marca quedó aprobada</h2>
          <p className="text-stone-700">Versión {aprobada.version}: {aprobada.estilo}. Ahora ordenamos tus productos en secciones y escribimos sus fichas.</p>
        </section>
      ) : (
        situacion.marcas.length > 0 && <VistaMarca servicio={servicio} negocio={negocio} situacion={situacion} />
      )}

      {etapa && ETAPAS.indexOf(etapa) >= ETAPAS.indexOf('exportacion') && (
        <Suspense fallback={<p role="status" className="text-stone-600">Preparando tus descargas…</p>}>
          <Descargas servicio={servicio} negocio={negocio} situacion={situacion} />
        </Suspense>
      )}

      {etapa && ETAPAS.indexOf(etapa) >= ETAPAS.indexOf('imagenes') && (
        <Imagenes servicio={servicio} negocio={negocio} situacion={situacion} />
      )}

      {conCatalogo && <Catalogo servicio={servicio} negocio={negocio} situacion={situacion} />}
    </div>
  );
}
