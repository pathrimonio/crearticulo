import { describe, expect, it } from 'vitest';
import {
  DEFINICIONES_DE_ESTILO,
  ESTILOS_CREATIVOS,
  ejemploDelEstilo,
  estilosParaElegir,
  instruccionesDeEscena,
  PedidoDeEscena,
  planDeEscena,
} from '../src/escenas.ts';

const pasteleria = {
  negocio: { nombre: 'Dulce Pacha', rubro: 'Pastelería', frase: 'Postres caseros de Arequipa' },
  marca: { estilo: 'Cálido y artesanal.', paleta: [{ rol: 'primario', hex: '#7A2E3A' }] },
  producto: { nombre: 'Torta de chocolate', tipo: 'producto' as const },
  anteriores: 0,
};

describe('Estilos de foto para elegir con un toque', () => {
  it('los de su rubro salen primero y no se repiten en el resto', () => {
    const { recomendados, otros } = estilosParaElegir('comida', 'producto');
    expect(recomendados.map((e) => e.id)).toEqual(['ingredientes', 'desde_arriba', 'en_uso', 'detalle']);
    expect(otros.some((e) => recomendados.includes(e))).toBe(false);
    expect(recomendados.length + otros.length).toBe(ESTILOS_CREATIVOS.length);
  });

  it('sin rubro conocido ofrece los generales; a un servicio no le ofrece los de objetos', () => {
    expect(estilosParaElegir(null, 'producto').recomendados[0]!.id).toBe('estudio');
    const servicio = estilosParaElegir('legal', 'servicio');
    const todos = [...servicio.recomendados, ...servicio.otros].map((e) => e.id);
    expect(todos).not.toContain('ingredientes');
    expect(todos).not.toContain('cliente');
    expect(todos).toContain('en_uso');
  });

  it('el ejemplo usa el producto y el rubro del dueño', () => {
    expect(ejemploDelEstilo('ingredientes', 'comida', 'torta de chocolate')).toBe('Torta de chocolate con sus ingredientes frescos alrededor.');
    expect(ejemploDelEstilo('neon', null, 'Casco')).toBe('Casco en un ambiente oscuro con luces de neón de tus colores.');
  });

  it('ninguna receta cambia el producto ni su tamaño', () => {
    for (const id of ESTILOS_CREATIVOS) {
      expect(DEFINICIONES_DE_ESTILO[id].receta).not.toMatch(/plastilina|papel|gigante|miniatura|despiece/i);
    }
  });
});

describe('El estilo elegido llega a las instrucciones de la escena', () => {
  it('el pedido acepta el estilo y rechaza uno que no existe', () => {
    const base = { negocio_id: crypto.randomUUID(), producto_id: crypto.randomUUID() };
    expect(PedidoDeEscena.parse({ ...base, estilo_creativo: 'desde_arriba' }).estilo_creativo).toBe('desde_arriba');
    expect(PedidoDeEscena.safeParse({ ...base, estilo_creativo: 'plastilina' }).success).toBe(false);
  });

  it('suma la receta del estilo, conserva la fidelidad y el formato', () => {
    const texto = instruccionesDeEscena({ ...pasteleria, estiloCreativo: 'desde_arriba', formato: 'historia' });
    expect(texto).toMatch(/El dueño eligió el estilo "Vista desde arriba"/);
    expect(texto).toMatch(/justo desde arriba/);
    expect(texto).toMatch(/referencia exacta/);
    expect(texto).toMatch(/vertical 9:16/);
    expect(texto).toMatch(/franja de arriba/);
    // La receta automática del formato no compite con la elegida.
    expect(texto).not.toMatch(/Estilo: fondo publicitario limpio/);
  });

  it('con personas solo si el estilo las lleva', () => {
    expect(instruccionesDeEscena({ ...pasteleria, estiloCreativo: 'cliente' })).toMatch(/persona, que sea adulta/);
    expect(instruccionesDeEscena({ ...pasteleria, estiloCreativo: 'lujo' })).toMatch(/Sin personas con la cara visible/);
  });

  it('sin estilo elegido todo sigue como antes', () => {
    expect(planDeEscena(pasteleria).instrucciones).toBe(instruccionesDeEscena(pasteleria, planDeEscena(pasteleria).estilo));
    expect(instruccionesDeEscena(pasteleria)).not.toMatch(/El dueño eligió el estilo/);
  });
});
