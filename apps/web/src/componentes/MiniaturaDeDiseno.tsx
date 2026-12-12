import type { ReactNode } from 'react';
import { DISENO, variablesDeMarca, type IdDeDiseno } from '@crearticulo/templates';

/** Los colores de la marca con que se pinta la miniatura. */
export interface ColoresDeMiniatura {
  primario: string;
  acento: string;
  suave: string;
  fondo: string;
  texto: string;
}

/** Sin marca todavía (en el pedido), la miniatura usa tonos neutros con un acento. */
export const COLORES_NEUTROS: ColoresDeMiniatura = { primario: '#44403c', acento: '#f59e0b', suave: '#e7e5e4', fondo: '#ffffff', texto: '#292524' };

/** Los colores de la marca de un catálogo, para la miniatura. */
export function coloresDeMarca({ marca }: { marca: Parameters<typeof variablesDeMarca>[0] }): ColoresDeMiniatura {
  const v = variablesDeMarca(marca);
  return {
    primario: v['--color-primario'] ?? COLORES_NEUTROS.primario,
    acento: v['--color-acento'] ?? COLORES_NEUTROS.acento,
    suave: v['--color-secundario'] ?? v['--color-apoyo'] ?? COLORES_NEUTROS.suave,
    fondo: v['--color-fondo'] ?? COLORES_NEUTROS.fondo,
    texto: v['--color-texto'] ?? COLORES_NEUTROS.texto,
  };
}

const W = 50;
const H = 70;

/** Una foto de producto en miniatura. */
function Foto({ x, y, w, h, c, r = 0 }: { x: number; y: number; w: number; h: number; c: ColoresDeMiniatura; r?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={r} fill={c.texto} opacity={0.22} />;
}

/** Una línea de texto en miniatura. */
function Linea({ x, y, w, h = 1.4, color, opacidad = 1 }: { x: number; y: number; w: number; h?: number; color: string; opacidad?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={color} opacity={opacidad} />;
}

function estrella(cx: number, cy: number, r: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const radio = i % 2 === 0 ? r : r * 0.45;
    return `${(cx + Math.cos(a) * radio).toFixed(2)},${(cy + Math.sin(a) * radio).toFixed(2)}`;
  }).join(' ');
}

