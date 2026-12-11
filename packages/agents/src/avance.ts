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
  buscador: 'Buscador de imágenes',
};

const TAREA_DE_AGENTE: Record<Agente, string> = {
  estratega: 'arma tu paleta, tipografías y tono',
  taxonomo: 'ordena tus productos en secciones',
  redactor: 'escribe la ficha de cada producto',
  investigador: 'busca referencias de diseño',
  disenador: 'prepara las imágenes de cada producto',
  maquetador: 'arma el catálogo y las descargas',
  community_manager: 'prepara tus publicaciones',
  revisor: 'revisa que todo sea coherente',
  buscador: 'busca imágenes para productos sin foto',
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
  const lineas = [...ultimos.values()].map(lineaDeAvance);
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
