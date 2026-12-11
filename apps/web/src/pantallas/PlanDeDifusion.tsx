import { useMemo, useState } from 'react';
import {
  calendarioDelPlan,
  planDeDifusion,
  proximoLunes,
  type CatalogoExportable,
  type PublicacionPlaneada,
} from '@crearticulo/templates/descargas';
import { Boton } from '../componentes/ui.tsx';

function aFecha(texto: string): Date | null {
  const [a, m, d] = texto.split('-').map(Number);
  if (!a || !m || !d) return null;
  return new Date(a, m - 1, d);
}

function fechaDelCampo(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

const FECHA_CORTA = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short' });

/**
 * US-CRE-14 (interfaz FIA-9): el plan de difusión de dos semanas. El dueño
 * elige cuándo empieza, ve qué publicar cada día y lo descarga como hoja, como
 * imágenes o como recordatorios para su calendario.
 */
export function PlanDeDifusion({ catalogo, negocio, ocupado, alDescargarHoja, alDescargarImagenes, alDescargarCalendario }: {
  catalogo: CatalogoExportable;
  negocio: string;
  ocupado: string | null;
  alDescargarHoja: (plan: PublicacionPlaneada[]) => void;
  alDescargarImagenes: (plan: PublicacionPlaneada[]) => void;
  alDescargarCalendario: (ics: string) => void;
}) {
  const [inicio, setInicio] = useState(() => fechaDelCampo(proximoLunes(new Date())));
  const fecha = aFecha(inicio) ?? proximoLunes(new Date());
  const plan = useMemo(() => planDeDifusion(catalogo, { inicio: fecha }), [catalogo, fecha.getTime()]);
  if (plan.length === 0) return null;

  return (
    <section aria-label="Plan de difusión" className="space-y-4 rounded-2xl bg-white p-4 text-stone-900 shadow-sm ring-1 ring-black/10 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Plan de difusión: {plan.length} publicaciones en dos semanas</h3>
          <p className="text-sm text-stone-600">Qué publicar cada día, con su texto y sus hashtags. Sin repetir producto en días seguidos.</p>
        </div>
        <label className="etiqueta">Empieza el
          <input className="campo" type="date" value={inicio} onChange={(e) => e.target.value && setInicio(e.target.value)} />
        </label>
      </div>
      <ol aria-label="Publicaciones del plan" className="divide-y divide-stone-100 rounded-xl ring-1 ring-stone-200">
        {plan.map((p) => {
          const dia = aFecha(p.fecha)!;
          return (
            <li key={p.numero} className="grid gap-1 p-3 text-sm sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-4">
              <p className="font-semibold capitalize tabular-nums text-stone-700">
                {p.dia_semana} {FECHA_CORTA.format(dia)}
                <span className="block text-xs font-normal normal-case text-stone-500">{p.hora} · {p.formato === 'post' ? 'post' : 'historia'}</span>
              </p>
              <div className="min-w-0 space-y-1">
                <p className="font-semibold">{p.titulo}</p>
                <p className="line-clamp-2 text-stone-600">{p.texto}</p>
                <p className="truncate text-xs text-stone-500">{p.hashtags.join(' ')}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Boton cargando={ocupado === 'plan-imagenes'} disabled={ocupado !== null} onClick={() => alDescargarImagenes(plan)}>
          {ocupado === 'plan-imagenes' ? 'Armando las imágenes…' : 'Descargar imágenes del plan'}
        </Boton>
        <Boton variante="secundario" cargando={ocupado === 'plan-hoja'} disabled={ocupado !== null} onClick={() => alDescargarHoja(plan)}>
          Descargar plan en Excel
        </Boton>
        <Boton variante="secundario" disabled={ocupado !== null} onClick={() => alDescargarCalendario(calendarioDelPlan(plan, negocio))}>
          Agregar a mi calendario
        </Boton>
      </div>
      <p className="text-xs text-stone-500">El calendario trae un recordatorio por publicación con el texto listo para copiar. Las horas son sugeridas: mediodía y noche, cuando más gente revisa sus redes.</p>
    </section>
  );
}