function Portada({ id, c }: { id: IdDeDiseno; c: ColoresDeMiniatura }): ReactNode {
  switch (DISENO[id].portada) {
    case 'editorial':
      return (<>
        <rect width={W} height={H} fill={c.primario} />
        <Linea x={5} y={6} w={20} h={1} color={c.fondo} opacidad={0.7} />
        <Linea x={5} y={11} w={36} h={5} color={c.fondo} />
        <Linea x={5} y={18} w={26} h={5} color={c.fondo} />
        <rect x={15} y={32} width={24} height={24} fill={c.acento} />
        <Foto x={12} y={29} w={24} h={24} c={{ ...c, texto: c.fondo }} />
      </>);
    case 'vitrina':
      return (<>
        <rect width={W} height={H} fill={c.fondo} />
        <rect width={W} height={20} fill={c.primario} />
        <Linea x={5} y={8} w={30} h={4} color={c.fondo} />
        {[0, 1, 2, 3].map((i) => <Foto key={i} x={5 + (i % 2) * 21} y={24 + Math.floor(i / 2) * 19} w={19} h={17} c={c} />)}
        <rect y={H - 8} width={W} height={8} fill={c.acento} />
      </>);
    case 'tecnico':
      return (<>
        <rect width={W} height={H} fill={c.fondo} />
        <rect width={11} height={H} fill={c.primario} />
        <Linea x={15} y={10} w={30} h={3.5} color={c.texto} />
        <Linea x={15} y={15} w={22} h={3.5} color={c.texto} />
        <rect x={15} y={21} width={10} height={1.6} fill={c.acento} />
        {[0, 1, 2, 3].map((i) => <Linea key={i} x={15} y={27 + i * 4} w={30} h={0.6} color={c.texto} opacidad={0.4} />)}
        <Foto x={15} y={46} w={20} h={18} c={c} />
      </>);
    case 'cercano':
      return (<>
        <rect width={W} height={H} fill={c.suave} />
        <rect x={4} y={4} width={W - 8} height={H - 8} rx={6} fill={c.fondo} />
        <circle cx={W / 2} cy={13} r={4} fill={c.acento} />
        <Linea x={11} y={20} w={28} h={4} color={c.primario} />
        <Foto x={14} y={29} w={22} h={22} c={c} r={2} />
        <rect x={14} y={56} width={22} height={4} rx={2} fill={c.primario} />
      </>);
    case 'letras':
      return (<>
        <rect width={W} height={H} fill={c.primario} />
        <Linea x={5} y={6} w={18} h={1} color={c.fondo} opacidad={0.7} />
        <Linea x={5} y={22} w={38} h={8} color={c.fondo} />
        <Linea x={5} y={32} w={30} h={8} color={c.fondo} />
        <rect x={5} y={43} width={10} height={1.6} fill={c.acento} />
        <Linea x={5} y={48} w={28} h={1.2} color={c.fondo} opacidad={0.8} />
        <Linea x={5} y={60} w={40} h={0.5} color={c.fondo} opacidad={0.5} />
        <circle cx={9} cy={65} r={3} fill={c.acento} />
      </>);
    case 'corporativa':
      return (<>
        <rect width={W} height={H} fill={c.fondo} />
        <rect x={5} y={5} width={6} height={6} fill={c.acento} />
        <Linea x={5} y={17} w={32} h={4.5} color={c.texto} />
        <Linea x={5} y={23} w={22} h={4.5} color={c.texto} />
        <rect x={5} y={30} width={8} height={1.4} fill={c.acento} />
        <Foto x={0} y={39} w={W} h={31} c={c} />
        <rect y={H - 7} width={W} height={7} fill={c.primario} />
      </>);
    case 'entrelineas':
      return (<>
        <rect width={W} height={H} fill={c.fondo} />
        {([[9, 9, 8], [42, 13, 7], [8, 60, 8], [41, 58, 9]] as const).map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={c.texto} opacity={0.22} />)}
        <Linea x={13} y={27} w={24} h={0.6} color={c.texto} />
        <Linea x={14} y={31} w={22} h={4.5} color={c.texto} />
        <Linea x={13} y={39} w={24} h={0.6} color={c.texto} />
        <Linea x={16} y={42} w={18} h={1} color={c.texto} opacidad={0.6} />
      </>);
    case 'etiqueta':
      return (<>
        <rect width={W} height={H} fill={c.suave} />
        {([[6, 6, 3, c.acento], [44, 9, 3.5, c.primario], [5, 46, 2.5, c.primario], [45, 50, 3, c.acento], [42, 64, 2.5, c.primario]] as const).map(([x, y, r, color], i) => <polygon key={i} points={estrella(x, y, r)} fill={color} />)}
        <circle cx={7} cy={30} r={2} fill={c.fondo} />
        <rect x={7} y={13} width={36} height={18} rx={7} fill={c.fondo} />
        <circle cx={W / 2} cy={13} r={3.5} fill={c.acento} />
        <Linea x={13} y={20} w={24} h={4} color={c.primario} />
        <Foto x={14} y={35} w={22} h={20} c={c} r={4} />
        <rect x={15} y={59} width={20} height={4} rx={2} fill={c.primario} />
      </>);
    case 'festiva': {
      const puntos: [number, number][] = [];
      for (let x = 3; x <= W - 3; x += 5.5) puntos.push([x, 3], [x, H - 3]);
      for (let y = 8.5; y < H - 5; y += 5.5) puntos.push([3, y], [W - 3, y]);
      return (<>
        <rect width={W} height={H} fill={c.fondo} />
        {puntos.map(([x, y], i) => (i % 3 === 0
          ? <polygon key={i} points={estrella(x, y, 2)} fill={Math.floor(i / 2) % 2 ? c.acento : c.primario} />
          : <circle key={i} cx={x} cy={y} r={1.2} fill={Math.floor(i / 2) % 2 ? c.acento : c.primario} />))}
        <rect x={7} y={7} width={W - 14} height={H - 14} fill="none" stroke={c.primario} strokeWidth={0.4} />
        <Linea x={13} y={14} w={24} h={4.5} color={c.texto} />
        <circle cx={W / 2} cy={38} r={11} fill={c.acento} />
        <circle cx={W / 2} cy={38} r={9.5} fill={c.texto} opacity={0.3} />
        <rect x={16} y={54} width={18} height={3.5} rx={1.75} fill={c.primario} />
      </>);
    }
  }
}

