import { describe, expect, it } from 'vitest';
import {
  asegurarLogo,
  claveDeFlyer,
  disenoDelUso,
  FORMATO_DEL_USO,
  fondoDeMarcaDe,
  USOS,
  MEDIDA_DE_FLYER,
  PLANTILLAS,
  agregarTexto,
  armarDiseno,
  cambiarCapa,
  cambiarFormato,
  conEscena,
  escalarCapa,
  formaDelProducto,
  fuentesParaElegir,
  leerDiseno,
  moverCapa,
  ponerDatos,
  quitarCapa,
  reordenarCapa,
  sinEscena,
  sugerirDisenos,
  tamanoDeTitulo,
  textosDeLosDatos,
  urlDeFuente,
  type CapaTexto,
  type DatosDelFlyer,
} from './diseno.ts';

const datos: DatosDelFlyer = {
  negocio: { nombre: 'Grupo Tecno', frase: 'Tecnología al mejor precio', moneda: 'PEN', tieneLogo: true },
  marca: {
    paleta: [
      { hex: '#F28C1B', rol: 'primario', nombre: 'Naranja' },
      { hex: '#FFD23F', rol: 'acento', nombre: 'Amarillo' },
      { hex: '#FFFFFF', rol: 'fondo', nombre: 'Blanco' },
      { hex: '#1C1917', rol: 'texto', nombre: 'Carbón' },
    ],
    tipografias: { titulos: 'Bebas Neue', cuerpo: 'Montserrat' },
  },
  producto: { nombre: 'Placa madre A88', precio: 155, caracteristicas: ['Socket FM2+', '2 ranuras DDR3', 'Puertos USB 3.0'] },
  contacto: { whatsapp: '924 215 320', instagram: '@grupotecno', direccion: 'Jr. Alfonso Ugarte 493' },
};

const textos = (capas: { tipo: string }[]) => capas.filter((c): c is CapaTexto => c.tipo === 'texto');

describe('la forma del producto', () => {
  it('distingue un producto alto, uno ancho y uno parejo', () => {
    expect(formaDelProducto(300, 900)).toBe('vertical');
    expect(formaDelProducto(900, 400)).toBe('horizontal');
    expect(formaDelProducto(500, 520)).toBe('cuadrado');
    expect(formaDelProducto(0, 0)).toBe('cuadrado');
  });
});

describe('la varita', () => {
  it('propone una columna para un producto alto y una banda para uno ancho', () => {
    expect(sugerirDisenos('vertical', 'post', datos, { conFondo: false })[0]!.plantilla).toBe('columna');
    expect(sugerirDisenos('horizontal', 'post', datos, { conFondo: false })[0]!.plantilla).toBe('banda');
    expect(sugerirDisenos('cuadrado', 'post', datos, { conFondo: false })[0]!.plantilla).toBe('vitrina');
  });

  it('con la imagen todavía con su fondo, primero la usa completa de fondo', () => {
    const lista = sugerirDisenos('horizontal', 'post', datos, { conFondo: true });
    expect(lista).toHaveLength(3);
    expect(lista[0]!.plantilla).toBe('foto');
    expect(new Set(lista.map((s) => s.plantilla)).size).toBe(3);
  });

  it('cada sugerencia explica por qué y trae un diseño listo', () => {
    for (const s of sugerirDisenos('vertical', 'historia', datos, { conFondo: false })) {
      expect(s.motivo.length).toBeGreaterThan(10);
      expect(s.diseno.formato).toBe('historia');
    }
  });
});

