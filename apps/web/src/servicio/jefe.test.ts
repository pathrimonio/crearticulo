import { describe, expect, it } from 'vitest';
import { encargoAAlta } from '@crearticulo/agents';
import { crearServicioDemo } from './demo.ts';
import { accionAutomatica } from './avanceAutomatico.ts';
import { SITUACION_VACIA, type Situacion } from './tipos.ts';

function almacenEnMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('Una sola instrucción en modo demo: el Jefe entiende y el equipo termina solo', () => {
  it('de la frase al catálogo terminado, y después un cambio en palabras', async () => {
    const servicio = crearServicioDemo(almacenEnMemoria(), { pausa: 1, simularFallo: 'no' });
    const { resultado: encargo, conModelo } = await servicio.entenderEncargo(
      'Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50.',
      [],
    );
    expect(conModelo).toBe(false);
    const { alta } = encargoAAlta(encargo);
    const negocio = await servicio.crearNegocio(alta, {});
    expect(negocio.productos.map((p) => p.nombre)).toEqual(['Torta de chocolate', 'Cheesecake de maracuyá', 'Alfajores']);

    let ultima: Situacion = SITUACION_VACIA;
    servicio.observar(negocio.id, (s) => { ultima = s; });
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
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(ultima.ejecucion?.etapa).toBe('terminada');
    expect(ultima.catalogo.fichas.length).toBeGreaterThanOrEqual(3);

    const { resultado: cambio } = await servicio.entenderCambio(negocio.id, 'sube los alfajores a 3 y agrega brownie a 6', {
      negocio: negocio.nombre,
      rubro: negocio.rubro,
      productos: negocio.productos.map((p) => ({ nombre: p.nombre, precio: p.precio, retirado: false })),
      secciones: ultima.catalogo.categorias.map((c) => c.nombre),
      etapa: 'terminado',
    });
    expect(cambio.acciones.map((a) => a.tipo)).toEqual(['cambiar_precio', 'agregar_producto']);
    const nuevo = await servicio.agregarProducto(negocio.id, { tipo: 'producto', nombre: 'Brownie', precio: 6 });
    expect(nuevo.nombre).toBe('Brownie');
  }, 30_000);
});
