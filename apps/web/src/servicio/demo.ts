import {
  AltaNegocio,
  clienteGrabado,
  construirEntradaEstratega,
  edicionManualDisponible,
  proponerMarca,
  transicion,
  versionSiguiente,
  type Agente,
  type EstadoCoordinador,
  type Evento,
  type Marca,
  type PasoAgente,
  type PropuestaMarca,
} from '@crearticulo/agents';
import v1 from '../../../../fixtures/demo/respuestas/estratega-v1.json';
import v2 from '../../../../fixtures/demo/respuestas/estratega-v2.json';
import v3 from '../../../../fixtures/demo/respuestas/estratega-v3.json';
import type { FotosPorProducto, NegocioGuardado, Servicio, Situacion } from './tipos.ts';

/**
 * Modo demo: todo vive en el navegador (localStorage) y el Estratega responde
 * con las respuestas de ejemplo de fixtures/demo. Usa la misma máquina de
 * estados del coordinador que el servidor, así la demo se comporta igual.
 *
 * Opciones por la dirección: ?velocidad=rapida (para las pruebas),
 * ?simular_fallo=1 (el primer intento del Estratega falla y se reintenta) y
 * ?simular_fallo=siempre (todos los intentos fallan).
 */

const CLAVE = 'crearticulo:demo';
type SimularFallo = 'no' | 'una_vez' | 'siempre';
const RESPUESTAS = [v1, v2, v3].map((r) => JSON.stringify(r));

interface EstadoDemo {
  alta: AltaNegocio | null;
  negocio: NegocioGuardado | null;
  ejecucion: EstadoCoordinador | null;
  pasos: PasoAgente[];
  marcas: Marca[];
  aprobaciones: { entidad_id: string; decision: string; comentario: string | null; created_at: string }[];
  fallos_simulados: number;
}

const vacio = (): EstadoDemo => ({
  alta: null, negocio: null, ejecucion: null, pasos: [], marcas: [], aprobaciones: [], fallos_simulados: 0,
});

function opciones() {
  const parametros = new URLSearchParams(globalThis.location?.search ?? '');
  return {
    pausa: parametros.get('velocidad') === 'rapida' ? 40 : 700,
    simularFallo: (parametros.get('simular_fallo') === 'siempre'
      ? 'siempre'
      : parametros.get('simular_fallo') === '1' ? 'una_vez' : 'no') as SimularFallo,
  };
}

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));
const ahora = () => new Date().toISOString();
const nuevoId = () => crypto.randomUUID();

