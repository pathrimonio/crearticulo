import { useCallback, useEffect, useState } from 'react';
import { AltaNegocio } from './pantallas/AltaNegocio.tsx';
import { Ingreso, NuevaContrasena } from './pantallas/Ingreso.tsx';
import { Panel } from './pantallas/Panel.tsx';
import { elegirServicio } from './servicio/index.ts';
import type { NegocioGuardado } from './servicio/tipos.ts';

type Pantalla =
  | { tipo: 'cargando' }
  | { tipo: 'ingreso' }
  | { tipo: 'nueva_contrasena' }
  | { tipo: 'alta' }
  | { tipo: 'panel'; negocio: NegocioGuardado };

// Un solo servicio por página (fuera del componente, para que el modo estricto de React no cree dos).
const servicio = elegirServicio();

export function App() {
  const [pantalla, setPantalla] = useState<Pantalla>({ tipo: 'cargando' });

  const cargar = useCallback(async () => {
    const correo = await servicio.correoDeSesion();
    // Llegó del enlace para cambiar la contraseña: primero la elige.
    if (servicio.pideNuevaContrasena()) return setPantalla({ tipo: 'nueva_contrasena' });
    if (!correo) return setPantalla({ tipo: 'ingreso' });
    const negocio = await servicio.negocioActual();
    setPantalla(negocio ? { tipo: 'panel', negocio } : { tipo: 'alta' });
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <main className="min-h-screen">
      {servicio.modo === 'demo' && (
        <div className="flex items-center justify-between bg-amber-100 px-4 py-1 text-xs text-amber-900">
          <span>Modo demo: los datos quedan en este navegador y la marca sale de respuestas de ejemplo.</span>
          <button type="button" className="underline" onClick={() => void servicio.salir().then(cargar)}>
            Empezar de nuevo
          </button>
        </div>
      )}
      {pantalla.tipo === 'cargando' && <p className="p-6 text-stone-500">Cargando…</p>}
      {pantalla.tipo === 'ingreso' && <Ingreso servicio={servicio} alEntrar={() => void cargar()} />}
      {pantalla.tipo === 'nueva_contrasena' && <NuevaContrasena servicio={servicio} alTerminar={() => void cargar()} />}
      {pantalla.tipo === 'alta' && <AltaNegocio servicio={servicio} alCrear={(negocio) => setPantalla({ tipo: 'panel', negocio })} />}
      {pantalla.tipo === 'panel' && <Panel servicio={servicio} negocio={pantalla.negocio} />}
    </main>
  );
}
