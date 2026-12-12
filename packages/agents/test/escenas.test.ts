import { describe, expect, it } from 'vitest';
import { cabeEnPodio, elegirEstilo, GUIAS_DE_RUBRO, guiaDelRubro, instruccionesDeEscena, planDeEscena } from '../src/escenas.ts';

const transporte = {
  negocio: { nombre: 'Transportes Agua Dulce', rubro: 'Transporte', frase: 'Transporte de mercancías en todo el norte del Perú' },
  marca: { estilo: 'Industrial, sólido y dinámico.', paleta: [{ rol: 'primario', hex: '#C62828' }] },
  producto: { nombre: 'Transporte Chiclayo - Trujillo', tipo: 'producto' as const },
  anteriores: 0,
};

describe('Guía de estilo por rubro', () => {
  it('elige la guía por el rubro, sin tildes ni mayúsculas', () => {
    expect(guiaDelRubro('Transporte')?.id).toBe('transporte');
    expect(guiaDelRubro('Logística y carga')?.id).toBe('transporte');
    expect(guiaDelRubro('Pastelería')?.id).toBe('comida');
    expect(guiaDelRubro('Uñas y spa')?.id).toBe('belleza');
    expect(guiaDelRubro('Estudio jurídico')?.id).toBe('legal');
  });

  it('si el rubro no la decide, mira el nombre; si nada coincide, no inventa una', () => {
    expect(guiaDelRubro('Servicios varios', 'Mudanza local')?.id).toBe('transporte');
    expect(guiaDelRubro('Varios', 'Cosa rara')).toBeNull();
  });

  it('cada guía trae tres escenarios y sus símbolos propios', () => {
    for (const g of GUIAS_DE_RUBRO) {
      expect(g.escenarios).toHaveLength(3);
      expect(g.simbolos.length).toBeGreaterThan(0);
    }
  });
});

describe('Instrucciones de la escena', () => {
  it('transporte: sigue cómo anuncian las empresas de transporte y prohíbe lo jurídico', () => {
    const texto = instruccionesDeEscena(transporte);
    expect(texto).toMatch(/empresas de transporte/);
    expect(texto).toMatch(/carretera/);
    expect(texto).toMatch(/No agregues objetos de otros rubros/);
    expect(texto).toMatch(/balanzas de la justicia/);
    expect(texto).toMatch(/tamaño real/);
    expect(texto).not.toMatch(/mesa de trabajo/);
    expect(texto).toContain('Transporte de mercancías en todo el norte del Perú');
  });

  it('con la idea del dueño, la idea manda y no se suma otro ambiente', () => {
    const texto = instruccionesDeEscena({ ...transporte, idea: 'Detrás del camión los lugares de la ruta' });
    expect(texto).toContain('El dueño pide: Detrás del camión los lugares de la ruta');
    expect(texto).toMatch(/sin agregar otros objetos que no pidió/);
    for (const escenario of guiaDelRubro('Transporte')!.escenarios) expect(texto).not.toContain(escenario);
  });

  it('un estudio jurídico sí puede tener sus símbolos: no se los prohíbe a sí mismo', () => {
    const texto = instruccionesDeEscena({ ...transporte, negocio: { nombre: 'Estudio Paz', rubro: 'Estudio jurídico' }, producto: { nombre: 'Asesoría legal', tipo: 'servicio' } });
    expect(texto).not.toMatch(/balanzas de la justicia/);
    expect(texto).toMatch(/estudios de abogados/);
  });

  it('un rubro sin guía se inspira en las empresas de su propio rubro', () => {
    const texto = instruccionesDeEscena({ ...transporte, negocio: { nombre: 'X', rubro: 'Cerámica' }, producto: { nombre: 'Jarrón', tipo: 'producto' } });
    expect(texto).toMatch(/empresas más reconocidas del rubro Cerámica/);
    expect(texto).toMatch(/balanzas de la justicia/);
  });

  it('cada escena prueba otro fondo del rubro', () => {
    const textos = [0, 1, 2].map((anteriores) => instruccionesDeEscena({ ...transporte, anteriores }));
    expect(new Set(textos).size).toBe(3);
  });

  it('sin foto del producto, la imagen sale del nombre, fiel al modelo y sin pedir una referencia', () => {
    const texto = instruccionesDeEscena({ ...transporte, sinReferencia: true });
    expect(texto).toMatch(/No hay foto de este producto/);
    expect(texto).toMatch(/sin inventar logos/);
    expect(texto).not.toMatch(/imagen adjunta/);
    expect(instruccionesDeEscena(transporte)).toMatch(/imagen adjunta como referencia exacta/);
  });
  it('pide una escena a sangre, integrada en su ambiente y sin marco blanco', () => {
    const texto = instruccionesDeEscena({ ...transporte, anteriores: 0 });
    expect(texto).toContain('de borde a borde');
    expect(texto).toContain('sin marcos');
    expect(texto).toContain('ni un fondo blanco');
    expect(texto).not.toContain('deja el fondo limpio');
  });
});

