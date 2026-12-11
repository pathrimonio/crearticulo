import { useEffect, useRef, useState } from 'react';
import { FONDOS_DE_RECORTE, NOMBRE_DE_FONDO, type FondoDeRecorte, type Marca } from '@crearticulo/agents';
import { disenoDeRecorte } from '@crearticulo/templates';
import { recortarProducto, type AvanceDelRecorte, type MetodoDeRecorte } from '../recorte/recortar.ts';
import type { CambioDeRecorte, PiezaGuardada } from '../servicio/tipos.ts';
import { Aviso, BarraDeAvance, Boton } from './ui.tsx';

/** Lo que la tarjeta muestra mientras el dueño prueba fondos, antes de guardar. */
export interface VistaDeRecorte {
  url: string;
  fondo: FondoDeRecorte;
}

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
    alVerPrevia(fase.tipo === 'eligiendo' ? { url: fase.url, fondo } : null);
  }, [fase, fondo, alVerPrevia]);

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
    const sinCambios = fase.png === null && guardado?.fondo === fondo;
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
                onClick={() => setFondo(opcion)}
                className={`flex flex-col items-center gap-1 rounded-lg p-1 text-[0.7rem] font-medium transition ${elegido ? 'bg-white text-stone-900 shadow ring-2 ring-stone-900' : 'text-stone-600 hover:bg-white'}`}
              >
                <span aria-hidden="true" className="block aspect-square w-full rounded-md ring-1 ring-black/10" style={{ background: diseno.css }} />
                {NOMBRE_DE_FONDO[opcion]}
              </button>
            );
          })}
        </div>
        {fase.aviso && <Aviso tono="atencion">{fase.aviso}</Aviso>}
        <div className="flex flex-wrap gap-2">
          <Boton
            tamano="sm"
            cargando={ocupado}
            disabled={sinCambios}
            onClick={() => void guardar(fase.png ? { png: fase.png, metodo: fase.metodo, fondo } : { fondo })}
          >
            Guardar este fondo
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
              Cambiar fondo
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