export function crearServicioDemo(
  almacen: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage,
  ajustes: { pausa: number; simularFallo: SimularFallo } = opciones(),
): Servicio {
  let estado: EstadoDemo = (() => {
    try {
      return { ...vacio(), ...JSON.parse(almacen.getItem(CLAVE) ?? '{}') } as EstadoDemo;
    } catch {
      return vacio();
    }
  })();
  const oyentes = new Set<(s: Situacion) => void>();
  const { pausa, simularFallo } = ajustes;
  const enCurso = new Set<string>();

  function emitir() {
    almacen.setItem(CLAVE, JSON.stringify({
      ...estado,
      // Las fotos son direcciones temporales del navegador: no sobreviven a una recarga.
      negocio: estado.negocio && {
        ...estado.negocio,
        productos: estado.negocio.productos.map((p) => ({ ...p, foto_url: null })),
      },
    }));
    const situacion: Situacion = {
      ejecucion: estado.ejecucion && { ...estado.ejecucion },
      pasos: estado.pasos.map((p) => ({ ...p })),
      marcas: estado.marcas.map((m) => ({ ...m })),
    };
    for (const oyente of oyentes) oyente(situacion);
  }

  function aplicar(evento: Evento) {
    const vivo = estado.ejecucion && ['activa', 'espera_dueno'].includes(estado.ejecucion.estado) ? estado.ejecucion : null;
    const { estado: nuevo, acciones } = transicion(evento.tipo === 'iniciar' ? vivo : estado.ejecucion, evento);
    estado.ejecucion = nuevo;
    for (const accion of acciones) {
      if (accion.tipo === 'encolar') {
        const paso: PasoAgente = {
          id: nuevoId(), agente: accion.agente, estado: 'en_cola', intentos: 0, max_intentos: 3, created_at: ahora(),
        };
        estado.pasos.push(paso);
        if (accion.agente === 'estratega') void correrEstratega(paso.id);
      } else if (accion.tipo === 'reintentar') {
        for (const paso of estado.pasos) {
          if (paso.agente === accion.agente && paso.estado === 'fallo') {
            paso.estado = 'en_cola';
            // Se lanza en el siguiente turno, cuando el intento fallido ya terminó.
            setTimeout(() => void correrEstratega(paso.id), 0);
          }
        }
      }
    }
    emitir();
  }

  function actualizarPaso(id: string, cambios: Partial<PasoAgente>) {
    const paso = estado.pasos.find((p) => p.id === id);
    if (paso) Object.assign(paso, cambios);
    emitir();
    return paso;
  }

  async function correrEstratega(pasoId: string) {
    if (enCurso.has(pasoId)) return;
    enCurso.add(pasoId);
    try {
      await pasoDelEstratega(pasoId);
    } finally {
      enCurso.delete(pasoId);
    }
  }

  async function pasoDelEstratega(pasoId: string) {
    await esperar(pausa);
    const paso = actualizarPaso(pasoId, { estado: 'trabajando' });
    if (!paso || !estado.alta) return;
    paso.intentos += 1;
    emitir();
    await esperar(pausa * 2);

    if (simularFallo === 'siempre' || (simularFallo === 'una_vez' && estado.fallos_simulados === 0)) {
      estado.fallos_simulados += 1;
      actualizarPaso(pasoId, { estado: 'fallo', error: 'el servicio no respondió a tiempo' });
      aplicar({ tipo: 'paso_fallo', agente: 'estratega', intentos: paso.intentos, max_intentos: paso.max_intentos, error: paso.error ?? undefined });
      return;
    }

    const delAgente = estado.marcas.filter((m) => m.origen === 'agente').length;
    const respuesta = RESPUESTAS[Math.min(delAgente, RESPUESTAS.length - 1)]!;
    const entrada = construirEntradaEstratega(estado.alta.negocio, estado.alta.productos, estado.marcas);
    const { propuesta } = await proponerMarca(entrada, clienteGrabado([respuesta]));
    agregarMarca(propuesta, 'agente');
    actualizarPaso(pasoId, { estado: 'listo', error: null });
    aplicar({ tipo: 'paso_listo', agente: 'estratega' as Agente });
  }

  // Si la página se recargó a mitad de un paso, se retoma.
  for (const paso of estado.pasos) {
    if (paso.agente === 'estratega' && (paso.estado === 'en_cola' || paso.estado === 'trabajando')) {
      paso.estado = 'en_cola';
      void correrEstratega(paso.id);
    }
  }

  function agregarMarca(propuesta: PropuestaMarca, origen: Marca['origen']): Marca {
    for (const m of estado.marcas) if (m.estado === 'propuesta') m.estado = 'rechazada';
    const marca: Marca = {
      ...propuesta,
      id: nuevoId(),
      negocio_id: estado.negocio!.id,
      version: versionSiguiente(estado.marcas),
      estado: 'propuesta',
      feedback: null,
      origen,
      created_at: ahora(),
    };
    estado.marcas.push(marca);
    return marca;
  }

  function registrar(entidadId: string, decision: string, comentario: string | null = null) {
    estado.aprobaciones.push({ entidad_id: entidadId, decision, comentario, created_at: ahora() });
  }

  function propuestaPendiente(marcaId: string): Marca {
    const marca = estado.marcas.find((m) => m.id === marcaId);
    if (!marca) throw new Error('No encontré esa marca');
    if (marca.estado !== 'propuesta') throw new Error(`Esa versión ya está ${marca.estado}`);
    return marca;
  }

  return {
    modo: 'demo',
    async correoDeSesion() {
      return 'demo';
    },
    async enviarEnlace() {},
    async salir() {
      estado = vacio();
      almacen.removeItem(CLAVE);
      emitir();
    },
    async negocioActual() {
      return estado.negocio;
    },
    async crearNegocio(alta: AltaNegocio, fotos: FotosPorProducto, logo?: File | null) {
      const datos = AltaNegocio.parse(alta);
      if (logo) {
        datos.negocio.branding_previo = { colores: [], tipografias: [], ...datos.negocio.branding_previo, logo_ruta: `demo/branding/${logo.name}` };
      }
      estado = vacio();
      estado.alta = datos;
      estado.negocio = {
        id: nuevoId(),
        nombre: datos.negocio.nombre,
        frase: datos.negocio.frase,
        rubro: datos.negocio.rubro,
        moneda: datos.negocio.moneda,
        productos: datos.productos.map((p, i) => {
          const foto = fotos[i]?.[0];
          return {
            id: nuevoId(),
            tipo: p.tipo,
            nombre: p.nombre,
            precio: p.precio ?? null,
            foto_url: foto && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(foto) : null,
          };
        }),
      };
      aplicar({ tipo: 'iniciar' });
      return estado.negocio;
    },
    observar(_negocioId, alCambiar) {
      oyentes.add(alCambiar);
      alCambiar({ ejecucion: estado.ejecucion, pasos: [...estado.pasos], marcas: [...estado.marcas] });
      return () => oyentes.delete(alCambiar);
    },
    async reintentar() {
      aplicar({ tipo: 'iniciar' });
    },
    async aprobarMarca(_negocioId, marcaId) {
      const marca = propuestaPendiente(marcaId);
      transicion(estado.ejecucion, { tipo: 'marca_aprobada' });
      registrar(marca.id, 'aprobada');
      marca.estado = 'aprobada';
      aplicar({ tipo: 'marca_aprobada' });
    },
    async rechazarMarca(_negocioId, marcaId, comentario) {
      const marca = propuestaPendiente(marcaId);
      transicion(estado.ejecucion, { tipo: 'marca_rechazada', comentario });
      registrar(marca.id, 'rechazada', comentario.trim());
      marca.estado = 'rechazada';
      marca.feedback = comentario.trim();
      aplicar({ tipo: 'marca_rechazada', comentario });
    },
    async pedirOtraPropuesta() {
      transicion(estado.ejecucion, { tipo: 'pedir_otra_propuesta' });
      for (const m of estado.marcas) if (m.estado === 'propuesta') m.estado = 'rechazada';
      aplicar({ tipo: 'pedir_otra_propuesta' });
    },
    async guardarMarcaManual(_negocioId, propuesta) {
      if (!estado.ejecucion || !edicionManualDisponible(estado.ejecucion)) {
        throw new Error('La edición a mano se ofrece después de 3 rechazos');
      }
      transicion(estado.ejecucion, { tipo: 'marca_manual' });
      const marca = agregarMarca(propuesta, 'manual');
      registrar(marca.id, 'editada');
      aplicar({ tipo: 'marca_manual' });
    },
  };
}
