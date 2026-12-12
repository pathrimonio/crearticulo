import { useState, type ReactNode } from 'react';
import { NIVEL_POR_DEFECTO, NIVELES, type NivelDeDetalle } from '@crearticulo/agents';
import type { Marca } from '@crearticulo/agents';
import { consultaDeFotos, ETAPAS, motivoDeEspera, piezasPorDecidir, textoDePreferenciasUsadas, type DecisionDePieza } from '@crearticulo/agents';
import { ConMarca } from '../plantillas/Marca.tsx';
import { PiezaProducto } from '../plantillas/PiezaProducto.tsx';
import type { CambioDeRecorte, EscenaConUrl, NegocioGuardado, PiezaGuardada, ProductoGuardado, Servicio, Situacion } from '../servicio/tipos.ts';
import { RecorteDePieza, type VistaDeRecorte } from '../componentes/RecorteDePieza.tsx';
import { EscenasDePieza } from '../componentes/EscenasDePieza.tsx';
import { AdjuntarImagen } from '../componentes/AdjuntarImagen.tsx';
import { ElegirNivel, useModelosDisponibles } from '../componentes/NivelDeDetalle.tsx';
import { Aviso, Boton, Insignia } from '../componentes/ui.tsx';
import type { MetodoDeRecorte } from '../recorte/recortar.ts';
import { EditorDeFlyer, type ProductoDelFlyer } from '../flyer/EditorDeFlyer.tsx';
import { MEDIDA_DE_FLYER, NOMBRE_DE_USO } from '../flyer/diseno.ts';
import { nombreDeArchivo } from '@crearticulo/templates/descargas';

/** Baja el archivo en este navegador. */
function bajar(blob: Blob, archivo: string) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const ORIGEN: Record<string, string> = {
  agente: 'Propuesta del Diseñador',
  original: 'Tu foto original',
  respaldo: 'Tu foto original',
  sin_foto: 'Sin foto',
};

