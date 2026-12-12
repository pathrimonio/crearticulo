import type { CSSProperties, ReactNode } from 'react';

/** Las entregas que tienen dibujo: las mismas claves de las tarjetas de «Tu catálogo está listo». */
export type ClaveDeIlustracion = 'pdf' | 'zip' | 'xlsx' | 'plan-imagenes';

const PRIMARIO = 'var(--color-primario)';
const SECUNDARIO = 'var(--color-secundario)';
const ACENTO = 'var(--color-acento)';
const PAPEL = '#FFFFFF';
const LINEA = '#E7E5E4';
const LINEA_SUAVE = '#F5F5F4';

/** Un color de la marca rebajado con blanco, para fondos y hojas de atrás. */
const suave = (color: string, cuanto: number) => `color-mix(in srgb, ${color} ${cuanto}%, #fff)`;

const FONDO: Record<ClaveDeIlustracion, string> = {
  pdf: `linear-gradient(135deg, ${suave(PRIMARIO, 16)}, ${suave(PRIMARIO, 28)})`,
  zip: `linear-gradient(135deg, ${suave(ACENTO, 30)}, ${suave(PRIMARIO, 18)})`,
  xlsx: `linear-gradient(135deg, ${suave(SECUNDARIO, 40)}, ${suave(SECUNDARIO, 60)})`,
  'plan-imagenes': `linear-gradient(135deg, ${suave(PRIMARIO, 14)}, ${suave(ACENTO, 34)})`,
};

const relleno = (color: string): CSSProperties => ({ fill: color });

/**
 * Un dibujo pequeño de lo que se lleva el dueño, como una hoja que asoma desde
 * la esquina de una baldosa de color: la página del catálogo, el post y la
 * historia, la lista o la semana. Es SVG con los colores de la marca, sin
 * fotos, para que pese poco en un celular. Al pasar el mouse la hoja se
 * levanta un poco; en el celular y con movimiento reducido se queda quieta.
 */
export function IlustracionDeEntrega({ clave }: { clave: ClaveDeIlustracion }) {
  return (
    <div
      aria-hidden="true"
      className="relative h-28 overflow-hidden rounded-lg ring-1 ring-black/5"
      style={{ background: FONDO[clave] }}
    >
      <svg viewBox="0 0 240 112" preserveAspectRatio="xMaxYMid meet" className="absolute inset-0 h-full w-full">
        {clave === 'pdf' && <PaginaDeCatalogo />}
        {clave === 'zip' && <PostEHistoria />}
        {clave === 'xlsx' && <Lista />}
        {clave === 'plan-imagenes' && <Semana />}
      </svg>
    </div>
  );
}

/** La hoja de atrás, inclinada, y la de adelante, que se levanta al pasar el mouse. */
function Hojas({ atras, adelante, giroAtras, giroAdelante, origen }: {
  atras: ReactNode;
  adelante: ReactNode;
  giroAtras: number;
  giroAdelante: number;
  origen: string;
}) {
  return (
    <>
      <g transform={`rotate(${giroAtras} ${origen})`}>{atras}</g>
      <g className="transition-transform duration-300 ease-salida group-hover:-translate-y-1 motion-reduce:transition-none">
        <g transform={`rotate(${giroAdelante} ${origen})`}>{adelante}</g>
      </g>
    </>
  );
}

/** Una sombra suave debajo de una hoja: un rectángulo corrido, sin filtros, para no cargar al celular. */
function Sombra({ x, y, ancho, alto, radio = 6 }: { x: number; y: number; ancho: number; alto: number; radio?: number }) {
  return <rect x={x + 2} y={y + 4} width={ancho} height={alto} rx={radio} fill="#1C1917" opacity={0.12} />;
}

function PaginaDeCatalogo() {
  return (
    <Hojas
      origen="170 70"
      giroAtras={9}
      giroAdelante={-5}
      atras={<rect x={138} y={20} width={86} height={112} rx={6} style={relleno(suave(PRIMARIO, 45))} />}
      adelante={
        <>
          <Sombra x={122} y={14} ancho={90} alto={116} />
          <rect x={122} y={14} width={90} height={116} rx={6} fill={PAPEL} />
          <rect x={122} y={14} width={90} height={22} rx={6} style={relleno(PRIMARIO)} />
          <rect x={122} y={28} width={90} height={8} style={relleno(PRIMARIO)} />
          <circle cx={134} cy={25} r={5} fill={PAPEL} opacity={0.9} />
          <rect x={143} y={22} width={34} height={5} rx={2.5} fill={PAPEL} opacity={0.85} />
          {[0, 1].map((fila) => [0, 1].map((col) => {
            const x = 130 + col * 38;
            const y = 44 + fila * 40;
            return (
              <g key={`${fila}-${col}`}>
                <rect x={x} y={y} width={34} height={24} rx={3} style={relleno((fila + col) % 2 === 0 ? suave(SECUNDARIO, 85) : suave(ACENTO, 70))} />
                <rect x={x} y={y + 28} width={22} height={3.5} rx={1.75} fill={LINEA} />
                <rect x={x} y={y + 34} width={13} height={3.5} rx={1.75} style={relleno(PRIMARIO)} opacity={0.7} />
              </g>
            );
          }))}
        </>
      }
    />
  );
}

