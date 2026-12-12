import { disenoDeRecorte, monograma } from '@crearticulo/templates';
import { pintarFondoDeMarca } from '../plantillas/fondoDeMarca.ts';
import { MEDIDA_DE_FLYER, urlDeFuente, type Capa, type CapaTexto, type ColoresDelFlyer, type DisenoDeFlyer } from './diseno.ts';

/**
 * Pinta un flyer capa por capa en un lienzo. Es el mismo dibujo para la vista
 * del editor y para el JPG que se descarga, así se baja lo mismo que se ve.
 * Devuelve dónde quedó cada capa, para tocarla y moverla en el editor.
 */

export type Imagen = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

export interface RecursosDelFlyer {
  /** La paleta, para los fondos de marca. Sin ella, un fondo de marca sale de sus dos colores. */
  marca?: Parameters<typeof disenoDeRecorte>[1];
  /** El producto: recortado (PNG con transparencia) o la foto con su fondo. */
  producto: Imagen | null;
  /** El producto ya no tiene fondo: en un marco va entero, sin cortarse. */
  productoSinFondo: boolean;
  /** La foto completa, para el fondo de la plantilla "Foto con marca". Sin ella se usa el producto. */
  foto: Imagen | null;
  logo: Imagen | null;
  nombreDelNegocio: string;
  colores: Pick<ColoresDelFlyer, 'acento' | 'sobreAcento'>;
}

export interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

const medida = (imagen: Imagen) =>
  'naturalWidth' in imagen ? { ancho: imagen.naturalWidth, alto: imagen.naturalHeight } : { ancho: imagen.width, alto: imagen.height };

export function cargarImagen(url: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const imagen = new Image();
    if (!url.startsWith('blob:') && !url.startsWith('data:')) imagen.crossOrigin = 'anonymous';
    imagen.onload = () => resolver(imagen);
    imagen.onerror = () => rechazar(new Error('No se pudo abrir la imagen'));
    imagen.src = url;
  });
}

/** Carga desde Google Fonts las fuentes que usa el diseño, y espera a que estén listas. */
export async function cargarFuentes(diseno: DisenoDeFlyer): Promise<void> {
  if (typeof document === 'undefined') return;
  const textos = diseno.capas.filter((c): c is CapaTexto => c.tipo === 'texto');
  const familias = [...new Set(textos.map((t) => t.fuente))];
  for (const familia of familias) {
    const url = urlDeFuente(familia);
    if (document.querySelector(`link[href="${url}"]`)) continue;
    const enlace = document.createElement('link');
    enlace.rel = 'stylesheet';
    enlace.href = url;
    document.head.appendChild(enlace);
  }
  if (!('fonts' in document)) return;
  const pedidos = [...new Set(textos.map((t) => `${t.peso} 40px "${t.fuente}"`))];
  // Si una fuente no llega en 2.5 segundos, se dibuja con la de respaldo y se repinta cuando llegue.
  await Promise.race([
    Promise.all(pedidos.map((p) => document.fonts.load(p).catch(() => undefined))),
    new Promise((resolver) => setTimeout(resolver, 2500)),
  ]);
}

export const fuenteDeTexto = (capa: Pick<CapaTexto, 'peso' | 'tamano' | 'fuente'>) =>
  `${capa.peso} ${Math.round(capa.tamano)}px "${capa.fuente}", system-ui, sans-serif`;

/** Parte el texto en líneas que entran en el ancho, respetando los saltos de línea del dueño. */
export function partirEnLineas(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, texto: string, ancho: number): string[] {
  const lineas: string[] = [];
  for (const parrafo of texto.split('\n')) {
    let actual = '';
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (ctx.measureText(prueba).width <= ancho || !actual) actual = prueba;
      else {
        lineas.push(actual);
        actual = palabra;
      }
    }
    lineas.push(actual);
  }
  return lineas;
}

