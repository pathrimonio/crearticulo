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
