import { ETAPAS, type Agente, type EstadoCoordinador, type Etapa } from './coordinador.ts';
import type { PasoAgente } from './avance.ts';

/**
 * Lo que ve una persona sin conocimientos técnicos mientras sus agentes
 * trabajan: cinco ayudantes con nombres simples, qué hace cada uno ahora y a
 * quién le pasa su trabajo cuando termina. Agrupa los pasos de los agentes
 * internos (Estratega, Taxónomo, Redactor…) bajo el ayudante que los explica.
 */

export type Ayudante = 'marca' | 'productos' | 'fichas' | 'imagenes' | 'catalogo';

export type EstadoDeAyudante = 'esperando' | 'trabajando' | 'te_espera' | 'listo' | 'fallo';

interface DefinicionDeAyudante {
  id: Ayudante;
  nombre: string;
  agentes: Agente[];
  etapas: Etapa[];
  /** Qué hace mientras trabaja, en una frase. */
  haciendo: string;
  /** Qué deja listo y le pasa al siguiente. */
  entrega: string;
  /** Cuando espera al dueño (solo si el dueño quiere revisar cada paso). */
  esperando_al_dueno: string;
}

export const EQUIPO: DefinicionDeAyudante[] = [
  {
    id: 'marca',
    nombre: 'Diseña tu marca',
    agentes: ['estratega', 'investigador'],
    etapas: ['marca', 'aprobacion_marca'],
    haciendo: 'Elige los colores, las letras y la forma de hablar de tu negocio.',
    entrega: 'tu marca',
    esperando_al_dueno: 'Tu marca está lista para que la veas y la apruebes.',
  },
  {
    id: 'productos',
    nombre: 'Ordena tus productos',
    agentes: ['taxonomo', 'buscador'],
    etapas: ['estructura'],
    haciendo: 'Agrupa lo que vendes en secciones fáciles de recorrer.',
    entrega: 'tus productos ordenados',
    esperando_al_dueno: 'Tus secciones están listas para que las veas.',
  },
  {
    id: 'fichas',
    nombre: 'Escribe tus fichas',
    agentes: ['redactor'],
    etapas: ['fichas'],
    haciendo: 'Escribe una descripción que venda para cada producto.',
    entrega: 'las fichas escritas',
    esperando_al_dueno: 'Tus fichas están listas para que las leas.',
  },
  {
    id: 'imagenes',
    nombre: 'Prepara tus imágenes',
    agentes: ['disenador'],
    etapas: ['imagenes', 'revision_imagenes'],
    haciendo: 'Arma una imagen con tu marca para cada producto.',
    entrega: 'las imágenes',
    esperando_al_dueno: 'Tus imágenes están listas para que las revises.',
  },
  {
    id: 'catalogo',
    nombre: 'Arma tu catálogo',
    agentes: ['maquetador', 'community_manager', 'revisor'],
    etapas: ['exportacion', 'terminada'],
    haciendo: 'Escribe los textos para tus redes y arma el catálogo.',
    entrega: 'tu catálogo',
    esperando_al_dueno: 'Tu catálogo está listo.',
  },
];

export interface MiembroDelEquipo {
  id: Ayudante;
  nombre: string;
  estado: EstadoDeAyudante;
  /** Una frase en palabras simples: qué hace, qué dejó listo o qué falló. */
  texto: string;
  /** Para los que trabajan producto por producto: cuántos van. */
  cuenta: { listos: number; total: number } | null;
}

export interface ResumenDelEquipo {
  titulo: string;
  miembros: MiembroDelEquipo[];
  hayFallo: boolean;
  esperaAlDueno: boolean;
  terminado: boolean;
}

/** De cada agente y producto, solo el paso más reciente: un reintento no cuenta como otro trabajo. */
function ultimosPasos(pasos: PasoAgente[]): PasoAgente[] {
  const ultimos = new Map<string, PasoAgente>();
  for (const paso of [...pasos].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    ultimos.set(`${paso.agente}:${paso.producto_id ?? ''}`, paso);
  }
  return [...ultimos.values()];
}

const sinRemedio = (p: PasoAgente) => p.estado === 'fallo' && p.intentos >= p.max_intentos;

