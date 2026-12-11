import negocioDemo from '../../../fixtures/demo/negocio.json';
import v1 from '../../../fixtures/demo/respuestas/estratega-v1.json';
import v2 from '../../../fixtures/demo/respuestas/estratega-v2.json';
import v3 from '../../../fixtures/demo/respuestas/estratega-v3.json';

export const demo = negocioDemo;
export const respuestas = { v1, v2, v3 };
export const texto = (objeto: unknown) => JSON.stringify(objeto);