describe('las plantillas usan todos los datos del negocio', () => {
  it.each(PLANTILLAS)('%s lleva nombre, precio, contacto, dirección, logo y las fuentes de la marca', (plantilla) => {
    const diseno = armarDiseno(plantilla, 'post', datos);
    const t = textos(diseno.capas);
    const valores = t.map((c) => c.texto);
    expect(valores).toContain('Placa madre A88');
    expect(valores.some((v) => v.includes('155'))).toBe(true);
    expect(valores).toContain('Escríbenos 924 215 320');
    expect(valores).toContain('Jr. Alfonso Ugarte 493');
    expect(diseno.capas.some((c) => c.tipo === 'logo')).toBe(true);
    expect(diseno.capas[0]!.tipo).toBe('fondo');
    for (const c of t) expect(['Bebas Neue', 'Montserrat']).toContain(c.fuente);
    expect(t.find((c) => c.rol === 'titulo')!.fuente).toBe('Bebas Neue');
  });

  it('sin precio dice "Consultar precio" y sin WhatsApp invita a pedirlo igual', () => {
    const sinDatos = { ...datos, producto: { ...datos.producto, precio: null }, contacto: { instagram: '@grupotecno' } };
    const valores = textos(armarDiseno('vitrina', 'post', sinDatos).capas).map((c) => c.texto);
    expect(valores).toContain('Consultar precio');
    expect(valores).toContain('¡Pídelo hoy!');
    expect(valores).toContain('@grupotecno');
    expect(valores.some((v) => v.includes('Ugarte'))).toBe(false);
  });

  it('una foto de la marca que lo fabrica lleva el aviso de imagen ilustrativa', () => {
    const conAviso = armarDiseno('vitrina', 'post', { ...datos, producto: { ...datos.producto, ilustrativa: true } });
    expect(textos(conAviso.capas).some((c) => c.rol === 'aviso' && c.texto === 'Imagen ilustrativa')).toBe(true);
  });

  it('con la foto con fondo, el producto va enmarcado en vez de flotar', () => {
    const producto = armarDiseno('vitrina', 'post', datos, { conFondo: true }).capas.find((c) => c.tipo === 'producto');
    expect(producto).toMatchObject({ marco: '#FFFFFF', sombra: false });
  });

  it('en una historia todo lo que se lee queda dentro de la zona segura', () => {
    const { alto } = MEDIDA_DE_FLYER.historia;
    for (const plantilla of PLANTILLAS) {
      for (const c of textos(armarDiseno(plantilla, 'historia', datos).capas)) {
        expect(c.y, `${plantilla} ${c.nombre}`).toBeGreaterThanOrEqual(alto * 0.14 - 1);
        expect(c.y, `${plantilla} ${c.nombre}`).toBeLessThan(alto * 0.8);
      }
    }
  });

  it('un nombre largo usa una letra más chica', () => {
    expect(tamanoDeTitulo('Placa', 900, 110)).toBe(110);
    expect(tamanoDeTitulo('Placa madre AMD A88 con procesador incluido', 900, 110)).toBeLessThan(110);
  });
});