function TarjetaDePieza({ pieza, producto, moneda, marca, metodo, rehaciendo, decidible, alDecidir, alGuardarRecorte, escenas, nivel, alCrearEscena, alUsarEscena, fotoParaProducto }: {
  pieza: PiezaGuardada | null;
  producto: ProductoGuardado;
  moneda: string;
  marca: Marca;
  metodo: MetodoDeRecorte;
  rehaciendo: boolean;
  decidible: boolean;
  alDecidir: (decision: DecisionDePieza, comentario?: string) => Promise<void>;
  alGuardarRecorte: (cambio: CambioDeRecorte) => Promise<void>;
  escenas: EscenaConUrl[];
  nivel: NivelDeDetalle;
  alCrearEscena: (idea?: string) => Promise<void>;
  alUsarEscena: (escenaId: string | null) => Promise<void>;
  /** Para un producto sin foto: "Adjuntar imagen" (subir, buscar en la web o crear con IA). */
  fotoParaProducto?: (control: { abierto: boolean; alCambiarAbierto: (abierto: boolean) => void }) => ReactNode;
}) {
  const [vista, setVista] = useState<VistaDeRecorte | null>(null);
  const [adjuntando, setAdjuntando] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [comentario, setComentario] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decidir(decision: DecisionDePieza, texto?: string) {
    setOcupado(true);
    setError(null);
    try {
      await alDecidir(decision, texto);
      setPidiendo(false);
      setComentario('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (!pieza) {
    return (
      <article aria-label={producto.nombre} className="space-y-3 rounded-2xl bg-white p-3 text-stone-900 shadow-sm ring-1 ring-black/10">
        <div className="flex aspect-square animate-pulse flex-col items-center justify-center gap-2 rounded-xl bg-stone-100 text-sm text-stone-500">
          <span aria-hidden="true" className="text-2xl">✦</span>
          Preparando…
        </div>
        <h3 className="font-semibold">{producto.nombre}</h3>
      </article>
    );
  }

  const { composicion } = pieza;
  const estado = rehaciendo
    ? { texto: 'Preparando otra versión', tono: 'neutro' as const }
    : pieza.aprobada === true
      ? { texto: 'Aprobada', tono: 'exito' as const }
      : pieza.aprobada === false
        ? { texto: 'Pediste otra', tono: 'neutro' as const }
        : { texto: 'Por revisar', tono: 'atencion' as const };
  const fotoUrl = composicion.origen !== 'sin_foto' ? producto.foto_url : null;
  // Mientras se prueba un fondo, la imagen grande lo muestra.
  const composicionVista = vista
    ? { ...composicion, recorte: { ruta: 'vista-previa', fondo: vista.fondo, metodo: composicion.recorte?.metodo ?? 'rapido' as const, posicion: vista.posicion } }
    : composicion;
  const recorteVista = vista ? vista.url : pieza.recorte_url;

  return (
    <article aria-label={producto.nombre} className={`space-y-3 rounded-2xl bg-white p-3 text-stone-900 shadow-sm ring-1 transition ${pieza.aprobada === null && decidible ? 'ring-amber-300' : 'ring-black/10'}`}>
      <PiezaProducto producto={producto} composicion={composicionVista} moneda={moneda} marca={marca} recorteUrl={recorteVista} alMoverRecorte={vista?.alMover} escenaUrl={vista ? null : pieza.escena_url} />
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold leading-tight">{producto.nombre}</h3>
        <Insignia tono={estado.tono}>{estado.texto}</Insignia>
      </div>
      <p className="text-sm text-stone-600">
        <span className="font-medium">{ORIGEN[composicion.origen]}.</span> {composicion.motivo ?? composicion.nota}
      </p>
      {composicion.preferencias && (
        <p className="text-xs text-stone-500">{textoDePreferenciasUsadas(composicion.preferencias)}</p>
      )}
      {composicion.avisos.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
          {composicion.avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}
        </ul>
      )}
      {composicion.origen === 'sin_foto' && !rehaciendo && !vista && fotoParaProducto?.({ abierto: adjuntando, alCambiarAbierto: setAdjuntando })}
      {fotoUrl && !rehaciendo && (
        <RecorteDePieza
          pieza={pieza}
          fotoUrl={fotoUrl}
          marca={marca}
          metodo={metodo}
          nombre={producto.nombre}
          alGuardar={alGuardarRecorte}
          alVerPrevia={setVista}
        />
      )}
      {!rehaciendo && !vista && (
        <EscenasDePieza
          productoId={producto.id}
          nombre={producto.nombre}
          escenas={escenas}
          nivel={nivel}
          enUso={composicion.escena?.id ?? null}
          sinFoto={!fotoUrl}
          alAdjuntar={composicion.origen === 'sin_foto' && fotoParaProducto ? () => setAdjuntando(true) : undefined}
          alCrear={alCrearEscena}
          alUsar={alUsarEscena}
        />
      )}
      {decidible && !rehaciendo && !vista && (
        <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-3">
          {pieza.aprobada !== true && (
            <Boton tamano="sm" disabled={ocupado} onClick={() => void decidir('aprobar')}>
              Aprobar
            </Boton>
          )}
          {composicion.origen === 'agente' && (
            <Boton tamano="sm" variante="secundario" disabled={ocupado} onClick={() => void decidir('usar_original')}>
              Usar mi foto original
            </Boton>
          )}
          {!pidiendo && composicion.origen !== 'sin_foto' && (
            <Boton tamano="sm" variante="secundario" disabled={ocupado} onClick={() => setPidiendo(true)}>
              Pedir otra
            </Boton>
          )}
        </div>
      )}
      {pidiendo && (
        <form
          className="space-y-2"
          aria-label={`Pedir otra imagen de ${producto.nombre}`}
          onSubmit={(e) => { e.preventDefault(); void decidir('pedir_otra', comentario); }}
        >
          <label className="etiqueta">
            ¿Qué cambiarías?
            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              rows={2}
              placeholder="Por ejemplo: que se vea la torta entera, con un fondo más claro"
              className="campo"
            />
          </label>
          <p className="text-xs text-stone-500">
            Lo tendremos en cuenta también en las próximas imágenes de {producto.tipo === 'servicio' ? 'servicios' : 'productos'} como este.
          </p>
          <div className="flex flex-wrap gap-2">
            <Boton type="submit" tamano="sm" cargando={ocupado} disabled={!comentario.trim()}>
              Pedir otra versión
            </Boton>
            <Boton tamano="sm" variante="fantasma" onClick={() => setPidiendo(false)}>Cancelar</Boton>
          </div>
        </form>
      )}
      {error && <Aviso tono="error" role="alert">{error}</Aviso>}
    </article>
  );
}

/**
 * HU07 y HU09 (interfaz FIA-5): las imágenes que preparó el Diseñador, una
 * por producto. El dueño aprueba cada una, vuelve a su foto original o pide
 * otra con un comentario. El catálogo se arma cuando decidió todas.
 */
export function Imagenes({ servicio, negocio, situacion }: { servicio: Servicio; negocio: NegocioGuardado; situacion: Situacion }) {
  const { ejecucion, piezas, pasos } = situacion;
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nivel, setNivel] = useState<NivelDeDetalle>(negocio.nivel_detalle ?? NIVEL_POR_DEFECTO);
  const [eligiendoNivel, setEligiendoNivel] = useState(false);
  const [errorDeNivel, setErrorDeNivel] = useState<string | null>(null);
  const [armando, setArmando] = useState<string | null>(null);
  const [errorDeDescarga, setErrorDeDescarga] = useState<string | null>(null);
  const disponibles = useModelosDisponibles(() => servicio.modelosDisponibles());
  const aprobada = situacion.marcas.find((m) => m.estado === 'aprobada');
  if (!aprobada || !ejecucion) return null;

  async function cambiarNivel(nuevo: NivelDeDetalle) {
    const antes = nivel;
    setNivel(nuevo);
    setErrorDeNivel(null);
    try {
      await servicio.cambiarNivel(negocio.id, nuevo);
    } catch (e) {
      setNivel(antes);
      setErrorDeNivel((e as Error).message);
    }
  }

  const etapa = ETAPAS.indexOf(ejecucion.etapa);
  const enRevision = ejecucion.etapa === 'revision_imagenes';
  const revisadas = etapa > ETAPAS.indexOf('revision_imagenes');
  const espera = motivoDeEspera(ejecucion) === 'revisar_imagenes';
  const piezaDe = (productoId: string) => piezas.find((p) => p.producto_id === productoId) ?? null;
  const rehaciendo = (productoId: string) => pasos.some((p) =>
    p.agente === 'disenador' && p.producto_id === productoId && (p.estado === 'en_cola' || p.estado === 'trabajando'));
  const enCamino = negocio.productos.filter((p) => rehaciendo(p.id)).length;
  const porDecidir = piezasPorDecidir(piezas);
  const sinDecidir = piezas.filter((p) => p.aprobada === null).length;

  /** La sección del catálogo de cada producto, para la ficha. */
  const seccionDe = (productoId: string) => {
    const ficha = situacion.catalogo.fichas.find((f) => f.producto_id === productoId);
    return situacion.catalogo.categorias.find((c) => c.id === ficha?.categoria_id)?.nombre ?? null;
  };
  const paraEditar = negocio.productos.map((p): ProductoDelFlyer => {
    const pieza = piezaDe(p.id);
    return {
      id: p.id, nombre: p.nombre, precio: p.precio,
      caracteristicas: situacion.catalogo.fichas.find((f) => f.producto_id === p.id)?.caracteristicas ?? [],
      fotoUrl: p.foto_url, ilustrativa: p.foto_ilustrativa,
      recorteUrl: pieza?.composicion.recorte ? pieza.recorte_url ?? null : null,
      escenaUrl: pieza?.escena_url ?? null,
      fondoDeMarca: pieza?.composicion.recorte?.fondo ?? null,
      categoria: seccionDe(p.id),
    };
  });

  async function hacer(accion: () => Promise<void>) {
    setOcupado(true);
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-label="Imágenes" className="space-y-4">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-500">Diseñador</p>
        <h2 className="text-2xl font-semibold sm:text-3xl">Tus imágenes</h2>
        <p className="max-w-3xl text-stone-600">
          {enRevision || revisadas
            ? `${piezas.length - porDecidir} de ${negocio.productos.length} aprobadas`
            : `${piezas.length} de ${negocio.productos.length} listas`}
          . Usamos siempre tu foto original: solo cambiamos el encuadre, la luz y el fondo de tu marca. Si quieres, recorta el producto y ponlo sobre un fondo con tus colores, gratis y en tu navegador, o crea escenas con IA de tu producto en un ambiente de tu marca.
        </p>
      </header>

      <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-black/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">
            <span className="font-semibold">Nivel de detalle: {NIVELES[nivel].nombre}.</span>{' '}
            <span className="text-stone-600">Decide el modelo de IA de las escenas y de las fichas que se escriban desde ahora.</span>
          </p>
          <Boton tamano="sm" variante="secundario" aria-expanded={eligiendoNivel} onClick={() => setEligiendoNivel((v) => !v)}>
            {eligiendoNivel ? 'Listo' : 'Cambiar nivel'}
          </Boton>
        </div>
        {eligiendoNivel && <ElegirNivel valor={nivel} alCambiar={(n) => void cambiarNivel(n)} disponibles={disponibles} />}
        {errorDeNivel && <Aviso tono="error" role="alert">{errorDeNivel}</Aviso>}
      </div>

      {espera && (
        <div className="sticky bottom-3 z-10 space-y-3 rounded-2xl bg-stone-900 p-4 text-white shadow-xl sm:p-5">
          <p className="font-semibold">Las imágenes están listas para que las revises.</p>
          <p className="text-sm text-stone-200">
            {porDecidir > 0
              ? `Falta decidir ${porDecidir} ${porDecidir === 1 ? 'imagen' : 'imágenes'}${enCamino > 0 ? `, y estamos preparando ${enCamino} que pediste cambiar` : ''}.`
              : 'Ya decidiste todas. Con eso armamos tu catálogo.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {sinDecidir > 0 && (
              <Boton variante="contorno" disabled={ocupado} onClick={() => void hacer(() => servicio.aprobarTodasLasPiezas(negocio.id))}>
                Aprobar las {sinDecidir} que faltan
              </Boton>
            )}
            <Boton variante="claro" cargando={ocupado} disabled={porDecidir > 0 || enCamino > 0} onClick={() => void hacer(() => servicio.imagenesRevisadas(negocio.id))}>
              Armar el catálogo
            </Boton>
          </div>
          {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
        </div>
      )}

      {revisadas && (
        <p role="status" className="rounded-2xl bg-emerald-50 p-4 text-emerald-950 ring-1 ring-emerald-200">
          Aprobaste las imágenes. Con ellas armamos tus descargas: el catálogo en PDF, una imagen por producto y la lista en Excel.
        </p>
      )}

      <ConMarca marca={aprobada}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {negocio.productos.map((producto) => (
            <TarjetaDePieza
              key={producto.id}
              pieza={piezaDe(producto.id)}
              producto={producto}
              moneda={negocio.moneda}
              marca={aprobada}
              metodo={servicio.modo === 'demo' ? 'rapido' : 'modelo'}
              rehaciendo={rehaciendo(producto.id)}
              decidible={enRevision}
              alDecidir={(decision, comentario) => servicio.decidirPieza(negocio.id, piezaDe(producto.id)!.id, decision, comentario)}
              alGuardarRecorte={(cambio) => servicio.guardarRecorte(negocio.id, piezaDe(producto.id)!.id, cambio)}
              escenas={situacion.escenas?.[producto.id] ?? []}
              nivel={nivel}
              alCrearEscena={(idea) => servicio.generarEscena(negocio.id, producto.id, idea)}
              alUsarEscena={(escenaId) => servicio.usarEscena(negocio.id, piezaDe(producto.id)!.id, escenaId)}
              fotoParaProducto={(enRevision || revisadas) && ejecucion.estado !== 'cancelada' ? ({ abierto, alCambiarAbierto }) => (
                <AdjuntarImagen
                  productoId={producto.id}
                  nombre={producto.nombre}
                  consultaInicial={consultaDeFotos(producto, negocio.rubro)}
                  encontradas={situacion.imagenes_encontradas.filter((i) => i.producto_id === producto.id && i.estado === 'propuesta')}
                  busquedasHechas={situacion.busquedas_de_fotos?.[producto.id] ?? 0}
                  escenas={situacion.escenas?.[producto.id] ?? []}
                  nivel={nivel}
                  abierto={abierto}
                  alCambiarAbierto={alCambiarAbierto}
                  alBuscar={async (consulta) => { await servicio.buscarFotos(negocio.id, producto.id, consulta); }}
                  alUsar={(imagenId) => servicio.usarFotoEncontrada(negocio.id, imagenId)}
                  alSubir={(archivo) => servicio.subirFotoDeProducto(negocio.id, producto.id, archivo)}
                  alCrearConIa={(idea) => servicio.generarEscena(negocio.id, producto.id, idea)}
                  alUsarConIa={(escenaId) => servicio.usarEscenaComoFoto(negocio.id, escenaId)}
                />
              ) : undefined}
            />
          ))}
        </div>
      </ConMarca>

      {paraEditar.length > 0 && (
        <EditorDeFlyer
          titulo="Edición por capas"
          etiqueta="Edición por capas"
          usoInicial="perfil"
          negocio={{ id: negocio.id, nombre: negocio.nombre, frase: negocio.frase, moneda: negocio.moneda, logoUrl: negocio.logo_url, contacto: negocio.redes ?? {}, rubro: negocio.rubro }}
          marca={aprobada}
          productos={paraEditar}
          metodoDeRecorte={servicio.modo === 'demo' ? 'rapido' : 'modelo'}
          ocupado={armando}
          alLeerReferencia={(imagen) => servicio.leerReferencia(negocio.id, imagen)}
          alPedirMaquetas={() => servicio.maquetasDelRubro(negocio.id)}
          alPedirInspiracion={(buscar) => servicio.inspiracionDeInternet(negocio.id, buscar)}
          alGuardarMaqueta={(receta) => void servicio.guardarMaqueta(negocio.id, receta).catch(() => undefined)}
          alDescargar={(p, formato, armar, uso) => {
            const clave = `${uso}-${p.id}-${formato}`;
            setArmando(clave);
            setErrorDeDescarga(null);
            void armar()
              .then((blob) => bajar(blob, nombreDeArchivo(negocio.nombre, 'jpg', `${p.nombre} ${NOMBRE_DE_USO[uso]} ${MEDIDA_DE_FLYER[formato].nombre}`)))
              .catch((e: Error) => setErrorDeDescarga(`No se pudo armar la imagen: ${e.message}`))
              .finally(() => setArmando(null));
          }}
        />
      )}
      {errorDeDescarga && <Aviso tono="error" role="alert">{errorDeDescarga}</Aviso>}
    </section>
  );
}
