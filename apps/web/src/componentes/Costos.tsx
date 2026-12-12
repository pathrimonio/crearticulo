import { useEffect, useMemo, useState } from 'react';
import { COSTOS_REVISADOS_EL, dolares, resumirCostos, type CostoDeLlamada } from '@crearticulo/agents';
import type { Servicio } from '../servicio/tipos.ts';

/**
 * Lo que va costando el catálogo: cada llamada a Gemini (textos e imágenes) y
 * a Tavily (búsquedas de productos de marca), sumada por servicio y por paso.
 * Se vuelve a leer cuando termina un paso de los agentes.
 */
export function Costos({ servicio, negocioId, pasosListos }: { servicio: Servicio; negocioId: string; pasosListos: number }) {
  const [costos, setCostos] = useState<CostoDeLlamada[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    servicio.costos(negocioId)
      .then((lista) => { if (vivo) { setCostos(lista); setError(null); } })
      .catch((e: Error) => { if (vivo) setError(e.message); });
    return () => { vivo = false; };
  }, [servicio, negocioId, pasosListos]);

  const mes = useMemo(() => {
    const inicio = new Date();
    inicio.setDate(1);
    inicio.setHours(0, 0, 0, 0);
    return (costos ?? []).filter((c) => Date.parse(c.created_at) >= inicio.getTime());
  }, [costos]);
  const total = useMemo(() => resumirCostos(costos ?? []), [costos]);
  const delMes = useMemo(() => resumirCostos(mes), [mes]);

  return (
    <section aria-label="Costos" className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/10 sm:p-6">
      <header>
        <h2 className="text-lg font-semibold">Lo que va costando tu catálogo</h2>
        <p className="text-sm text-stone-600">Cada vez que un agente usa Gemini o busca en internet, anotamos lo que costó. Las búsquedas gratis quedan en 0.</p>
      </header>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!error && costos === null && <p className="text-sm text-stone-600">Leyendo los costos…</p>}
      {costos !== null && costos.length === 0 && <p className="text-sm text-stone-600">Todavía no hay llamadas anotadas.</p>}

      {costos !== null && costos.length > 0 && (
        <>
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-xs text-stone-600">Este mes</dt>
              <dd className="text-2xl font-semibold" data-testid="costo-del-mes">{dolares(delMes.total_usd)}</dd>
              <dd className="text-xs text-stone-600">{delMes.llamadas} {delMes.llamadas === 1 ? 'llamada' : 'llamadas'}</dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-3">
              <dt className="text-xs text-stone-600">Desde el inicio</dt>
              <dd className="text-2xl font-semibold" data-testid="costo-total">{dolares(total.total_usd)}</dd>
              <dd className="text-xs text-stone-600">{total.llamadas} {total.llamadas === 1 ? 'llamada' : 'llamadas'}</dd>
            </div>
          </dl>

          <div className="grid gap-4 sm:grid-cols-2">
            <Desglose titulo="Por servicio" filas={total.por_servicio} />
            <Desglose titulo="Por paso" filas={total.por_agente} />
          </div>

          <p className="text-xs text-stone-500">
            Precios de Google y Tavily del {COSTOS_REVISADOS_EL}. Tavily regala 1000 búsquedas al mes y aquí se cuentan sin ese descuento.
            {total.gratuitas > 0 && ` ${total.gratuitas} ${total.gratuitas === 1 ? 'llamada de texto usó' : 'llamadas de texto usaron'} tu clave gratuita de Gemini y no ${total.gratuitas === 1 ? 'cuesta' : 'cuestan'}.`}
            {total.sin_precio > 0 && ` ${total.sin_precio} ${total.sin_precio === 1 ? 'llamada usó un modelo' : 'llamadas usaron modelos'} sin precio conocido y no suman al total.`}
            {servicio.modo === 'demo' && ' En la demo no se llama a ninguna API: los montos son de ejemplo.'}
          </p>
        </>
      )}
    </section>
  );
}

function Desglose({ titulo, filas }: { titulo: string; filas: { clave: string; nombre: string; usd: number; llamadas: number }[] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{titulo}</h3>
      <ul className="mt-1 divide-y divide-stone-100 text-sm">
        {filas.map((f) => (
          <li key={f.clave} className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="text-stone-700">{f.nombre} <span className="text-xs text-stone-500">({f.llamadas})</span></span>
            <span className="font-medium tabular-nums">{dolares(f.usd)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