describe('los cambios del dueño', () => {
  const diseno = armarDiseno('vitrina', 'post', datos);
  const titulo = textos(diseno.capas).find((c) => c.rol === 'titulo')!;

  it('cambia el texto, el color y la fuente de una capa sin tocar las demás', () => {
    const nuevo = cambiarCapa(diseno, titulo.id, { texto: 'OFERTA', color: '#000000', fuente: 'Poppins' });
    expect(textos(nuevo.capas).find((c) => c.id === titulo.id)).toMatchObject({ texto: 'OFERTA', color: '#000000', fuente: 'Poppins' });
    expect(nuevo.capas.filter((c) => c.id !== titulo.id)).toEqual(diseno.capas.filter((c) => c.id !== titulo.id));
  });

  it('mueve y agranda, sin dejar nada fuera del flyer', () => {
    const movido = moverCapa(diseno, titulo.id, 5000, 5000);
    const t = textos(movido.capas).find((c) => c.id === titulo.id)!;
    expect(t.x).toBeLessThan(1080);
    expect(t.y).toBeLessThan(1080);
    const grande = escalarCapa(diseno, titulo.id, 100);
    expect(textos(grande.capas).find((c) => c.id === titulo.id)!.tamano).toBe(260);
  });

  it('el fondo no se mueve, no se quita y queda siempre abajo', () => {
    const fondo = diseno.capas[0]!;
    expect(moverCapa(diseno, fondo.id, 10, 10)).toBe(diseno);
    expect(quitarCapa(diseno, fondo.id).capas[0]).toEqual(fondo);
    expect(reordenarCapa(diseno, diseno.capas[1]!.id, -1)).toBe(diseno);
  });

  it('sube una capa al frente', () => {
    const i = diseno.capas.findIndex((c) => c.id === titulo.id);
    const nuevo = reordenarCapa(diseno, titulo.id, 1);
    expect(nuevo.capas[i + 1]!.id).toBe(titulo.id);
  });

  it('agrega un texto con la fuente de la marca', () => {
    const { diseno: nuevo, id } = agregarTexto(diseno, datos, 'Envío gratis');
    expect(textos(nuevo.capas).find((c) => c.id === id)).toMatchObject({ texto: 'Envío gratis', fuente: 'Montserrat', rol: 'libre' });
  });

  it('pasa a otra medida conservando lo cambiado', () => {
    const cambiado = cambiarCapa(diseno, titulo.id, { texto: 'OFERTA' });
    const historia = cambiarFormato(cambiado, 'historia');
    expect(historia.formato).toBe('historia');
    expect(textos(historia.capas).find((c) => c.id === titulo.id)!.texto).toBe('OFERTA');
    expect(historia.capas).toHaveLength(cambiado.capas.length);
  });

  it('vuelve a poner los datos del negocio en los textos', () => {
    expect(textosDeLosDatos(datos)).toMatchObject({ titulo: 'Placa madre A88', direccion: 'Jr. Alfonso Ugarte 493', negocio: 'Grupo Tecno' });
  });
});

describe('fuentes y guardado', () => {
  it('pone primero las fuentes de la marca', () => {
    const { deLaMarca, otras } = fuentesParaElegir(datos.marca);
    expect(deLaMarca).toEqual(['Bebas Neue', 'Montserrat']);
    expect(otras).not.toContain('Bebas Neue');
    expect(otras.length).toBeGreaterThan(10);
  });

  it('pide a Google Fonts los grosores solo si la fuente los tiene', () => {
    expect(urlDeFuente('Bebas Neue')).toBe('https://fonts.googleapis.com/css2?family=Bebas+Neue&display=swap');
    expect(urlDeFuente('Open Sans')).toContain('family=Open+Sans:wght@400;600;700;800');
  });

  it('lee un diseño guardado y descarta uno dañado', () => {
    const diseno = armarDiseno('banda', 'ficha', datos);
    expect(leerDiseno(JSON.stringify(diseno))).toEqual(diseno);
    expect(leerDiseno('{no es json')).toBeNull();
    expect(leerDiseno(JSON.stringify({ ...diseno, version: 2 }))).toBeNull();
    expect(leerDiseno(null)).toBeNull();
  });
});

describe('poner otra vez los datos', () => {
  it('actualiza el precio y suma la dirección que faltaba', () => {
    const sinDireccion = armarDiseno('vitrina', 'post', { ...datos, contacto: { whatsapp: '924 215 320' } });
    expect(textos(sinDireccion.capas).some((c) => c.rol === 'direccion')).toBe(false);
    const nuevo = ponerDatos(sinDireccion, { ...datos, producto: { ...datos.producto, precio: 140 } });
    const t = textos(nuevo.capas);
    expect(t.find((c) => c.rol === 'direccion')!.texto).toBe('Jr. Alfonso Ugarte 493');
    expect(t.find((c) => c.rol === 'precio')!.texto).toMatch(/140/);
    expect(t.filter((c) => c.rol === 'contacto')).toHaveLength(1);
  });
});

