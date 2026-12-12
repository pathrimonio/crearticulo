import { useCallback, useEffect, useRef, useState } from 'react';
import {
  acotarPosicionDeRecorte,
  DESPLAZAMIENTO_MAXIMO_DEL_RECORTE,
  ESCALA_MAXIMA_DEL_RECORTE,
  ESCALA_MINIMA_DEL_RECORTE,
  FONDOS_DE_RECORTE,
  mismaPosicionDeRecorte,
  NOMBRE_DE_FONDO,
  POSICION_INICIAL_DEL_RECORTE,
  type FondoDeRecorte,
  type Marca,
  type PosicionDeRecorte,
} from '@crearticulo/agents';
import { disenoDeRecorte } from '@crearticulo/templates';
import { recortarProducto, type AvanceDelRecorte, type MetodoDeRecorte } from '../recorte/recortar.ts';
import type { CambioDeRecorte, PiezaGuardada } from '../servicio/tipos.ts';
import { Aviso, BarraDeAvance, Boton } from './ui.tsx';
import { anotar, deshacer, historialVacio, rehacer, type Historial } from './historial.ts';

/** Lo que la tarjeta muestra mientras el dueño prueba fondos, antes de guardar. */
export interface VistaDeRecorte {
  url: string;
  fondo: FondoDeRecorte;
  posicion: PosicionDeRecorte;
  /** Corre el producto en fracciones de su cuadro, al arrastrarlo en la imagen grande. */
  alMover: (dx: number, dy: number) => void;
  /** Deshacer y rehacer los ajustes que todavía no se guardaron. */
  historial: { puedeDeshacer: boolean; puedeRehacer: boolean; deshacer: () => void; rehacer: () => void };
}

/** El fondo y la posición que se están probando: lo que se deshace mientras se ajusta. */
interface Ajuste {
  fondo: FondoDeRecorte;
  posicion: PosicionDeRecorte;
}

/** Arrastrar o deslizar el tamaño manda muchos cambios seguidos: cuentan como uno si llegan con menos de esto entre sí. */
const JUNTAR_CAMBIOS_MS = 600;

/** Cuánto corre el producto cada flecha de los botones: un vigésimo de su cuadro. */
const PASO = 0.05;

type Fase =
  | { tipo: 'cerrado' }
  | { tipo: 'recortando'; avance: AvanceDelRecorte }
  | { tipo: 'eligiendo'; png: Blob | null; metodo: MetodoDeRecorte; url: string; aviso?: string };

/**
 * Recorta el producto de la foto del dueño en su propio navegador, sin
 * servicios pagados, y lo pone sobre un fondo hecho con los colores de su
 * marca. El dueño prueba los fondos, guarda el que le gusta o lo quita.
 */
