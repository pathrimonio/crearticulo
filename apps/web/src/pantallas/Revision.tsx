import type { Observacion } from '@crearticulo/templates/descargas';

/** Lo que se corrige en la ficha del producto: el enlace abre el catálogo con esa ficha. */
const SE_CORRIGE_EN_LA_FICHA = new Set<Observacion['tipo']>(['precio_en_texto', 'nombre_repetido', 'por_confirmar']);

/**
 * US-CRE-16: lo que encontró el Revisor antes de que el dueño comparta su
 * catálogo. No bloquea las descargas: dice qué mirar y dónde se corrige.
 */
export function RevisionDelCatalogo({ observaciones }: { observaciones: Observacion[] }) {
  const porRevisar = observaciones.filter((o) => o.gravedad === 'revisar').length;
  const titulo = porRevisar === 0
    ? 'Todo cuadra para compartir'
    : `Revisa ${porRevisar === 1 ? 'una cosa' : `${porRevisar} cosas`} antes de compartir`;
  return (
    <section aria-label="Revisión antes de compartir" className={`space-y-3 rounded-2xl p-4 ring-1 sm:p-5 ${porRevisar > 0 ? 'bg-amber-50 ring-amber-200' : 'bg-white ring-black/10'}`}>
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">{titulo}</h3>
        <p className="text-sm text-stone-700">
          Comparamos los precios y los nombres de cada ficha con lo que dicen sus textos, y marcamos lo que no dijiste tú.
          {porRevisar > 0 ? ' Puedes descargar igual, pero tu cliente vería lo mismo que tú aquí.' : ''}
        </p>
      </div>
      {observaciones.length > 0 && (
        <ul className="space-y-2">
          {observaciones.map((o, i) => (
            <li key={`${o.tipo}-${o.producto_id ?? i}`} className="flex items-start gap-3 rounded-xl bg-white p-3 text-sm ring-1 ring-black/5">
              {/* El estado va escrito, no solo en color. */}
              <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${o.gravedad === 'revisar' ? 'bg-amber-200 text-amber-950' : 'bg-stone-100 text-stone-700'}`}>
                {o.gravedad === 'revisar' ? 'Revisar' : 'Nota'}
              </span>
              <span className="min-w-0 flex-1">
                {o.mensaje}
                {SE_CORRIGE_EN_LA_FICHA.has(o.tipo) && (
                  <> <a href={o.producto_id ? `#ficha-${o.producto_id}` : '#catalogo'} className="font-medium underline decoration-stone-400 underline-offset-4 hover:decoration-stone-900">Corrígelo en su ficha</a></>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