function Pagina({ id, porPagina, c }: { id: IdDeDiseno; porPagina: number; c: ColoresDeMiniatura }): ReactNode {
  const pagina = DISENO[id].pagina;
  const fondo = <rect width={W} height={H} fill={c.fondo} />;
  const cajas = (columnas: number, filas: number, x0: number, y0: number, sep = 2) => {
    const w = (W - x0 - 4 - sep * (columnas - 1)) / columnas;
    const h = (H - y0 - 5 - sep * (filas - 1)) / filas;
    return Array.from({ length: columnas * filas }, (_, i) => ({ x: x0 + (i % columnas) * (w + sep), y: y0 + Math.floor(i / columnas) * (h + sep), w, h, i }));
  };
  switch (pagina) {
    case 'editorial':
      return (<>{fondo}<rect width={W} height={12} fill={c.primario} />
        {cajas(1, porPagina, 4, 15, 3).map(({ x, y, w, h, i }) => {
          const lado = Math.min(h, 20);
          const xf = i % 2 ? x + w - lado : x;
          const xt = i % 2 ? x : x + lado + 2;
          return <g key={i}><Foto x={xf} y={y} w={lado} h={lado} c={c} /><Linea x={xt} y={y + 2} w={w - lado - 4} h={2.2} color={c.texto} /><rect x={xt} y={y + 6} width={8} height={2.4} fill={c.acento} /><Linea x={xt} y={y + 10} w={w - lado - 6} h={0.8} color={c.texto} opacidad={0.5} /></g>;
        })}</>);
    case 'vitrina':
      return (<>{fondo}<rect width={W} height={10} fill={c.primario} />
        {cajas(2, Math.ceil(porPagina / 2), 4, 13).map(({ x, y, w, h, i }) => <g key={i}><rect x={x} y={y} width={w} height={h} fill="none" stroke={c.texto} strokeOpacity={0.3} strokeWidth={0.3} /><Foto x={x} y={y} w={w} h={h * 0.55} c={c} /><Linea x={x + 1.5} y={y + h * 0.62} w={w - 6} h={1.4} color={c.texto} /><rect x={x} y={y + h - 3} width={w} height={3} fill={c.acento} /></g>)}</>);
    case 'tecnico':
      return (<>{fondo}<rect width={W} height={8} fill={c.primario} />
        {cajas(1, porPagina, 4, 11, 2.5).map(({ x, y, w, h, i }) => <g key={i}><rect x={x} y={y} width={w} height={h} fill="none" stroke={c.primario} strokeWidth={0.5} /><rect x={x} y={y} width={w} height={2} fill={c.primario} /><Foto x={x + 1.5} y={y + 3.5} w={h - 5} h={h - 5} c={c} /><Linea x={x + h} y={y + 4.5} w={w - h - 3} h={1.6} color={c.texto} /><Linea x={x + h} y={y + 8} w={w - h - 3} h={0.6} color={c.texto} opacidad={0.4} /><Linea x={x + h} y={y + 10.5} w={w - h - 3} h={0.6} color={c.texto} opacidad={0.4} /></g>)}</>);
    case 'cercano':
      return (<>{fondo}<rect x={4} y={4} width={W - 8} height={7} rx={3.5} fill={c.suave} />
        {cajas(1, porPagina, 4, 14, 3).map(({ x, y, w, h, i }) => <g key={i}><rect x={x} y={y} width={w} height={h} rx={3} fill={c.suave} /><Foto x={x + 2} y={y + 2} w={Math.min(h - 4, 18)} h={Math.min(h - 4, 18)} c={c} /><Linea x={x + Math.min(h - 4, 18) + 5} y={y + 4} w={w - 26} h={2} color={c.texto} /><rect x={x + Math.min(h - 4, 18) + 5} y={y + h - 6} width={10} height={3} rx={1.5} fill={c.primario} /></g>)}</>);
    case 'lista':
      return (<>{fondo}<Linea x={4} y={5} w={W - 8} h={0.4} color={c.texto} /><Linea x={16} y={7.5} w={18} h={2.6} color={c.texto} /><Linea x={4} y={12} w={W - 8} h={0.4} color={c.texto} />
        {cajas(2, Math.ceil(porPagina / 2), 4, 15, 3).map(({ x, y, w, h, i }) => <g key={i}><Foto x={x} y={y} w={Math.min(h - 2, 6)} h={Math.min(h - 2, 6)} c={c} r={0.8} /><Linea x={x + 7.5} y={y + 0.5} w={w - 14} h={1.2} color={c.texto} /><Linea x={x + w - 4.5} y={y + 0.5} w={4.5} h={1.2} color={c.primario} /><Linea x={x + 7.5} y={y + 3} w={w - 9} h={0.6} color={c.texto} opacidad={0.45} /></g>)}</>);
    case 'tarjetas':
      return (<>{fondo}<Linea x={4} y={4} w={6} h={4} color={c.acento} /><Linea x={12} y={5} w={16} h={2.6} color={c.primario} /><rect x={4} y={10} width={W - 8} height={0.6} fill={c.primario} />
        <rect x={4} y={13} width={4} height={H - 18} fill={c.primario} />
        {cajas(porPagina >= 6 ? 3 : 2, 2, 10, 13).map(({ x, y, w, h, i }) => <g key={i}><rect x={x} y={y} width={w} height={h} fill={c.fondo} stroke={c.texto} strokeOpacity={0.3} strokeWidth={0.3} /><Linea x={x + 1} y={y + 1.5} w={w - 3} h={1.2} color={c.texto} /><Foto x={x + 1} y={y + 4} w={w - 2} h={Math.min(w - 2, h - 12)} c={c} /><rect x={x + 1} y={y + h - 4} width={w * 0.5} height={2.6} rx={1.3} fill={c.acento} /></g>)}</>);
    case 'bandas':
      return (<>{fondo}<rect width={W} height={9} fill={c.primario} />
        {cajas(1, porPagina, 4, 10, 0).map(({ x, y, w, h, i }) => <g key={i}>{i % 2 === 1 && <rect x={0} y={y} width={W} height={h} fill={c.suave} />}<Linea x={x} y={y + 3} w={w * 0.5} h={2} color={c.texto} /><Linea x={x} y={y + 7} w={w * 0.45} h={0.6} color={c.texto} opacidad={0.5} /><rect x={x} y={y + h - 5} width={8} height={2.6} rx={1.3} fill={c.acento} /><Foto x={x + w - (h - 3)} y={y + 1.5} w={h - 3} h={h - 3} c={c} r={1} /></g>)}</>);
    case 'redondas':
      return (<>{fondo}<rect x={4} y={4} width={W - 8} height={7} rx={3.5} fill={c.suave} />
        {cajas(2, Math.ceil(porPagina / 2), 4, 14).map(({ x, y, w, h, i }) => <g key={i}><rect x={x} y={y} width={w} height={h} rx={3} fill={c.suave} /><Foto x={x + 1.5} y={y + 1.5} w={w - 3} h={Math.min(w - 3, h - 8)} c={c} r={2} /><rect x={x + 1.5} y={y + h - 4} width={w * 0.45} height={2.6} rx={1.3} fill={c.primario} /></g>)}</>);
  }
}

/**
 * FIA-9: la portada y una página del diseño, dibujadas en pequeño con los
 * colores de la marca, para elegir el catálogo sin leer.
 */
export function MiniaturaDeDiseno({ id, porPagina, colores = COLORES_NEUTROS, className = '' }: {
  id: IdDeDiseno;
  porPagina?: number;
  colores?: ColoresDeMiniatura;
  className?: string;
}) {
  const cantidad = porPagina && DISENO[id].porPagina.includes(porPagina) ? porPagina : DISENO[id].porOmision;
  return (
    <svg viewBox={`0 0 ${2 * W + 6} ${H}`} aria-hidden="true" className={className}>
      <g><Portada id={id} c={colores} /><rect width={W} height={H} fill="none" stroke="#d6d3d1" strokeWidth={0.5} /></g>
      <g transform={`translate(${W + 6} 0)`}><Pagina id={id} porPagina={cantidad} c={colores} /><rect width={W} height={H} fill="none" stroke="#d6d3d1" strokeWidth={0.5} /></g>
    </svg>
  );
}
