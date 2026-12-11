import type { Agente, EstadoCoordinador, Etapa } from './coordinador.ts';

/**
 * US-CRE-12: lo que ve el dueño mientras los agentes trabajan. Convierte las
 * filas de pasos_agente en frases cortas, por agente y por producto.
 */

export type EstadoPaso = 'en_cola' | 'trabajando' | 'listo' | 'fallo';

export interface PasoAgente {
  id: string;
  agente: Agente;
  producto_id?: string | null;
  estado: EstadoPaso;
  intentos: number;
  max_intentos: number;
  error?: string | null;
  created_at: string;
}

export const NOMBRE_DE_AGENTE: Record<Agente, string> = {
  estratega: 'Estratega de marca',
  taxonomo: 'Taxónomo',
  redactor: 'Redactor de fichas',
  investigador: 'Investigador de diseño',
  disenador: 'Diseñador de imagen',
  maquetador: 'Maquetador',
  community_manager: 'Community manager',
  revisor: 'Revisor de calidad',
  buscador: 'Buscador de productos',
};

const TAREA_DE_AGENTE: Record<Agente, string> = {
  estratega: 'arma tu paleta, tipografías y tono',
  taxonomo: 'ordena tus productos en secciones',
  redactor: 'escribe la ficha de cada producto',
  investigador: 'busca referencias de diseño',
  disenador: 'prepara las imágenes de cada producto',
  maquetador: 'escribe los textos para redes de tu catálogo',
  community_manager: 'prepara tus publicaciones',
  revisor: 'revisa que todo sea coherente',
  buscador: 'busca fotos y datos de tus productos de marca',
};

export const NOMBRE_DE_ETAPA: Record<Etapa, string> = {
  marca: 'Creando tu marca',
  aprobacion_marca: 'Tu marca espera tu visto bueno',
  estructura: 'Ordenando tu catálogo',
  fichas: 'Escribiendo las fichas',
  imagenes: 'Preparando las imágenes',
  revision_imagenes: 'Las imágenes esperan tu revisión',
  exportacion: 'Armando tus descargas',
  terminada: 'Tu catálogo está listo',
};

export interface LineaDeAvance {
  id: string;
  agente: Agente;
  nombre: string;
  producto_id: string | null;
  estado: EstadoPaso;
  texto: string;
}

export function lineaDeAvance(paso: PasoAgente): LineaDeAvance {
  const nombre = NOMBRE_DE_AGENTE[paso.agente];
  let texto: string;
  switch (paso.estado) {
    case 'en_cola':
      texto = `${nombre}: en cola`;
      break;
    case 'trabajando':
      texto = paso.intentos > 1
        ? `${nombre} ${TAREA_DE_AGENTE[paso.agente]} (intento ${paso.intentos} de ${paso.max_intentos})`
        : `${nombre} ${TAREA_DE_AGENTE[paso.agente]}`;
      break;
    case 'listo':
      texto = `${nombre}: listo`;
      break;
    case 'fallo':
      texto = paso.intentos < paso.max_intentos
        ? `${nombre}: falló, se va a reintentar`
        : `${nombre}: no pudo terminar${paso.error ? ` (${paso.error})` : ''}`;
      break;
  }
  return { id: paso.id, agente: paso.agente, nombre, producto_id: paso.producto_id ?? null, estado: paso.estado, texto };
}

/**
 * Los agentes que trabajan producto por producto (el Redactor, el Diseñador)
 * se resumen en una sola línea con la cuenta, para no listar 50 filas.
 */
function resumirPorProducto(pasos: PasoAgente[]): LineaDeAvance[] {
  const porAgente = new Map<Agente, PasoAgente[]>();
  for (const paso of pasos) porAgente.set(paso.agente, [...(porAgente.get(paso.agente) ?? []), paso]);
  return [...porAgente.entries()].map(([agente, todos]) => {
    // Si el dueño pidió rehacer un producto, cuenta solo su paso más reciente.
    const ultimo = new Map<string, PasoAgente>();
    for (const paso of todos) {
      const actual = ultimo.get(paso.producto_id ?? paso.id);
      if (!actual || Date.parse(paso.created_at) >= Date.parse(actual.created_at)) ultimo.set(paso.producto_id ?? paso.id, paso);
    }
    const delAgente = [...ultimo.values()];
    const nombre = NOMBRE_DE_AGENTE[agente];
    const total = delAgente.length;
    const listos = delAgente.filter((p) => p.estado === 'listo').length;
    const sinRemedio = delAgente.filter((p) => p.estado === 'fallo' && p.intentos >= p.max_intentos);
    const reintentando = delAgente.filter((p) => p.estado === 'fallo' && p.intentos < p.max_intentos).length;
    const enMarcha = delAgente.some((p) => p.estado === 'trabajando');
    const estado: EstadoPaso = sinRemedio.length > 0
      ? 'fallo'
      : listos === total ? 'listo' : enMarcha || reintentando > 0 ? 'trabajando' : 'en_cola';
    const cuenta = `${listos} de ${total} listos`;
    let texto: string;
    if (sinRemedio.length > 0) {
      const motivo = sinRemedio[0]!.error;
      texto = `${nombre}: no pudo terminar ${sinRemedio.length} de ${total}${motivo ? ` (${motivo})` : ''}`;
    } else if (estado === 'listo') {
      texto = `${nombre}: listo (${total} de ${total})`;
    } else if (estado === 'en_cola') {
      texto = `${nombre}: en cola (${cuenta})`;
    } else {
      texto = `${nombre} ${TAREA_DE_AGENTE[agente]} (${cuenta})`;
    }
    return { id: `${agente}:productos`, agente, nombre, producto_id: null, estado, texto };
  });
}

export interface ResumenDeAvance {
  titulo: string;
  lineas: LineaDeAvance[];
  hayFallo: boolean;
  esperaAlDueno: boolean;
}

/**
 * Resumen para la pantalla de avance. De cada agente y producto se muestra solo
 * el paso más reciente, así un reintento no aparece como una línea más.
 */
export function resumirAvance(ejecucion: EstadoCoordinador | null, pasos: PasoAgente[]): ResumenDeAvance {
  const ultimos = new Map<string, PasoAgente>();
  for (const paso of [...pasos].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    ultimos.set(`${paso.agente}:${paso.producto_id ?? ''}`, paso);
  }
  const sueltos = [...ultimos.values()].filter((p) => !p.producto_id);
  const porProducto = [...ultimos.values()].filter((p) => p.producto_id);
  const lineas = [...sueltos.map(lineaDeAvance), ...resumirPorProducto(porProducto)];
  const fallida = ejecucion?.estado === 'fallida';
  return {
    titulo: !ejecucion
      ? 'Todavía no empezamos'
      : fallida
        ? 'Algo no salió bien'
        : NOMBRE_DE_ETAPA[ejecucion.etapa],
    lineas,
    hayFallo: fallida || lineas.some((l) => l.estado === 'fallo'),
    esperaAlDueno: ejecucion?.estado === 'espera_dueno',
  };
}