/**
 * @param automatico Si el equipo sigue solo, sin esperar al dueño: entonces
 * una espera breve se muestra como trabajo, no como algo que le toca hacer.
 */
export function resumirEquipo(
  ejecucion: EstadoCoordinador | null,
  pasos: PasoAgente[],
  { automatico = false }: { automatico?: boolean } = {},
): ResumenDelEquipo {
  const ultimos = ultimosPasos(pasos);
  const indice = ejecucion ? ETAPAS.indexOf(ejecucion.etapa) : -1;
  const terminado = ejecucion?.etapa === 'terminada' && ejecucion.estado === 'completada';
  const fallida = ejecucion?.estado === 'fallida';
  const espera = ejecucion?.estado === 'espera_dueno';

  const miembros = EQUIPO.map((def, posicion): MiembroDelEquipo => {
    const propios = ultimos.filter((p) => def.agentes.includes(p.agente));
    const porProducto = propios.filter((p) => p.producto_id);
    const cuenta = porProducto.length > 1
      ? { listos: porProducto.filter((p) => p.estado === 'listo').length, total: porProducto.length }
      : null;
    const conCuenta = (texto: string) => (cuenta ? `${texto} Van ${cuenta.listos} de ${cuenta.total}.` : texto);
    const desde = ETAPAS.indexOf(def.etapas[0]!);
    const hasta = ETAPAS.indexOf(def.etapas[def.etapas.length - 1]!);
    const siguiente = EQUIPO[posicion + 1];
    const anterior = EQUIPO[posicion - 1];

    const fallo = propios.find(sinRemedio);
    if (fallo && (fallida || (indice >= desde && indice <= hasta))) {
      const cuantos = porProducto.filter(sinRemedio).length;
      return {
        id: def.id,
        nombre: def.nombre,
        estado: 'fallo',
        texto: porProducto.length > 1
          ? `No pudo terminar ${cuantos} de ${porProducto.length}. Puedes pedirle que lo intente de nuevo.`
          : 'No pudo terminar. Puedes pedirle que lo intente de nuevo.',
        cuenta,
      };
    }
    const listo = terminado || indice > hasta;
    if (listo) {
      return {
        id: def.id,
        nombre: def.nombre,
        estado: 'listo',
        texto: siguiente ? `Listo. Le pasó ${def.entrega} a «${siguiente.nombre}».` : 'Listo. Tu catálogo quedó armado.',
        cuenta,
      };
    }
    if (ejecucion && indice >= desde) {
      if (espera && !automatico) {
        return { id: def.id, nombre: def.nombre, estado: 'te_espera', texto: def.esperando_al_dueno, cuenta };
      }
      const algoEnMarcha = propios.some((p) => p.estado === 'trabajando' || (p.estado === 'fallo' && !sinRemedio(p)));
      const reintentando = propios.some((p) => p.estado === 'fallo' && !sinRemedio(p));
      return {
        id: def.id,
        nombre: def.nombre,
        estado: 'trabajando',
        texto: espera
          ? 'Revisa su trabajo antes de pasarlo.'
          : reintentando
            ? conCuenta(`${def.haciendo} Tuvo un problema y lo está intentando otra vez.`)
            : algoEnMarcha || propios.length === 0
              ? conCuenta(def.haciendo)
              : conCuenta('Está por empezar.'),
        cuenta,
      };
    }
    return {
      id: def.id,
      nombre: def.nombre,
      estado: 'esperando',
      texto: anterior ? `Empieza cuando «${anterior.nombre}» le pase ${anterior.entrega}.` : 'Empieza en un momento.',
      cuenta: null,
    };
  });

  const hayFallo = fallida || miembros.some((m) => m.estado === 'fallo');
  return {
    titulo: !ejecucion
      ? 'Tu equipo se está preparando'
      : hayFallo
        ? 'Algo no salió bien'
        : terminado
          ? 'Tu catálogo está listo'
          : espera && !automatico
            ? 'Tu equipo te está esperando'
            : 'Tu equipo está trabajando',
    miembros,
    hayFallo,
    esperaAlDueno: espera,
    terminado,
  };
}
