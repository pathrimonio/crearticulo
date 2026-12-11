import { useId, useRef, useState } from 'react';
import {
  CONSULTA_MAXIMA,
  costoDeTavily,
  CREDITOS_POR_BUSQUEDA,
  MENSAJE_DE_FOTO,
  montoEnDolares,
  problemaDeFotoSubida,
  quedanBusquedas,
  TOPE_DE_BUSQUEDAS_DE_FOTOS,
  type ImagenEncontrada,
  type ResultadoDeFoto,
} from '@crearticulo/agents';
import { Aviso, Boton } from './ui.tsx';

/**
 * Un producto guardado sin imagen: el dueño busca fotos en internet y elige
 * una, o sube la suya. Con esa foto se arma la imagen de catálogo con los
 * colores y el diseño de su marca. Cada búsqueda se cobra en Tavily, por eso
 * el botón dice cuánto cuesta y hay un tope de 3 por producto.
 */
export function FotoParaProducto({ nombre, consultaInicial, encontradas, busquedasHechas, alBuscar, alUsar, alSubir }: {
  nombre: string;
  consultaInicial: string;
  /** Las fotos encontradas para este producto que todavía puede elegir. */
  encontradas: ImagenEncontrada[];
  busquedasHechas: number;
  alBuscar: (consulta: string) => Promise<void>;
  alUsar: (imagenId: string) => Promise<ResultadoDeFoto>;
  alSubir: (archivo: File) => Promise<ResultadoDeFoto>;
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [consulta, setConsulta] = useState(consultaInicial);
  const [ocupado, setOcupado] = useState<'buscar' | 'usar' | 'subir' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const quedan = quedanBusquedas(busquedasHechas);
  const costo = montoEnDolares(costoDeTavily(CREDITOS_POR_BUSQUEDA));

  async function hacer(tipo: 'buscar' | 'usar' | 'subir', accion: () => Promise<ResultadoDeFoto | void>) {
    setOcupado(tipo);
    setError(null);
    setListo(null);
    try {
      const resultado = await accion();
      if (resultado) setListo(MENSAJE_DE_FOTO[resultado]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  function elegirArchivo(archivo: File | undefined) {
    if (entrada.current) entrada.current.value = '';
    if (!archivo) return;
    const problema = problemaDeFotoSubida(archivo);
    if (problema) {
      setListo(null);
      setError(problema);
      return;
    }
    void hacer('subir', () => alSubir(archivo));
  }

  return (
    <section aria-label={`Foto para ${nombre}`} className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
      <div className="space-y-1">
        <h4 className="text-sm font-semibold">Este producto no tiene foto</h4>
        <p className="text-xs text-stone-600">Busca una en internet o sube la tuya. Con ella armamos la imagen de catálogo con los colores de tu marca.</p>
      </div>

      <form
        className="space-y-2"
        aria-label={`Buscar fotos de ${nombre} en internet`}
        onSubmit={(e) => { e.preventDefault(); void hacer('buscar', () => alBuscar(consulta)); }}
      >
        <label className="etiqueta" htmlFor={`${id}-consulta`}>Qué buscar</label>
        <input
          id={`${id}-consulta`}
          value={consulta}
          maxLength={CONSULTA_MAXIMA}
          onChange={(e) => setConsulta(e.target.value)}
          placeholder="Por ejemplo: la marca y el modelo"
          className="campo"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Boton type="submit" tamano="sm" cargando={ocupado === 'buscar'} disabled={ocupado !== null || quedan === 0 || !consulta.trim()}>
            Buscar fotos en internet
          </Boton>
          <span className="text-xs text-stone-500">
            {quedan === 0 ? `Ya hiciste las ${TOPE_DE_BUSQUEDAS_DE_FOTOS} búsquedas.` : `Cuesta ${costo}. Quedan ${quedan} de ${TOPE_DE_BUSQUEDAS_DE_FOTOS}.`}
          </span>
        </div>
      </form>

      {encontradas.length > 0 && (
        <ul aria-label={`Fotos encontradas de ${nombre}`} className="grid grid-cols-3 gap-2">
          {encontradas.map((imagen, i) => (
            <li key={imagen.id} className="space-y-1">
              <img
                src={imagen.imagen_url}
                alt={`Foto ${i + 1} encontrada de ${nombre}`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="aspect-square w-full rounded-lg bg-white object-contain ring-1 ring-black/10"
              />
              <p className="truncate text-[11px] text-stone-500" title={imagen.dominio}>{imagen.dominio}</p>
              <Boton
                tamano="sm"
                variante="secundario"
                className="w-full"
                disabled={ocupado !== null}
                onClick={() => void hacer('usar', () => alUsar(imagen.id))}
                aria-label={`Usar la foto ${i + 1} para ${nombre}`}
              >
                Usar
              </Boton>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-3">
        <input
          ref={entrada}
          id={`${id}-archivo`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={`Subir una foto de ${nombre}`}
          onChange={(e) => elegirArchivo(e.target.files?.[0])}
        />
        <Boton tamano="sm" variante="secundario" cargando={ocupado === 'subir'} disabled={ocupado !== null} onClick={() => entrada.current?.click()}>
          Subir mi foto
        </Boton>
        <span className="text-xs text-stone-500">JPG, PNG o WEBP, hasta 10 MB.</span>
      </div>

      {listo && <Aviso tono="exito" role="status">{listo}</Aviso>}
      {error && <Aviso tono="error" role="alert">{error}</Aviso>}
    </section>
  );
}
