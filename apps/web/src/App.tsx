import { useCallback, useEffect, useState } from 'react';
import { MaquetaDelPanel } from './componentes/MaquetaDelPanel.tsx';
import { Aviso, Boton, MarcaCrearticulo } from './componentes/ui.tsx';
import { AltaNegocio } from './pantallas/AltaNegocio.tsx';
import { Encargo } from './pantallas/Encargo.tsx';
import { Ingreso, NuevaContrasena } from './pantallas/Ingreso.tsx';
import { Panel } from './pantallas/Panel.tsx';
import { elegirServicio } from './servicio/index.ts';
import type { NegocioGuardado } from './servicio/tipos.ts';

type Pantalla =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'ingreso' }
  | { tipo: 'nueva_contrasena' }
  | { tipo: 'alta'; correo: string }
  | { tipo: 'panel'; negocio: NegocioGuardado; correo: string };

// Un solo servicio por página (fuera del componente, para que el modo estricto de React no cree dos).
const servicio = elegirServicio();

/** La barra de arriba cuando hay sesión: la marca de la aplicación, el correo y la salida. */
function BarraDeCuenta({ correo, alSalir }: { correo: string; alSalir: () => void }) {
  const [saliendo, setSaliendo] = useState(false);
  return (
    <div className="border-b border-stone-200 bg-white">
      <div className="flex w-full items-center justify-between gap-3 py-2.5 px-4 sm:px-6 lg:px-10 2xl:px-14">
        <MarcaCrearticulo />
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden truncate text-sm text-stone-600 sm:inline" title={correo}>{correo}</span>
          <Boton
            variante="secundario"
            tamano="sm"
            cargando={saliendo}
            onClick={() => {
              setSaliendo(true);
              alSalir();
            }}
          >
            Salir
          </Boton>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>({ tipo: 'cargando' });
  // Se empieza con una sola instrucción al Jefe de equipo; el formulario queda para quien lo prefiera.
  const [conFormulario, setConFormulario] = useState(() => {
    try { return localStorage.getItem('crearticulo:entrada') === 'formulario'; } catch { return false; }
  });

  const cargar = useCallback(async () => {
    try {
      const correo = await servicio.correoDeSesion();
      // Llegó del enlace para cambiar la contraseña: primero la elige.
      if (servicio.pideNuevaContrasena()) return setPantalla({ tipo: 'nueva_contrasena' });
      if (!correo) return setPantalla({ tipo: 'ingreso' });
      const negocio = await servicio.negocioActual();
      setPantalla(negocio ? { tipo: 'panel', negocio, correo } : { tipo: 'alta', correo });
    } catch (e) {
      setPantalla({ tipo: 'error', mensaje: (e as Error).message || 'No pudimos conectarnos.' });
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const salir = () => void servicio.salir().finally(() => {
    setPantalla({ tipo: 'cargando' });
    void cargar();
  });

  return (
    <div className="min-h-screen">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:shadow-lg">
        Saltar al contenido
      </a>
      {servicio.modo === 'demo' && (
        <div className="flex items-center justify-between gap-3 bg-amber-100 px-4 py-1.5 text-xs text-amber-950">
          <span>Modo demo: los datos quedan en este navegador y la marca sale de respuestas de ejemplo.</span>
          <button type="button" className="shrink-0 font-semibold underline" onClick={() => void servicio.salir().then(cargar)}>
            Empezar de nuevo
          </button>
        </div>
      )}
      {(pantalla.tipo === 'alta' || pantalla.tipo === 'panel') && servicio.modo !== 'demo' && (
        <BarraDeCuenta correo={pantalla.correo} alSalir={salir} />
      )}
      <main id="contenido" tabIndex={-1} className="outline-none">
        {/* Cada pantalla nueva entra con un fundido corto. La maqueta y el panel no: el panel se encarga de pasar de una al otro sin salto. */}
        <div key={pantalla.tipo} className={pantalla.tipo === 'cargando' || pantalla.tipo === 'panel' ? '' : 'animate-entrar'}>
        {pantalla.tipo === 'cargando' && <MaquetaDelPanel conBarra={servicio.modo !== 'demo'} />}
        {pantalla.tipo === 'error' && (
          <div className="mx-auto max-w-md space-y-4 px-4 py-24">
            <MarcaCrearticulo />
            <Aviso tono="error" role="alert" titulo="No pudimos abrir tu espacio">
              {pantalla.mensaje} Revisa tu conexión e intenta de nuevo.
            </Aviso>
            <Boton onClick={() => {
              setPantalla({ tipo: 'cargando' });
              void cargar();
            }}>
              Intentar de nuevo
            </Boton>
          </div>
        )}
        {pantalla.tipo === 'ingreso' && <Ingreso servicio={servicio} alEntrar={() => void cargar()} />}
        {pantalla.tipo === 'nueva_contrasena' && <NuevaContrasena servicio={servicio} alTerminar={() => void cargar()} />}
        {pantalla.tipo === 'alta' && !conFormulario && (
          <Encargo
            servicio={servicio}
            alCrear={(negocio) => setPantalla({ tipo: 'panel', negocio, correo: pantalla.correo })}
            alUsarFormulario={() => setConFormulario(true)}
          />
        )}
        {pantalla.tipo === 'alta' && conFormulario && (
          <AltaNegocio servicio={servicio} alCrear={(negocio) => setPantalla({ tipo: 'panel', negocio, correo: pantalla.correo })} />
        )}
        {pantalla.tipo === 'panel' && <Panel servicio={servicio} negocio={pantalla.negocio} />}
        </div>
      </main>
    </div>
  );
}
