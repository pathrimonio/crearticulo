import { AltaNegocio } from '../src/esquemas.ts';
import negocioDemo from '../../../fixtures/demo/negocio.json';
import v1 from '../../../fixtures/demo/respuestas/estratega-v1.json';
import v2 from '../../../fixtures/demo/respuestas/estratega-v2.json';
import v3 from '../../../fixtures/demo/respuestas/estratega-v3.json';

/** El negocio de demo ya validado (con tipo producto o servicio en cada fila). */
export const demo = AltaNegocio.parse(negocioDemo);
export const respuestas = { v1, v2, v3 };
export const texto = (objeto: unknown) => JSON.stringify(objeto);
import taxonomo from '../../../fixtures/demo/respuestas/taxonomo.json';
import redactor from '../../../fixtures/demo/respuestas/redactor.json';
import disenador from '../../../fixtures/demo/respuestas/disenador.json';

export const grabadas = { taxonomo, redactor, disenador };
import maquetador from '../../../fixtures/demo/respuestas/maquetador.json';

export const grabadasMaquetador = maquetador;
import { aplanarClasificacion, esquemaClasificacion } from '../src/taxonomo.ts';
import { PropuestaMarca } from '../src/esquemas.ts';

/** El catálogo del negocio de demo, como lo dejan el Taxónomo y el Redactor. */
export function catalogoDemo() {
  const clasificacion = esquemaClasificacion(demo.productos.map((_, i) => i)).parse(taxonomo);
  const { categorias, categoriaDe, tagsDe } = aplanarClasificacion(clasificacion);
  const productos = demo.productos.map((p, i) => ({ id: `p${i}`, tipo: p.tipo, precio: p.precio ?? null }));
  return {
    negocio: demo.negocio,
    marca: { ...PropuestaMarca.parse(v1), version: 1 },
    categorias: categorias.map((c) => ({ id: c.clave, nombre: c.nombre, orden: c.orden, padre_id: c.padre })),
    fichas: redactor.map((f, i) => ({ ...f, producto_id: `p${i}`, categoria_id: categoriaDe.get(i) ?? null })),
    productos,
    tags: Object.fromEntries([...tagsDe].map(([i, tags]) => [`p${i}`, tags])),
  };
}