function PostEHistoria() {
  return (
    <Hojas
      origen="175 70"
      giroAtras={8}
      giroAdelante={-6}
      atras={
        <>
          <Sombra x={176} y={12} ancho={54} alto={96} radio={9} />
          <rect x={176} y={12} width={54} height={96} rx={9} style={relleno(PRIMARIO)} />
          <rect x={182} y={18} width={42} height={3} rx={1.5} fill={PAPEL} opacity={0.55} />
          <rect x={182} y={28} width={42} height={52} rx={5} style={relleno(suave(ACENTO, 75))} />
          <rect x={186} y={86} width={30} height={4} rx={2} fill={PAPEL} opacity={0.85} />
          <rect x={186} y={94} width={20} height={4} rx={2} fill={PAPEL} opacity={0.6} />
        </>
      }
      adelante={
        <>
          <Sombra x={112} y={22} ancho={82} alto={100} />
          <rect x={112} y={22} width={82} height={100} rx={6} fill={PAPEL} />
          <circle cx={122} cy={31} r={4.5} style={relleno(PRIMARIO)} />
          <rect x={130} y={29} width={28} height={4} rx={2} fill={LINEA} />
          <rect x={117} y={40} width={72} height={58} rx={3} style={relleno(suave(SECUNDARIO, 80))} />
          <circle cx={153} cy={66} r={13} style={relleno(suave(PRIMARIO, 55))} />
          <rect x={161} y={84} width={24} height={9} rx={4.5} style={relleno(ACENTO)} />
          <path d="M122 107.5c-2.6-2.2-4.5-3.8-4.5-5.8a2.5 2.5 0 0 1 4.5-1.5 2.5 2.5 0 0 1 4.5 1.5c0 2-1.9 3.6-4.5 5.8z" style={relleno(PRIMARIO)} />
          <rect x={131} y={102} width={40} height={4} rx={2} fill={LINEA} />
          <rect x={117} y={112} width={56} height={4} rx={2} fill={LINEA_SUAVE} />
        </>
      }
    />
  );
}

function Lista() {
  const filas = [0, 1, 2, 3, 4];
  return (
    <Hojas
      origen="170 70"
      giroAtras={8}
      giroAdelante={-4}
      atras={<rect x={140} y={18} width={90} height={110} rx={6} style={relleno(suave(SECUNDARIO, 90))} />}
      adelante={
        <>
          <Sombra x={116} y={16} ancho={100} alto={110} />
          <rect x={116} y={16} width={100} height={110} rx={6} fill={PAPEL} />
          <rect x={116} y={16} width={100} height={14} rx={6} style={relleno(PRIMARIO)} />
          <rect x={116} y={24} width={100} height={6} style={relleno(PRIMARIO)} />
          {filas.map((f) => (
            <g key={f}>
              <rect x={116} y={30 + f * 14} width={100} height={14} fill={f % 2 === 0 ? PAPEL : LINEA_SUAVE} />
              <rect x={122} y={35 + f * 14} width={f === 2 ? 34 : 26 + (f % 3) * 6} height={4} rx={2} fill={LINEA} />
              <rect x={170} y={35 + f * 14} width={16} height={4} rx={2} fill={LINEA} />
              <rect x={194} y={34 + f * 14} width={16} height={6} rx={3} style={relleno(f === 1 || f === 3 ? ACENTO : suave(PRIMARIO, 30))} />
            </g>
          ))}
          <line x1={164} y1={30} x2={164} y2={100} stroke={LINEA} strokeWidth={1} />
          <line x1={190} y1={30} x2={190} y2={100} stroke={LINEA} strokeWidth={1} />
        </>
      }
    />
  );
}

function Semana() {
  const dias = [0, 1, 2, 3, 4, 5, 6];
  const conPublicacion = new Set([0, 2, 3, 5]);
  return (
    <Hojas
      origen="170 70"
      giroAtras={9}
      giroAdelante={-4}
      atras={<rect x={142} y={20} width={88} height={106} rx={6} style={relleno(suave(ACENTO, 70))} />}
      adelante={
        <>
          <Sombra x={108} y={18} ancho={112} alto={104} />
          <rect x={108} y={18} width={112} height={104} rx={7} fill={PAPEL} />
          <rect x={108} y={18} width={112} height={20} rx={7} style={relleno(PRIMARIO)} />
          <rect x={108} y={30} width={112} height={8} style={relleno(PRIMARIO)} />
          <rect x={128} y={13} width={4} height={10} rx={2} fill="#44403C" />
          <rect x={196} y={13} width={4} height={10} rx={2} fill="#44403C" />
          <rect x={116} y={25} width={36} height={5} rx={2.5} fill={PAPEL} opacity={0.85} />
          {dias.map((d) => {
            const x = 113 + d * 15;
            return (
              <g key={d}>
                <rect x={x + 2} y={43} width={9} height={3} rx={1.5} fill={LINEA} />
                <rect
                  x={x}
                  y={50}
                  width={13}
                  height={18}
                  rx={2.5}
                  style={relleno(conPublicacion.has(d) ? (d % 2 === 0 ? suave(SECUNDARIO, 85) : suave(PRIMARIO, 45)) : LINEA_SUAVE)}
                />
                {conPublicacion.has(d) && <rect x={x + 2} y={72} width={9} height={3} rx={1.5} fill={LINEA} />}
              </g>
            );
          })}
          <circle cx={120} cy={92} r={6} style={relleno(ACENTO)} />
          <path d="M117.2 92.2l2 2 3.8-4" fill="none" stroke="#1C1917" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
          <rect x={131} y={89} width={52} height={5} rx={2.5} fill={LINEA} />
          <rect x={131} y={99} width={34} height={4} rx={2} fill={LINEA_SUAVE} />
        </>
      }
    />
  );
}