/** Cómo queda un texto: sus líneas y su caja, con o sin pastilla. */
/** Textos cortos que se leen mejor en una sola línea: si no entran, la letra se achica un poco. */
const EN_UNA_LINEA = new Set<CapaTexto['rol']>(['precio', 'contacto', 'direccion', 'etiqueta', 'aviso']);

export function medirTexto(ctx: CanvasRenderingContext2D, original: CapaTexto) {
  const valor = original.mayusculas ? original.texto.toLocaleUpperCase('es-PE') : original.texto;
  let capa = original;
  if (EN_UNA_LINEA.has(original.rol) && !valor.includes('\n')) {
    // Hasta un 35 % más chica, para que "S/ 155.00" o un teléfono no se partan en dos.
    ctx.font = fuenteDeTexto(original);
    const disponible = original.ancho - (original.pastilla ? original.tamano * 1.2 : 0);
    const mide = ctx.measureText(valor).width;
    if (mide > disponible && disponible > 0) capa = { ...original, tamano: original.tamano * Math.max(0.65, disponible / mide) };
  }
  ctx.font = fuenteDeTexto(capa);
  const relleno = capa.pastilla ? { x: capa.tamano * 0.6, y: capa.tamano * 0.32 } : { x: 0, y: 0 };
  const lineas = partirEnLineas(ctx, valor, Math.max(10, capa.ancho - relleno.x * 2));
  const alto = capa.tamano * 1.14;
  const masAncha = Math.max(1, ...lineas.map((l) => ctx.measureText(l).width));
  const anchoCaja = capa.pastilla ? Math.min(capa.ancho, masAncha + relleno.x * 2) : capa.ancho;
  const x = capa.alinear === 'left' ? capa.x : capa.alinear === 'right' ? capa.x + capa.ancho - anchoCaja : capa.x + (capa.ancho - anchoCaja) / 2;
  const caja: Caja = { x, y: capa.y, ancho: anchoCaja, alto: lineas.length * alto + relleno.y * 2 };
  return { lineas, caja, alto, relleno, tamano: capa.tamano };
}

function pintarTexto(ctx: CanvasRenderingContext2D, original: CapaTexto): Caja {
  const { lineas, caja, alto, relleno, tamano } = medirTexto(ctx, original);
  const capa = { ...original, tamano };
  if (capa.pastilla) {
    ctx.fillStyle = capa.pastilla;
    ctx.beginPath();
    ctx.roundRect(caja.x, caja.y, caja.ancho, caja.alto, Math.min(caja.alto / 2, capa.tamano * 0.9));
    ctx.fill();
  }
  ctx.fillStyle = capa.color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = capa.alinear;
  const xTexto = capa.alinear === 'left' ? caja.x + relleno.x : capa.alinear === 'right' ? caja.x + caja.ancho - relleno.x : caja.x + caja.ancho / 2;
  lineas.forEach((linea, i) => ctx.fillText(linea, xTexto, caja.y + relleno.y + alto * i + alto / 2 + capa.tamano * 0.04));
  return caja;
}

/** El rectángulo donde una imagen entra entera en la caja, apoyada abajo y al centro. */
export function encajar(imagen: { ancho: number; alto: number }, caja: Caja): Caja {
  const escala = Math.min(caja.ancho / imagen.ancho, caja.alto / imagen.alto);
  const [ancho, alto] = [imagen.ancho * escala, imagen.alto * escala];
  return { x: caja.x + (caja.ancho - ancho) / 2, y: caja.y + caja.alto - alto, ancho, alto };
}

/** La parte de la imagen que cubre la caja sin deformarse (como object-fit: cover). */
function cubrir(ctx: CanvasRenderingContext2D, imagen: Imagen, caja: Caja) {
  const m = medida(imagen);
  const escala = Math.max(caja.ancho / m.ancho, caja.alto / m.alto);
  const [ancho, alto] = [caja.ancho / escala, caja.alto / escala];
  ctx.drawImage(imagen, (m.ancho - ancho) / 2, (m.alto - alto) / 2, ancho, alto, caja.x, caja.y, caja.ancho, caja.alto);
}