describe('para qué sale el diseño', () => {
  it('cada uso tiene su lienzo y su plantilla', () => {
    const perfil = disenoDelUso('perfil', datos);
    const ficha = disenoDelUso('catalogo', { ...datos, producto: { ...datos.producto, categoria: 'Placas' } });
    expect([perfil.plantilla, perfil.formato]).toEqual(['perfil', FORMATO_DEL_USO.perfil]);
    expect([ficha.plantilla, ficha.formato]).toEqual(['catalogo', FORMATO_DEL_USO.catalogo]);
    expect(USOS).toEqual(['perfil', 'flyer', 'catalogo']);
  });

  it('cada uso se guarda aparte; el flyer conserva la clave de antes', () => {
    expect(claveDeFlyer('n1', 'p1')).toBe('crearticulo:flyer:n1:p1');
    expect(claveDeFlyer('n1', 'p1', 'perfil')).toBe('crearticulo:perfil:n1:p1');
    expect(claveDeFlyer('n1', 'p1', 'catalogo')).not.toBe(claveDeFlyer('n1', 'p1', 'perfil'));
  });

  it('un fondo de marca queda como capa y se puede leer', () => {
    const conMarca = armarDiseno('perfil', 'post', datos, { fondoDeMarca: 'podio' });
    const fondo = conMarca.capas.find((c) => c.tipo === 'fondo');
    if (fondo?.tipo === 'fondo' && fondo.estilo === 'marca') expect(fondoDeMarcaDe(conMarca)).toBe('podio');
    expect(fondoDeMarcaDe(armarDiseno('vitrina', 'post', datos))).toBeUndefined();
  });

  it('al cambiar el logo, la capa del logo aparece aunque el diseño no la tuviera', () => {
    const base = armarDiseno('vitrina', 'post', datos);
    const sinLogo = quitarCapa(base, base.capas.find((c) => c.tipo === 'logo')!.id);
    expect(sinLogo.capas.some((c) => c.tipo === 'logo')).toBe(false);
    const oculto = armarDiseno('perfil', 'post', datos);
    expect(oculto.capas.find((c) => c.tipo === 'logo')!.visible).toBe(false);
    expect(asegurarLogo(oculto, datos).capas.find((c) => c.tipo === 'logo')!.visible).toBe(true);
    const conLogo = asegurarLogo(sinLogo, datos);
    expect(conLogo.capas.filter((c) => c.tipo === 'logo' && c.visible)).toHaveLength(1);
    expect(asegurarLogo(conLogo, datos).capas.filter((c) => c.tipo === 'logo')).toHaveLength(1);
  });
});

describe('Escena con IA como imagen del producto', () => {
  it('con fondo, la foto va enmarcada; la escena llena su caja sin marco ni sombra', () => {
    const enmarcado = armarDiseno('vitrina', 'post', datos, { conFondo: true });
    const producto = enmarcado.capas.find((c) => c.tipo === 'producto')!;
    expect(producto).toMatchObject({ marco: '#FFFFFF' });
    const escena = conEscena(enmarcado).capas.find((c) => c.tipo === 'producto')!;
    expect(escena).toMatchObject({ marco: null, sombra: false, relleno: true });
    expect(sinEscena(escena as typeof producto & { tipo: 'producto' })).not.toHaveProperty('relleno');
  });

  it('la varita propone primero la escena de borde a borde, con el color de la marca más suave', () => {
    const [primera, ...resto] = sugerirDisenos('cuadrado', 'post', datos, { conFondo: true, escena: true });
    expect(primera!.plantilla).toBe('foto');
    expect(primera!.motivo).toContain('borde a borde');
    const velo = primera!.diseno.capas.find((c) => c.tipo === 'forma' && c.nombre === 'Velo de la marca');
    expect(velo).toMatchObject({ opacidad: 0.6 });
    expect(resto.map((s) => s.plantilla)).not.toContain('limpio');
    for (const s of resto) {
      expect(s.diseno.capas.find((c) => c.tipo === 'producto')).toMatchObject({ marco: null, relleno: true });
    }
  });
});
