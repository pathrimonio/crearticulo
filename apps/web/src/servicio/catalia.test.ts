import { describe, expect, it } from 'vitest';
import { encargoAAlta, paletasParaElegir } from '@crearticulo/agents';
import { crearServicioDemo } from './demo.ts';
import { accionAutomatica } from './avanceAutomatico.ts';
import { conFotosDeLaMarca, SITUACION_VACIA, type Situacion } from './tipos.ts';

function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('Catalia va por pasos en modo demo: fotos, paleta y después el equipo solo', () => {
  it('la persona elige una foto y una paleta que no es la primera, y el catálogo sale con las dos', async () => {
    const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo: 'no' });
    const { resultado: encargo } = await servicio.entenderEncargo('Tengo una pastelería que se llama Dulce Nube. Vendo torta de chocolate a 45 soles y alfajores a 2.50.', []);
    const negocio = await servicio.crearNegocio(encargoAAlta(encargo).alta, {});
    let ultima: Situacion = SITUACION_VACIA;
    servicio.observar(negocio.id, (s) => { ultima = s; });

    // Paso 1: fotos de internet para un producto sin foto.
    const torta = negocio.productos[0]!;
    const { fotos } = await servicio.buscarFotosParaNuevo(negocio.id, { nombre: torta.nombre });
    expect(fotos.length).toBeGreaterThan(0);
    await servicio.elegirFotoDeInternet(negocio.id, torta.id, fotos[1] ?? fotos[0]!);
    await esperar(5);
    expect(ultima.fotos_de_la_marca[torta.id]).toBeTruthy();
    expect(conFotosDeLaMarca(negocio, ultima).productos[0]!.foto_url).toBe(ultima.fotos_de_la_marca[torta.id]);

    // Paso 2: espera la propuesta y elige la segunda paleta.
    for (let i = 0; i < 400 && ultima.ejecucion?.etapa !== 'aprobacion_marca'; i += 1) await esperar(5);
    const propuesta = ultima.marcas.find((m) => m.estado === 'propuesta')!;
    const opciones = paletasParaElegir(propuesta);
    expect(opciones).toHaveLength(3);
    await servicio.guardarMarcaManual(negocio.id, {
      paleta: opciones[1]!.paleta, tipografias: propuesta.tipografias, tono_voz: propuesta.tono_voz,
      estilo: propuesta.estilo, justificacion: propuesta.justificacion, presentacion: propuesta.presentacion ?? null,
    });
    for (let i = 0; i < 200 && !ultima.marcas.some((m) => m.version > propuesta.version); i += 1) await esperar(5);
    const manual = ultima.marcas.find((m) => m.version > propuesta.version && m.estado === 'propuesta')!;
    expect(manual.paleta).toEqual(opciones[1]!.paleta);
    expect(ultima.ejecucion?.etapa).toBe('aprobacion_marca');
    await servicio.aprobarMarca(negocio.id, manual.id);

    // Después el equipo sigue solo hasta el final.
    const hechas = new Set<string>();
    for (let i = 0; i < 2000; i += 1) {
      if (ultima.ejecucion?.etapa === 'terminada' && ultima.ejecucion.estado === 'completada') break;
      expect(ultima.ejecucion?.estado).not.toBe('fallida');
      const accion = accionAutomatica(ultima);
      if (accion && !hechas.has(accion.clave)) {
        hechas.add(accion.clave);
        if (accion.tipo === 'aprobar_marca') await servicio.aprobarMarca(negocio.id, accion.marcaId);
        else if (accion.tipo === 'fichas_revisadas') await servicio.fichasRevisadas(negocio.id);
        else {
          await servicio.aprobarTodasLasPiezas(negocio.id);
          await servicio.imagenesRevisadas(negocio.id);
        }
      }
      await esperar(5);
    }
    expect(ultima.ejecucion?.etapa).toBe('terminada');
    expect(ultima.marcas.find((m) => m.estado === 'aprobada')?.paleta).toEqual(opciones[1]!.paleta);
    expect(ultima.fotos_de_la_marca[torta.id]).toBeTruthy();
  }, 30_000);
});
