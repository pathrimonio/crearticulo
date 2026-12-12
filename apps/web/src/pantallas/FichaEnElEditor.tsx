import { useEffect, useRef, useState } from 'react';
import type { Ficha, FichaContenido, Marca, Presentacion } from '@crearticulo/agents';
import { formatearPrecio } from '@crearticulo/templates';
import { FichaDeProducto, FotoDeFicha } from '../plantillas/Fichas.tsx';
import { CampoDeCapa, CapasDeLaPresentacion } from '../componentes/Capas.tsx';
import { leerPrecio } from '../borrador.ts';
import { EditorDeFicha, nombreCompleto, opcionesDeSeccion } from './Catalogo.tsx';
import type { CategoriaGuardada, EtiquetaDeProducto, PiezaGuardada, ProductoGuardado } from '../servicio/tipos.ts';

type CampoDeFicha = 'nombre' | 'descripcion' | 'caracteristicas';

/**
 * "Ficha del catálogo" en el editor de imágenes: la misma ficha que se abre al
 * tocar el producto en el catálogo, con su presentación (vitrina, editorial…),
 * y sus capas al lado para cambiar cada parte ahí mismo.
 */
export function FichaEnElEditor({ ficha, producto, pieza, marca, moneda, presentacion, antetitulo, numero, categorias, editable, alEditarFicha, alMover, alEditarEtiqueta, alIrALaFoto, abrirEdicion, alAbrirEdicion }: {
  ficha: Ficha | null;
  /** Cambia cada vez que el dueño toca "Editar ficha" en el catálogo: abre el formulario debajo de la ficha. */
  abrirEdicion?: number;
  /** Avisa que el pedido de abrir el formulario ya se atendió, para no repetirlo al volver a este producto. */
  alAbrirEdicion?: () => void;
  producto: ProductoGuardado;
  pieza: PiezaGuardada | null;
  marca: Marca;
  moneda: string;
  presentacion: Presentacion;
  /** Arriba del nombre: la sección o el rubro, como en el catálogo. */
  antetitulo: string;
  numero: number;
  categorias: CategoriaGuardada[];
  /** Mientras se escriben o se revisan las fichas (y con el catálogo armado), se pueden cambiar. */
  editable: boolean;
  alEditarFicha: (contenido: FichaContenido) => Promise<void>;
  alMover: (categoriaId: string) => Promise<void>;
  alEditarEtiqueta?: (etiqueta: EtiquetaDeProducto) => Promise<void>;
  /** La foto se cambia en Perfil, con sus herramientas. */
  alIrALaFoto: () => void;
}) {
  // 'todo' abre el formulario sin saltar a un campo (al llegar desde el catálogo, la ficha queda a la vista).
  const [editando, setEditando] = useState<CampoDeFicha | 'todo' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formulario = useRef<HTMLDivElement>(null);
  const pedidoAtendido = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (abrirEdicion === undefined || abrirEdicion === pedidoAtendido.current || !editable || !ficha) return;
    pedidoAtendido.current = abrirEdicion;
    setEditando('todo');
    alAbrirEdicion?.();
  }, [abrirEdicion, alAbrirEdicion, editable, ficha]);
  useEffect(() => {
    // El primer campo queda listo para escribir sin mover la página: la ficha sigue arriba, a la vista.
    if (editando === 'todo') formulario.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }, [editando]);

  if (!ficha) {
    return (
      <article aria-label={`Ficha de ${producto.nombre}`} className="rounded-2xl bg-white p-5 text-stone-700 ring-1 ring-black/10">
        La ficha de {producto.nombre} todavía se está escribiendo. Aparece aquí en cuanto esté lista.
      </article>
    );
  }

  const precioTexto = producto.precio != null ? formatearPrecio(producto.precio, moneda) : 'Precio a consultar';
  const opciones = opcionesDeSeccion(categorias);
  const recortar = (texto: string, largo = 60) => (texto.length > largo ? `${texto.slice(0, largo - 1)}…` : texto);
  const abrir = (campo: CampoDeFicha) => editable && setEditando(campo);

  return (
    <article aria-label={`Ficha de ${ficha.nombre} en el editor`} className="grid grid-cols-1 gap-4 text-stone-900 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,20rem)]">
      <div className="min-w-0 space-y-3">
        <div data-lienzo-de-ficha className="rounded-2xl bg-stone-200/70 p-3 ring-1 ring-black/5 sm:p-6"
          style={{ backgroundImage: 'radial-gradient(rgba(0,0,0,0.07) 1px, transparent 1px)', backgroundSize: '14px 14px' }}>
          {/* La misma ficha que se abre en el catálogo, con la misma presentación. Al guardar, se actualiza aquí. */}
          <FichaDeProducto
            presentacion={presentacion}
            invertida={numero % 2 === 0}
            ficha={{
              nombre: ficha.nombre,
              descripcion: ficha.descripcion,
              caracteristicas: ficha.caracteristicas,
              precio: precioTexto,
              servicio: producto.tipo === 'servicio',
              antetitulo,
              numero,
            }}
            imagen={<FotoDeFicha nombre={ficha.nombre} fotoUrl={producto.foto_url} composicion={pieza?.composicion ?? null} recorteUrl={pieza?.recorte_url ?? null} escenaUrl={pieza?.escena_url ?? null} marca={marca} />}
          />
        </div>
        {editando && (
          // El formulario va debajo de la ficha, para ver lo que se cambia.
          <div ref={formulario} className="rounded-xl bg-white p-4 ring-1 ring-stone-200">
            <EditorDeFicha
              key={editando}
              ficha={ficha}
              enfocar={editando === 'todo' ? undefined : editando}
              alCancelar={() => setEditando(null)}
              alGuardar={async (nuevo) => {
                await alEditarFicha(nuevo);
                setEditando(null);
              }}
            />
          </div>
        )}
        {editable && !editando && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 text-sm ring-1 ring-black/10">
            <button type="button" onClick={() => setEditando('descripcion')} className="min-h-11 rounded-md bg-white px-3 py-1.5 font-semibold ring-1 ring-stone-300 sm:min-h-9">Editar ficha</button>
            {ficha.origen === 'manual' && <span className="text-xs text-stone-500">Editada por ti (versión {ficha.version})</span>}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>

      <div className="space-y-3 rounded-2xl bg-white p-3 ring-1 ring-black/10 lg:sticky lg:top-32 lg:self-start">
        <p className="hidden px-1 text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 lg:block">Herramientas</p>
        <CapasDeLaPresentacion nombre={`la ficha de ${ficha.nombre}`} capas={[
          { clave: 'foto', nombre: 'Foto', valor: 'Se cambia en Perfil', alTocar: alIrALaFoto },
          {
            clave: 'seccion', nombre: 'Sección', valor: antetitulo,
            detalle: editable && opciones.length > 0 && (
              <label className="block space-y-1 text-xs font-semibold text-stone-700">
                Sección del catálogo
                <select value={ficha.categoria_id ?? ''}
                  onChange={(e) => {
                    setError(null);
                    void alMover(e.target.value).catch((err: Error) => setError(err.message));
                  }}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-base font-normal text-stone-900 sm:text-sm">
                  {!ficha.categoria_id && <option value="">Sin sección</option>}
                  {opciones.map((c) => <option key={c.id} value={c.id}>{nombreCompleto(c, categorias)}</option>)}
                </select>
              </label>
            ),
          },
          { clave: 'nombre', nombre: 'Nombre', valor: ficha.nombre, alTocar: editable ? () => abrir('nombre') : undefined },
          { clave: 'descripcion', nombre: 'Descripción', valor: recortar(ficha.descripcion), alTocar: editable ? () => abrir('descripcion') : undefined },
          {
            clave: 'caracteristicas', nombre: 'Características', valor: `${ficha.caracteristicas.length} en píldoras`,
            alTocar: editable ? () => abrir('caracteristicas') : undefined,
          },
          {
            clave: 'precio', nombre: 'Precio', valor: precioTexto,
            detalle: alEditarEtiqueta && (
              <CampoDeCapa etiqueta="Precio" inicial={producto.precio != null ? String(producto.precio) : ''} modoDeTeclado="decimal" ayuda="Vacío: precio a consultar."
                alGuardar={(texto) => {
                  const precio = leerPrecio(texto);
                  if (precio !== null && Number.isNaN(precio)) return Promise.reject(new Error('Escribe el precio con números, por ejemplo 45.90.'));
                  return alEditarEtiqueta({ precio, insignia: producto.insignia ?? null });
                }} />
            ),
          },
        ]} />
        <p className="px-1 text-xs text-stone-500">Toca una capa para cambiarla. La ficha se ve igual en tu catálogo y en el PDF.</p>
      </div>
    </article>
  );
}

/** La ficha como se guarda, para cambiar solo una parte (por ejemplo, el nombre desde las capas de Perfil). */
export function contenidoDeFicha(ficha: Ficha): FichaContenido {
  return { nombre: ficha.nombre, descripcion: ficha.descripcion, caracteristicas: ficha.caracteristicas, no_confirmados: ficha.no_confirmados };
}