function pintarCapa(ctx: CanvasRenderingContext2D, capa: Capa, W: number, H: number, r: RecursosDelFlyer): Caja | null {
  switch (capa.tipo) {
    case 'fondo': {
      const [a, b] = capa.colores;
      if (capa.estilo === 'foto') {
        const imagen = r.foto ?? r.producto;
        ctx.fillStyle = a;
        ctx.fillRect(0, 0, W, H);
        if (imagen) cubrir(ctx, imagen, { x: 0, y: 0, ancho: W, alto: H });
        if (capa.velo > 0) {
          ctx.globalAlpha = capa.velo;
          ctx.fillStyle = a;
          ctx.fillRect(0, 0, W, H);
          ctx.globalAlpha = 1;
        }
        return { x: 0, y: 0, ancho: W, alto: H };
      }
      if (capa.estilo === 'marca' && capa.fondoDeMarca && r.marca) {
        // El fondo de marca es cuadrado: cubre el flyer y se corta lo que sobra.
        const lado = Math.max(W, H);
        pintarFondoDeMarca(ctx, disenoDeRecorte(capa.fondoDeMarca, r.marca), (W - lado) / 2, (H - lado) / 2, lado);
        return { x: 0, y: 0, ancho: W, alto: H };
      }
      if (capa.estilo === 'solido') ctx.fillStyle = a;
      else if (capa.estilo === 'degradado') {
        const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
        g.addColorStop(0, a);
        g.addColorStop(1, b);
        ctx.fillStyle = g;
      } else {
        const g = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.hypot(W, H) * 0.6);
        g.addColorStop(0, a);
        g.addColorStop(1, b);
        ctx.fillStyle = g;
      }
      ctx.fillRect(0, 0, W, H);
      return { x: 0, y: 0, ancho: W, alto: H };
    }
    case 'forma': {
      const caja = { x: capa.x, y: capa.y, ancho: capa.ancho, alto: capa.alto };
      ctx.globalAlpha = capa.opacidad;
      ctx.fillStyle = capa.color;
      ctx.strokeStyle = capa.color;
      if (capa.figura === 'circulo') {
        ctx.beginPath();
        ctx.ellipse(capa.x + capa.ancho / 2, capa.y + capa.alto / 2, capa.ancho / 2, capa.alto / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (capa.figura === 'rectangulo') {
        ctx.fillRect(capa.x, capa.y, capa.ancho, capa.alto);
      } else if (capa.figura === 'estallido') {
        const [cx, cy] = [capa.x + capa.ancho / 2, capa.y + capa.alto / 2];
        const puntas = 14;
        ctx.beginPath();
        for (let i = 0; i < puntas * 2; i++) {
          const angulo = (Math.PI * i) / puntas - Math.PI / 2;
          const k = i % 2 === 0 ? 0.5 : 0.39;
          const [px, py] = [cx + Math.cos(angulo) * capa.ancho * k, cy + Math.sin(angulo) * capa.alto * k];
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else if (capa.figura === 'diagonal') {
        // Una franja que sube de izquierda a derecha y ocupa la caja entera.
        const grosor = Math.min(capa.alto, capa.ancho) * 0.35;
        ctx.beginPath();
        ctx.moveTo(capa.x, capa.y + capa.alto - grosor);
        ctx.lineTo(capa.x + capa.ancho, capa.y);
        ctx.lineTo(capa.x + capa.ancho, capa.y + grosor);
        ctx.lineTo(capa.x, capa.y + capa.alto);
        ctx.closePath();
        ctx.fill();
      } else if (capa.figura === 'puntos') {
        const [columnas, filas] = [5, 3];
        const radio = Math.min(capa.ancho / columnas, capa.alto / filas) * 0.18;
        for (let f = 0; f < filas; f++) {
          for (let k = 0; k < columnas; k++) {
            ctx.beginPath();
            ctx.arc(capa.x + (k + 0.5) * (capa.ancho / columnas), capa.y + (f + 0.5) * (capa.alto / filas), radio, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        ctx.lineWidth = Math.max(2, capa.alto * 0.1);
        ctx.lineCap = 'round';
        for (let f = 0; f < 3; f++) {
          const y = capa.y + capa.alto * (0.2 + f * 0.3);
          ctx.beginPath();
          for (let x = 0; x <= capa.ancho; x += 4) {
            const yy = y + Math.sin((x / capa.ancho) * Math.PI * 4) * capa.alto * 0.12;
            if (x === 0) ctx.moveTo(capa.x + x, yy);
            else ctx.lineTo(capa.x + x, yy);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      return caja;
    }
    case 'producto': {
      const caja = { x: capa.x, y: capa.y, ancho: capa.ancho, alto: capa.alto };
      if (!r.producto) {
        ctx.setLineDash([16, 12]);
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.strokeRect(caja.x, caja.y, caja.ancho, caja.alto);
        ctx.setLineDash([]);
        return caja;
      }
      if (capa.relleno) {
        // Escena con IA: llena la caja de borde a borde, sin marco blanco.
        const radio = caja.ancho >= W * 0.98 && caja.alto >= H * 0.98 ? 0 : Math.min(caja.ancho, caja.alto) * 0.04;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(caja.x, caja.y, caja.ancho, caja.alto, radio);
        ctx.clip();
        cubrir(ctx, r.producto, caja);
        ctx.restore();
        return caja;
      }
      if (capa.marco) {
        // Foto con su fondo: llena la caja, con esquinas redondeadas y un borde de la marca.
        const radio = Math.min(caja.ancho, caja.alto) * 0.05;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.25)';
        ctx.shadowBlur = W * 0.02;
        ctx.shadowOffsetY = W * 0.01;
        ctx.fillStyle = capa.marco;
        ctx.beginPath();
        ctx.roundRect(caja.x, caja.y, caja.ancho, caja.alto, radio);
        ctx.fill();
        ctx.restore();
        const borde = W * 0.012;
        const dentro = { x: caja.x + borde, y: caja.y + borde, ancho: caja.ancho - borde * 2, alto: caja.alto - borde * 2 };
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(dentro.x, dentro.y, dentro.ancho, dentro.alto, Math.max(0, radio - borde));
        ctx.clip();
        if (r.productoSinFondo) {
          const margen = Math.min(dentro.ancho, dentro.alto) * 0.06;
          const d = encajar(medida(r.producto), { x: dentro.x + margen, y: dentro.y + margen, ancho: dentro.ancho - margen * 2, alto: dentro.alto - margen * 2 });
          ctx.drawImage(r.producto, d.x, d.y, d.ancho, d.alto);
        } else cubrir(ctx, r.producto, dentro);
        ctx.restore();
        return caja;
      }
      const dibujo = encajar(medida(r.producto), caja);
      ctx.save();
      if (capa.sombra) {
        ctx.shadowColor = 'rgba(0,0,0,0.38)';
        ctx.shadowBlur = W * 0.03;
        ctx.shadowOffsetY = W * 0.018;
      }
      ctx.drawImage(r.producto, dibujo.x, dibujo.y, dibujo.ancho, dibujo.alto);
      ctx.restore();
      return caja;
    }
    case 'logo': {
      const caja = { x: capa.x, y: capa.y, ancho: capa.lado, alto: capa.lado };
      const [cx, cy, radio] = [capa.x + capa.lado / 2, capa.y + capa.lado / 2, capa.lado / 2];
      if (capa.forma === 'libre' && r.logo) {
        const dibujo = encajar(medida(r.logo), caja);
        ctx.drawImage(r.logo, dibujo.x, dibujo.y + (caja.alto - dibujo.alto) / -2, dibujo.ancho, dibujo.alto);
        return caja;
      }
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.2)';
      ctx.shadowBlur = radio * 0.25;
      ctx.shadowOffsetY = radio * 0.08;
      ctx.beginPath();
      ctx.arc(cx, cy, radio, 0, Math.PI * 2);
      ctx.fillStyle = r.logo ? '#FFFFFF' : r.colores.acento;
      ctx.fill();
      ctx.restore();
      if (r.logo) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radio, 0, Math.PI * 2);
        ctx.clip();
        cubrir(ctx, r.logo, caja);
        ctx.restore();
      } else {
        const letras = monograma(r.nombreDelNegocio);
        ctx.fillStyle = r.colores.sobreAcento;
        ctx.font = `800 ${Math.round(radio * (letras.length > 1 ? 0.8 : 1.1))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(letras, cx, cy + radio * 0.04);
      }
      return caja;
    }
    case 'redes': {
      const radio = capa.tamano * 0.75;
      const espacio = capa.tamano * 0.3;
      capa.redes.forEach((red, i) => {
        const cx = capa.x + radio + i * (radio * 2 + espacio);
        const cy = capa.y + radio;
        ctx.fillStyle = capa.color;
        ctx.beginPath();
        ctx.arc(cx, cy, radio, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = capa.tinta;
        ctx.font = `800 ${Math.round(capa.tamano * (red.length > 2 ? 0.45 : 0.6))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(red, cx, cy + capa.tamano * 0.03);
      });
      const n = capa.redes.length;
      return { x: capa.x, y: capa.y, ancho: n * radio * 2 + Math.max(0, n - 1) * espacio, alto: radio * 2 };
    }
    case 'texto':
      return capa.texto.trim() ? pintarTexto(ctx, capa) : { x: capa.x, y: capa.y, ancho: capa.ancho, alto: capa.tamano * 1.2 };
  }
}

/** Pinta el diseño completo en el lienzo, que debe medir lo que pide el formato. */
export function pintarFlyer(ctx: CanvasRenderingContext2D, diseno: DisenoDeFlyer, recursos: RecursosDelFlyer): Record<string, Caja> {
  const { ancho: W, alto: H } = MEDIDA_DE_FLYER[diseno.formato];
  const cajas: Record<string, Caja> = {};
  ctx.clearRect(0, 0, W, H);
  for (const capa of diseno.capas) {
    if (!capa.visible) continue;
    ctx.save();
    const caja = pintarCapa(ctx, capa, W, H, recursos);
    ctx.restore();
    if (caja) cajas[capa.id] = caja;
  }
  return cajas;
}

/** La capa de más arriba que está en ese punto (en píxeles del flyer); el fondo solo si no hay otra. */
export function capaEnPunto(diseno: DisenoDeFlyer, cajas: Record<string, Caja>, x: number, y: number): string | null {
  for (let i = diseno.capas.length - 1; i >= 0; i--) {
    const capa = diseno.capas[i]!;
    const caja = cajas[capa.id];
    if (!capa.visible || !caja || capa.tipo === 'fondo') continue;
    // Las formas grandes de decoración (franjas, marcos) no tapan a lo que está debajo de ellas al tocar.
    if (capa.tipo === 'forma' && capa.figura === 'rectangulo' && caja.ancho * caja.alto > 0.3 * MEDIDA_DE_FLYER[diseno.formato].ancho * MEDIDA_DE_FLYER[diseno.formato].alto) continue;
    if (x >= caja.x && x <= caja.x + caja.ancho && y >= caja.y && y <= caja.y + caja.alto) return capa.id;
  }
  return diseno.capas.find((c) => c.tipo === 'fondo')?.id ?? null;
}

/** El flyer en JPG, del tamaño final. */
export async function exportarFlyer(diseno: DisenoDeFlyer, recursos: RecursosDelFlyer): Promise<Blob> {
  await cargarFuentes(diseno);
  const { ancho, alto } = MEDIDA_DE_FLYER[diseno.formato];
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no permite crear imágenes');
  pintarFlyer(ctx, diseno, recursos);
  return new Promise((resolver, rechazar) => {
    try {
      lienzo.toBlob((blob) => (blob ? resolver(blob) : rechazar(new Error('No se pudo crear la imagen'))), 'image/jpeg', 0.92);
    } catch {
      rechazar(new Error('Una de las imágenes no deja guardarse desde otra página. Sube la imagen desde tu equipo.'));
    }
  });
}
