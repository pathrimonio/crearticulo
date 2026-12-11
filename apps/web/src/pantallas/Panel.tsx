import { useEffect, useState } from 'react';
import { Avance } from '../componentes/Avance.tsx';
import type { NegocioGuardado, Servicio, Situacion } from '../servicio/tipos.ts';
import { VistaMarca } from './VistaMarca.tsx';

/** Lo que ve el dueño después de cargar su negocio: el avance en vivo y su marca. */
export function Panel({ servicio, negocio }: { servicio: Servicio; negocio: NegocioGuardado }) {
  const [situacion, setSituacion] = useState<Situacion>({ ejecucion: null, pasos: [], marcas: [] });
  useEffect(() => servicio.observar(negocio.id, setSituacion), [servicio, negocio.id]);

  const aprobada = situacion.marcas.find((m) => m.estado === 'aprobada');
  const etapa = situacion.ejecucion?.etapa;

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
          <p className="text-stone-700">Versión {aprobada.version}: {aprobada.estilo}. Lo siguiente es ordenar tus productos en secciones y escribir sus fichas.</p>
        </section>
      ) : (
        situacion.marcas.length > 0 && <VistaMarca servicio={servicio} negocio={negocio} situacion={situacion} />
      )}
    </div>
  );
}