export function RecorteDePieza({ pieza, fotoUrl, marca, metodo, nombre, alGuardar, alVerPrevia }: {
  pieza: PiezaGuardada;
  fotoUrl: string;
  marca: Pick<Marca, 'paleta'>;
  metodo: MetodoDeRecorte;
  nombre: string;
  alGuardar: (cambio: CambioDeRecorte) => Promise<void>;
  alVerPrevia: (vista: VistaDeRecorte | null) => void;
}) {
  const guardado = pieza.composicion.recorte ?? null;
  const [fase, setFase] = useState<Fase>({ tipo: 'cerrado' });
  const [fondo, setFondo] = useState<FondoDeRecorte>(guardado?.fondo ?? 'estudio');
  const [posicion, setPosicion] = useState<PosicionDeRecorte>(guardado?.posicion ?? POSICION_INICIAL_DEL_RECORTE);
  const [ajustes, setAjustes] = useState<Historial<Ajuste>>(historialVacio);
  const ajusteActual = useRef<Ajuste>({ fondo, posicion });
  useEffect(() => { ajusteActual.current = { fondo, posicion }; }, [fondo, posicion]);
  const ultimoAjuste = useRef<{ tipo: string; cuando: number } | null>(null);
  /** Antes de cada ajuste, guarda cómo estaba para poder deshacerlo. */
  const anotarAjuste = useCallback((tipo: 'fondo' | 'mover' | 'tamano' | 'centrar') => {
    const ahora = Date.now();
    const ultimo = ultimoAjuste.current;
    ultimoAjuste.current = { tipo, cuando: ahora };
    if ((tipo === 'mover' || tipo === 'tamano') && ultimo?.tipo === tipo && ahora - ultimo.cuando < JUNTAR_CAMBIOS_MS) return;
    const antes = ajusteActual.current;
    setAjustes((h) => anotar(h, antes));
  }, []);
  const mover = useCallback((dx: number, dy: number) => {
    anotarAjuste('mover');
    setPosicion((p) => acotarPosicionDeRecorte({ ...p, x: p.x + dx, y: p.y + dy }));
  }, [anotarAjuste]);
  const ajustar = (cambio: Partial<PosicionDeRecorte>) => {
    anotarAjuste('tamano');
    setPosicion((p) => acotarPosicionDeRecorte({ ...p, ...cambio }));
  };
  const irAlAjuste = useCallback((direccion: 'deshacer' | 'rehacer') => {
    const paso = (direccion === 'deshacer' ? deshacer : rehacer)(ajustes, ajusteActual.current);
    if (!paso) return;
    ultimoAjuste.current = null;
    ajusteActual.current = paso.valor;
    setAjustes(paso.historial);
    setFondo(paso.valor.fondo);
    setPosicion(paso.valor.posicion);
  }, [ajustes]);
  function empezarAjustes() {
    ultimoAjuste.current = null;
    setAjustes(historialVacio());
  }
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urlTemporal = useRef<string | null>(null);

  function soltarUrlTemporal() {
    if (urlTemporal.current) URL.revokeObjectURL(urlTemporal.current);
    urlTemporal.current = null;
  }
  useEffect(() => soltarUrlTemporal, []);

  // La tarjeta muestra en grande el fondo que se está probando.
  useEffect(() => {
    alVerPrevia(fase.tipo === 'eligiendo'
      ? {
        url: fase.url, fondo, posicion, alMover: mover,
        historial: {
          puedeDeshacer: ajustes.pasado.length > 0,
          puedeRehacer: ajustes.futuro.length > 0,
          deshacer: () => irAlAjuste('deshacer'),
          rehacer: () => irAlAjuste('rehacer'),
        },
      }
      : null);
  }, [fase, fondo, posicion, mover, ajustes, irAlAjuste, alVerPrevia]);

  async function recortar() {
    setError(null);
    setFase({ tipo: 'recortando', avance: { progreso: null, texto: 'Preparando el recorte…' } });
    try {
      const resultado = await recortarProducto(fotoUrl, {
        metodo,
        alAvanzar: (avance) => setFase((f) => (f.tipo === 'recortando' ? { tipo: 'recortando', avance } : f)),
      });
      soltarUrlTemporal();
      urlTemporal.current = URL.createObjectURL(resultado.png);
      setPosicion(POSICION_INICIAL_DEL_RECORTE);
      empezarAjustes();
      setFase({ tipo: 'eligiendo', png: resultado.png, metodo: resultado.metodo, url: urlTemporal.current, aviso: resultado.aviso });
    } catch (e) {
      setFase({ tipo: 'cerrado' });
      setError((e as Error).message || 'No pudimos recortar esta foto. Prueba con otra donde el producto se distinga del fondo.');
    }
  }

  function cambiarFondo() {
    if (!pieza.recorte_url || !guardado) return;
    setError(null);
    setFondo(guardado.fondo);
    setPosicion(guardado.posicion ?? POSICION_INICIAL_DEL_RECORTE);
    empezarAjustes();
    setFase({ tipo: 'eligiendo', png: null, metodo: guardado.metodo, url: pieza.recorte_url });
  }

  async function guardar(cambio: CambioDeRecorte) {
    setOcupado(true);
    setError(null);
    try {
      await alGuardar(cambio);
      soltarUrlTemporal();
      setFase({ tipo: 'cerrado' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  if (fase.tipo === 'recortando') {
    return (
      <div className="space-y-2 rounded-xl bg-stone-50 p-3 text-stone-900 ring-1 ring-stone-200">
        <p className="text-sm font-medium" aria-live="polite">{fase.avance.texto}</p>
        <BarraDeAvance valor={fase.avance.progreso} etiqueta={`Recortando ${nombre}`} />
        <p className="text-xs text-stone-500">Se hace en tu navegador: tu foto no sale de aquí hasta que guardes.</p>
      </div>
    );
  }

  if (fase.tipo === 'eligiendo') {
    const sinCambios = fase.png === null && guardado?.fondo === fondo && mismaPosicionDeRecorte(guardado?.posicion, posicion);
    const porcentaje = Math.round(posicion.escala * 100);
    return (
      <div className="space-y-3 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
        <p className="text-sm font-semibold">Elige el fondo de tu marca</p>
        <div role="radiogroup" aria-label={`Fondo de marca para ${nombre}`} className="grid grid-cols-4 gap-2">
          {FONDOS_DE_RECORTE.map((opcion) => {
            const diseno = disenoDeRecorte(opcion, marca);
            const elegido = opcion === fondo;
            return (
              <button
                key={opcion}
                type="button"
                role="radio"
                aria-checked={elegido}
                onClick={() => { if (opcion !== fondo) { anotarAjuste('fondo'); setFondo(opcion); } }}
                className={`flex flex-col items-center gap-1 rounded-lg p-1 text-[0.7rem] font-medium transition ${elegido ? 'bg-white text-stone-900 shadow ring-2 ring-stone-900' : 'text-stone-600 hover:bg-white'}`}
              >
                <span aria-hidden="true" className="block aspect-square w-full rounded-md ring-1 ring-black/10" style={{ background: diseno.css }} />
                {NOMBRE_DE_FONDO[opcion]}
              </button>
            );
          })}
        </div>
        <fieldset className="space-y-2 border-t border-stone-200 pt-3">
          <legend className="text-sm font-semibold">Posición y tamaño</legend>
          <p className="text-xs text-stone-500">Arrastra el producto en la imagen o usa estos controles.</p>
          <label className="flex items-center gap-3 text-sm">
            <span className="w-16 shrink-0">Tamaño</span>
            <input
              type="range"
              className="min-w-0 flex-1"
              min={ESCALA_MINIMA_DEL_RECORTE * 100}
              max={ESCALA_MAXIMA_DEL_RECORTE * 100}
              step={5}
              value={porcentaje}
              aria-valuetext={`${porcentaje} %`}
              onChange={(e) => ajustar({ escala: Number(e.target.value) / 100 })}
            />
            <span className="w-12 shrink-0 text-right tabular-nums text-stone-600" aria-hidden="true">{porcentaje} %</span>
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-sm">Mover</span>
            {([
              ['Mover a la izquierda', '←', -PASO, 0],
              ['Mover a la derecha', '→', PASO, 0],
              ['Mover arriba', '↑', 0, -PASO],
              ['Mover abajo', '↓', 0, PASO],
            ] as const).map(([nombre, flecha, dx, dy]) => (
              <button
                key={nombre}
                type="button"
                aria-label={nombre}
                onClick={() => mover(dx, dy)}
                disabled={
                  (dx < 0 && posicion.x <= -DESPLAZAMIENTO_MAXIMO_DEL_RECORTE)
                  || (dx > 0 && posicion.x >= DESPLAZAMIENTO_MAXIMO_DEL_RECORTE)
                  || (dy < 0 && posicion.y <= -DESPLAZAMIENTO_MAXIMO_DEL_RECORTE)
                  || (dy > 0 && posicion.y >= DESPLAZAMIENTO_MAXIMO_DEL_RECORTE)
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white text-base ring-1 ring-stone-300 hover:ring-stone-500 disabled:opacity-40"
              >
                <span aria-hidden="true">{flecha}</span>
              </button>
            ))}
            <Boton
              tamano="sm"
              variante="fantasma"
              disabled={mismaPosicionDeRecorte(posicion, POSICION_INICIAL_DEL_RECORTE)}
              onClick={() => { anotarAjuste('centrar'); setPosicion(POSICION_INICIAL_DEL_RECORTE); }}
            >
              Centrar
            </Boton>
          </div>
        </fieldset>
        {fase.aviso && <Aviso tono="atencion">{fase.aviso}</Aviso>}
        <div className="flex flex-wrap gap-2">
          <Boton
            tamano="sm"
            cargando={ocupado}
            disabled={sinCambios}
            onClick={() => void guardar(fase.png ? { png: fase.png, metodo: fase.metodo, fondo, posicion } : { fondo, posicion })}
          >
            Guardar
          </Boton>
          <Boton tamano="sm" variante="fantasma" disabled={ocupado} onClick={() => { soltarUrlTemporal(); setFase({ tipo: 'cerrado' }); }}>
            Cancelar
          </Boton>
        </div>
        {error && <Aviso tono="error" role="alert">{error}</Aviso>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {guardado && pieza.recorte_url ? (
          <>
            <Boton tamano="sm" variante="secundario" onClick={cambiarFondo} icono={<span aria-hidden="true">◐</span>}>
              Ajustar fondo y tamaño
            </Boton>
            <Boton tamano="sm" variante="fantasma" cargando={ocupado} onClick={() => void guardar(null)}>
              Quitar recorte
            </Boton>
          </>
        ) : (
          <Boton tamano="sm" variante="secundario" onClick={() => void recortar()} icono={<span aria-hidden="true">✂</span>}>
            Recortar y poner fondo de marca
          </Boton>
        )}
      </div>
      {error && <Aviso tono="error" role="alert">{error}</Aviso>}
    </div>
  );
}
