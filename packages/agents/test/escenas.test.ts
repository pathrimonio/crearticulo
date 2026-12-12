import { describe, expect, it } from 'vitest';
import { GUIAS_DE_RUBRO, guiaDelRubro, instruccionesDeEscena } from '../src/escenas.ts';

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
