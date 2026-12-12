import { describe, expect, it } from 'vitest';
import { PropuestaMarca, paletasParaElegir } from '../src/index.ts';

const propuesta: PropuestaMarca = {
  paleta: [
    { hex: '#D9577F', rol: 'primario', nombre: 'Rosado' },
    { hex: '#F2C14E', rol: 'acento', nombre: 'Dorado' },
    { hex: '#FFF8F2', rol: 'fondo', nombre: 'Crema' },
    { hex: '#2B1B24', rol: 'texto', nombre: 'Cacao' },
  ],
  tipografias: { titulos: 'Montserrat', cuerpo: 'Lato' },
  tono_voz: 'Cercano, tierno y con cariño por lo hecho en casa.',
  estilo: 'artesanal y tierno',
  justificacion: 'Una pastelería casera que vende con cariño a familias del barrio.',
};

describe('las paletas que Catalia pone a elegir', () => {
  it('trae la propuesta primero y dos más, de otro tono y válidas', () => {
    const paletas = paletasParaElegir(PropuestaMarca.parse(propuesta));
    expect(paletas).toHaveLength(3);
    expect(paletas[0]!.nombre).toBe('La de tu equipo');
    expect(paletas[0]!.paleta).toEqual(propuesta.paleta);
    // La curada "Dulce" se parece a la propuesta rosada: no se ofrece.
    expect(paletas.map((p) => p.nombre)).not.toContain('Dulce');
    for (const p of paletas) expect(PropuestaMarca.safeParse({ ...propuesta, paleta: p.paleta }).success).toBe(true);
    expect(new Set(paletas.map((p) => p.paleta.find((c) => c.rol === 'primario')!.hex)).size).toBe(3);
  });

  it('dice que la primera sale del logo cuando lo subió', () => {
    expect(paletasParaElegir(PropuestaMarca.parse(propuesta), { delLogo: true })[0]!.nombre).toBe('De tu logo');
  });
});
