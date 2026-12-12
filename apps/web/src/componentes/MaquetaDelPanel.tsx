/**
 * La maqueta del panel mientras carga: la misma forma que la pantalla final
 * (cabecera, tarjeta del equipo, catálogo y "ver o cambiar") en tonos neutros,
 * con un brillo que la recorre como si se estuviera dibujando. Así el dueño no
 * ve un diseño y después otro encima: ve la maqueta y luego su panel listo.
 *
 * index.html tiene una copia estática de esta maqueta para el primer instante,
 * antes de que cargue la aplicación: si cambias una, cambia la otra.
 */
export function MaquetaDelPanel({ conBarra = false, texto = 'Preparando tu espacio…' }: {
  /** La barra de la cuenta (correo y "Salir") que va arriba fuera del modo demo. */
  conBarra?: boolean;
  texto?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="min-h-screen bg-stone-100">
      {conBarra && (
        <div aria-hidden="true" className="flex h-16 items-center justify-between border-b border-stone-200 bg-white px-4 sm:h-14 sm:px-6 lg:px-10 2xl:px-14">
          <span className="flex items-center gap-2">
            <span className="maqueta-hueso h-8 w-8 rounded-[9px]" />
            <span className="maqueta-hueso h-4 w-24 rounded" />
          </span>
          <span className="maqueta-hueso h-9 w-16 rounded-lg" />
        </div>
      )}
      <div aria-hidden="true" className="flex items-center gap-4 bg-stone-800 px-4 pb-7 pt-7 sm:gap-8 sm:px-6 sm:pb-10 sm:pt-12 lg:px-10 2xl:px-14">
        <span className="maqueta-hueso maqueta-hueso--oscuro h-16 w-16 shrink-0 rounded-2xl sm:h-24 sm:w-24" />
        <span className="min-w-0 flex-1 space-y-2.5">
          <span className="maqueta-hueso maqueta-hueso--oscuro block h-8 w-3/4 max-w-md rounded-lg sm:h-14" />
          <span className="maqueta-hueso maqueta-hueso--oscuro block h-3 w-1/2 max-w-xs rounded" />
        </span>
      </div>
      <div className="w-full space-y-5 px-3 pt-5 sm:space-y-8 sm:px-6 sm:pt-6 lg:px-10 2xl:px-14">
        <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/10 sm:p-5">
          <p className="flex items-center gap-3 text-lg font-semibold text-stone-700">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
            {texto}
          </p>
          <div aria-hidden="true" className="flex gap-1">
            {[0, 1, 2, 3, 4].map((i) => <span key={i} className="maqueta-hueso h-1.5 flex-1 rounded-full" />)}
          </div>
          <div aria-hidden="true" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={`space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200 ${i > 1 ? 'hidden sm:block' : 'block'}`}>
                <span className="maqueta-hueso block h-6 w-6 rounded-full" />
                <span className="maqueta-hueso block h-4 w-2/3 rounded" />
                <span className="maqueta-hueso block h-3 w-full rounded" />
              </span>
            ))}
          </div>
        </div>
        <div aria-hidden="true" className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/10 sm:p-6">
          <span className="maqueta-hueso block h-7 w-48 rounded-lg" />
          <span className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <span key={i} className="maqueta-hueso block aspect-[4/5] rounded-2xl" />)}
          </span>
        </div>
        <div aria-hidden="true" className="flex h-[4.5rem] items-center rounded-2xl bg-white px-4 shadow-sm ring-1 ring-black/10 sm:px-5">
          <span className="maqueta-hueso block h-5 w-56 max-w-full rounded" />
        </div>
      </div>
    </div>
  );
}