describe('Estilo y formato de la escena, sin comandos del dueño', () => {
  const torta = {
    negocio: { nombre: 'Dulce Pacha', rubro: 'Pastelería' },
    marca: { estilo: 'cálido', paleta: [{ rol: 'primario', hex: '#5B3A29' }] },
    producto: { nombre: 'Torta de chocolate', tipo: 'producto' as const },
    anteriores: 0,
  };

  it('pide la proporción del lugar donde se va a usar', () => {
    expect(planDeEscena(torta).proporcion).toBe('1:1');
    expect(planDeEscena({ ...torta, formato: 'post' }).proporcion).toBe('1:1');
    expect(planDeEscena({ ...torta, formato: 'ficha' }).proporcion).toBe('4:5');
    expect(planDeEscena({ ...torta, formato: 'historia' }).proporcion).toBe('9:16');
  });

  it('elige el estilo por pieza: historia con fondo limpio, post de oferta, post vertical de estudio', () => {
    expect(planDeEscena({ ...torta, formato: 'historia' }).estilo).toBe('fondo_limpio');
    expect(planDeEscena({ ...torta, formato: 'post' }).estilo).toBe('oferta');
    expect(planDeEscena({ ...torta, formato: 'ficha' }).estilo).toBe('estudio');
  });

  it('en el catálogo alterna el ambiente del rubro y el estudio', () => {
    expect([0, 1, 2].map((anteriores) => planDeEscena({ ...torta, anteriores }).estilo)).toEqual(['ambiente', 'estudio', 'ambiente']);
  });

  it('un camión, un mueble o un servicio no van sobre un podio', () => {
    expect(cabeEnPodio('transporte', 'producto')).toBe(false);
    expect(cabeEnPodio('hogar', 'producto')).toBe(false);
    expect(cabeEnPodio('comida', 'servicio')).toBe(false);
    expect(cabeEnPodio(null, 'producto')).toBe(true);
    expect(planDeEscena({ ...transporte, anteriores: 1 }).estilo).toBe('ambiente');
    expect(elegirEstilo({ formato: 'ficha', rubro: 'transporte', tipo: 'producto', anteriores: 0 })).toBe('fondo_limpio');
  });

  it('el estudio describe el podio y deja el tercio de arriba libre para el título, sin franja blanca', () => {
    const texto = planDeEscena({ ...torta, formato: 'ficha' }).instrucciones;
    expect(texto).toMatch(/podio o pedestal/);
    expect(texto).toMatch(/tercio de arriba/);
    expect(texto).toMatch(/vertical 4:5/);
    expect(texto).toMatch(/nunca un recuadro, una tarjeta ni una franja blanca/);
    expect(texto).toMatch(/de borde a borde/);
  });

  it('la historia deja libres arriba y abajo, donde el editor pone el texto', () => {
    const texto = planDeEscena({ ...torta, formato: 'historia' }).instrucciones;
    expect(texto).toMatch(/franja de arriba/);
    expect(texto).toMatch(/la de abajo/);
  });

  it('la oferta deja un lado libre para el precio', () => {
    expect(planDeEscena({ ...torta, formato: 'post' }).instrucciones).toMatch(/otro lado y la parte de arriba/);
  });

  it('con la idea del dueño, el estilo cuida la composición y la idea pone el ambiente', () => {
    const texto = planDeEscena({ ...torta, formato: 'post', idea: 'sobre una mesa de cumpleaños' }).instrucciones;
    expect(texto).toContain('El dueño pide: sobre una mesa de cumpleaños');
    expect(texto).not.toMatch(/El fondo es de estudio, despejado/);
    expect(texto).toMatch(/texto de la oferta/);
  });

  it('con foto, pide construir la escena alrededor del mismo producto', () => {
    expect(planDeEscena(torta).instrucciones).toMatch(/construye la escena alrededor de él/);
  });
});
