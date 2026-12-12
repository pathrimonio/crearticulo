import { lineaDelDegradado, trazoDeOnda, type AdornoDeFondo, type DisenoDeRecorte } from '@crearticulo/templates';

/**
 * Los fondos de marca en un lienzo, igual que su CSS (ver disenoDeRecorte en
 * @crearticulo/templates). Lo usan la imagen cuadrada del producto y el editor
 * por capas. No usa React, así se puede dibujar fuera de la pantalla.
 */

/** Un fondo de marca entero (color y adornos) en un cuadrado de `lado` desde (x, y). */
export function pintarFondoDeMarca(ctx: CanvasRenderingContext2D, diseno: Pick<DisenoDeRecorte, 'capa' | 'adornos'>, x: number, y: number, lado: number) {
  ctx.save();
  ctx.translate(x, y);
  pintarCapaDeFondo(ctx, lado, diseno.capa);
  pintarAdornos(ctx, lado, diseno.adornos);
  ctx.restore();
}

export function pintarCapaDeFondo(ctx: CanvasRenderingContext2D, lado: number, capa: DisenoDeRecorte['capa']) {
  if (capa.tipo === 'solido') {
    ctx.fillStyle = capa.color;
  } else if (capa.tipo === 'radial') {
    const en = capa.en ?? { x: 0.5, y: 0.42 };
    const [cx, cy] = [lado * en.x, lado * en.y];
    const radio = Math.hypot(Math.max(cx, lado - cx), Math.max(cy, lado - cy));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radio);
    g.addColorStop(0, capa.centro);
    g.addColorStop(1, capa.borde);
    ctx.fillStyle = g;
  } else if (capa.tipo === 'lineal') {
    const { x0, y0, x1, y1 } = lineaDelDegradado(lado, lado);
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, capa.desde);
    g.addColorStop(1, capa.hasta);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = capa.pared;
    ctx.fillRect(0, 0, lado, lado * capa.linea);
    ctx.fillStyle = capa.piso;
    ctx.fillRect(0, lado * capa.linea, lado, lado * (1 - capa.linea));
    return;
  }
  ctx.fillRect(0, 0, lado, lado);
}

/** Los adornos del fondo, igual que el SVG de su CSS (ver svgDeAdornos). */
export function pintarAdornos(ctx: CanvasRenderingContext2D, lado: number, adornos: AdornoDeFondo[]) {
  for (const a of adornos) {
    ctx.save();
    if (a.tipo === 'ondas') {
      ctx.globalAlpha = a.opacidad;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = a.grosor * lado;
      ctx.lineCap = 'round';
      for (let i = 0; i < a.lineas; i++) ctx.stroke(new Path2D(trazoDeOnda(a.x * lado, (a.y + i * a.separacion) * lado, a.ancho * lado, a.alto * lado)));
      ctx.restore();
      continue;
    }
    ctx.globalAlpha = a.opacidad;
    ctx.fillStyle = a.color;
    ctx.beginPath();
    if (a.tipo === 'circulo') {
      ctx.arc(a.cx * lado, a.cy * lado, a.r * lado, 0, Math.PI * 2);
    } else if (a.tipo === 'elipse') {
      ctx.ellipse(a.cx * lado, a.cy * lado, a.rx * lado, a.ry * lado, 0, 0, Math.PI * 2);
    } else if (a.tipo === 'poligono') {
      a.puntos.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * lado, y * lado) : ctx.lineTo(x * lado, y * lado)));
      ctx.closePath();
    } else {
      for (let f = 0; f < a.filas; f++) for (let c = 0; c < a.columnas; c++) {
        const [x, y] = [(a.x + c * a.paso) * lado, (a.y + f * a.paso) * lado];
        ctx.moveTo(x + a.r * lado, y);
        ctx.arc(x, y, a.r * lado, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    ctx.restore();
  }
}
