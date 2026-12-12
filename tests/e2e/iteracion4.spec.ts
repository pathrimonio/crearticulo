import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Locator, type Page, abrirFicha, abrirPestana, esperarPestana } from './ayudas.ts';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';

// Una foto PNG de 1x1 píxel, para probar sin archivos en el repo.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Dos productos con foto y un servicio sin foto, hasta las descargas. */
async function hastaLasDescargas(page: Page, parametros = 'velocidad=rapida') {
  await page.goto(`/?${parametros}`);
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Pie de manzana');
  await page.getByLabel('Fotos del producto 2').setInputFiles({ name: 'pie.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  await page.getByRole('button', { name: 'Aprobar las 3 que faltan' }).click();
  await page.getByRole('button', { name: 'Armar el catálogo' }).click();
  await expect(page.getByRole('region', { name: 'Descargas' })).toContainText('Todas tus descargas');
  return page.getByRole('region', { name: 'Descargas' });
}

async function bajar(page: Page, boton: string | Locator): Promise<{ descarga: Download; bytes: Buffer }> {
  const objetivo = typeof boton === 'string' ? page.getByRole('button', { name: boton }) : boton;
  const [descarga] = await Promise.all([page.waitForEvent('download'), objetivo.click()]);
  const ruta = await descarga.path();
  return { descarga, bytes: await readFile(ruta!) };
}

test('HU10 c1 y c4: el catálogo en PDF se descarga y queda registrado con la versión de la marca', async ({ page }) => {
  const descargas = await hastaLasDescargas(page);
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tu equipo terminó los 5 pasos');
  const { descarga, bytes } = await bajar(page, 'Descargar catálogo en PDF');
  expect(descarga.suggestedFilename()).toBe('catalogo-dulce-pacha.pdf');
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  // Portada, índice y dos secciones (productos y servicios).
  const pdf = await PDFDocument.load(new Uint8Array(bytes));
  expect(pdf.getPageCount()).toBe(4);
  expect(pdf.getTitle()).toBe('Catálogo de Dulce Pacha');
  await expect(descargas.getByRole('status')).toContainText('Descargaste catalogo-dulce-pacha.pdf, con la versión 1 de tu marca.');
});

/** El ancho y el alto de un JPG, leídos por el navegador. */
async function medidas(page: Page, jpg: Uint8Array): Promise<number[]> {
  return page.evaluate(async (base64) => {
    const imagen = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
    return [imagen.width, imagen.height];
  }, Buffer.from(jpg).toString('base64'));
}

test('HU10 c2: un post cuadrado y una historia por producto, y una hoja con una fila por ficha', async ({ page }) => {
  await hastaLasDescargas(page);

  const zip = await bajar(page, 'Descargar imágenes (JPG)');
  expect(zip.descarga.suggestedFilename()).toBe('catalogo-dulce-pacha-imagenes.zip');
  const archivos = unzipSync(new Uint8Array(zip.bytes));
  const posts = Object.keys(archivos).filter((n) => n.endsWith('.jpg') && !n.includes('/'));
  const historias = Object.keys(archivos).filter((n) => n.startsWith('historias/') && n.endsWith('.jpg'));
  expect(posts).toHaveLength(3);
  expect(historias).toHaveLength(3);
  for (const nombre of [...posts, ...historias]) {
    const jpg = archivos[nombre]!;
    expect([jpg[0], jpg[1]]).toEqual([0xff, 0xd8]);
  }
  expect(await medidas(page, archivos[posts[0]!]!)).toEqual([1080, 1080]);
  expect(await medidas(page, archivos[historias[0]!]!)).toEqual([1080, 1920]);
  expect(strFromU8(archivos['textos-para-redes.txt']!)).toContain('Mesa de postres para eventos');

  const xlsx = await bajar(page, 'Descargar lista en Excel');
  expect(xlsx.descarga.suggestedFilename()).toBe('catalogo-dulce-pacha.xlsx');
  const hoja = strFromU8(unzipSync(new Uint8Array(xlsx.bytes))['xl/worksheets/sheet1.xml']!);
  expect(hoja.match(/<row /g)).toHaveLength(4); // encabezado y 3 fichas
  expect(hoja).toContain('Torta de chocolate con fudge');
});

test('HU10 c3: cada producto y cada página tiene su texto para redes, con su JPG', async ({ page }) => {
  const descargas = await hastaLasDescargas(page);
  // Primero como carrusel: el texto de cada lámina va debajo del post.
  const laminas = descargas.getByRole('list', { name: 'Láminas del carrusel' });
  await expect(laminas.getByRole('button', { name: '1. Portada del catálogo' })).toHaveAttribute('aria-current', 'true');
  await expect(descargas.getByRole('button', { name: 'Copiar el texto de Portada del catálogo' })).toBeVisible();
  await descargas.getByRole('button', { name: 'Lámina siguiente' }).click();
  await expect(laminas.getByRole('button', { name: /^2\. Página de / })).toHaveAttribute('aria-current', 'true');
  await laminas.getByRole('button', { name: /Torta de chocolate con fudge$/ }).click();
  await expect(descargas.getByRole('article', { name: 'Texto de Torta de chocolate con fudge' }).getByRole('button', { name: 'Descargar su JPG' })).toBeVisible();
  await expect(descargas.getByRole('img', { name: 'Imagen de Torta de chocolate con fudge' })).toBeVisible();

  // Luego cada imagen con su texto al lado.
  await descargas.getByRole('radio', { name: 'Cada imagen con su texto' }).click();
  await expect(descargas.getByText('Portada del catálogo')).toBeVisible();
  for (const nombre of ['Torta de chocolate con fudge', 'Pie de manzana', 'Mesa de postres para eventos']) {
    const texto = descargas.getByRole('article', { name: `Texto de ${nombre}` });
    await expect(texto).toContainText(nombre);
    await expect(texto.getByRole('button', { name: 'Descargar su JPG' })).toBeVisible();
  }
  await expect(descargas.getByRole('article', { name: 'Texto de Mesa de postres para eventos' })).toContainText('Escríbenos para cotizar');
  await expect(descargas.getByRole('region', { name: 'Textos de Servicios' })).toContainText('Página de Servicios');

  const torta = descargas.getByRole('article', { name: 'Texto de Torta de chocolate con fudge' });
  const { descarga } = await bajar(page, torta.getByRole('button', { name: 'Descargar su JPG' }));
  expect(descarga.suggestedFilename()).toBe('catalogo-dulce-pacha-torta-de-chocolate-con-fudge.jpg');
});

test('HU08 y US-CRE-15: una pieza de un producto, en tres medidas, con los contactos del negocio', async ({ page }) => {
  const descargas = await hastaLasDescargas(page);
  await expect(descargas).toContainText('Todavía no hay contactos');
  await descargas.getByRole('button', { name: 'Agregar contactos' }).click();
  await descargas.getByRole('textbox', { name: 'WhatsApp', exact: true }).fill('999 888 777');
  await descargas.getByRole('textbox', { name: 'Instagram', exact: true }).fill('https://instagram.com/dulcepacha/');
  await descargas.getByRole('button', { name: 'Guardar contactos' }).click();
  const lista = descargas.getByRole('list', { name: 'Contactos que salen en las piezas' });
  await expect(lista).toContainText('WhatsApp 999 888 777');
  await expect(lista).toContainText('Instagram @dulcepacha');

  const pieza = descargas.getByRole('region', { name: 'Publicita un producto' });
  await pieza.getByLabel('Producto o servicio').selectOption({ label: 'Pie de manzana' });
  await expect(pieza.getByRole('img', { name: 'Post cuadrado de Pie de manzana' })).toBeVisible();
  for (const [nombre, archivo, tamano] of [
    ['Historia', 'catalogo-dulce-pacha-pie-de-manzana-historia.jpg', [1080, 1920]],
    ['Ficha con detalles', 'catalogo-dulce-pacha-pie-de-manzana-ficha-con-detalles.jpg', [1080, 1350]],
  ] as const) {
    await pieza.getByText(nombre, { exact: true }).click();
    await expect(pieza.getByRole('img', { name: `${nombre} de Pie de manzana` })).toBeVisible();
    const { descarga, bytes } = await bajar(page, pieza.getByRole('button', { name: /^Descargar / }));
    expect(descarga.suggestedFilename()).toBe(archivo);
    expect(await medidas(page, new Uint8Array(bytes))).toEqual(tamano);
  }
  await expect(pieza).toContainText('Texto para Pie de manzana');
});

test('US-CRE-22: piezas y textos para cada plataforma, con la calificación del dueño y todo junto en un .zip', async ({ page }) => {
  const descargas = await hastaLasDescargas(page);
  const redes = descargas.getByRole('region', { name: 'Exporta para tus redes' });
  await expect(redes.getByRole('img', { name: 'Post vertical para Instagram de Torta de chocolate con fudge' })).toBeVisible();
  await expect(redes).toContainText('Texto para publicar en Instagram');

  // Cada pieza se ve primero como quedaría publicada, con el texto plegado.
  const comoSeVe = redes.getByRole('radiogroup', { name: 'Cómo ver la pieza' });
  await expect(comoSeVe.getByRole('radio', { name: 'Como se ve en Instagram' })).toHaveAttribute('aria-checked', 'true');
  await expect(redes.getByText('Sé el primero en darle me gusta')).toBeVisible();
  await redes.getByRole('button', { name: 'más', exact: true }).click();
  await expect(redes.getByRole('button', { name: 'más', exact: true })).toHaveCount(0);
  await redes.getByRole('button', { name: 'Me gusta (solo en esta vista)' }).click();
  await expect(redes.getByText('Te gusta esto')).toBeVisible();
  await comoSeVe.getByRole('radio', { name: 'Solo la imagen' }).click();
  await expect(redes.getByText('Te gusta esto')).toHaveCount(0);
  await expect(redes.getByRole('img', { name: 'Post vertical para Instagram de Torta de chocolate con fudge' })).toBeVisible();

  await redes.getByRole('tab', { name: 'WhatsApp Business' }).click();
  await redes.getByLabel('Producto o servicio').selectOption({ label: 'Pie de manzana' });
  await expect(redes.getByRole('img', { name: 'Imagen del catálogo para WhatsApp Business de Pie de manzana' })).toBeVisible();
  await redes.getByLabel('Dirección del local (opcional)').fill('Calle Mercaderes 120');
  await expect(redes).toContainText('Estamos en Calle Mercaderes 120');
  await expect(redes.getByRole('button', { name: 'Copiar Código' })).toBeVisible();

  // El dueño califica la pieza y queda anotado.
  await redes.getByRole('button', { name: '5 · Mucho' }).click();
  await expect(redes.getByRole('status')).toContainText('Anotado');
  await expect(redes.getByRole('button', { name: '5 · Mucho' })).toHaveAttribute('aria-pressed', 'true');

  const una = await bajar(page, redes.getByRole('button', { name: /^Descargar esta pieza/ }));
  expect(una.descarga.suggestedFilename()).toBe('catalogo-dulce-pacha-pie-de-manzana-wa-catalogo.jpg');
  expect(await medidas(page, new Uint8Array(una.bytes))).toEqual([1080, 1080]);

  const todo = await bajar(page, redes.getByRole('button', { name: 'Descargar todo para WhatsApp Business (.zip)' }));
  expect(todo.descarga.suggestedFilename()).toBe('catalogo-dulce-pacha-whatsapp-business.zip');
  const archivos = Object.keys(unzipSync(new Uint8Array(todo.bytes)));
  expect(archivos.filter((n) => n.startsWith('whatsapp-catalogo/') && n.endsWith('.jpg'))).toHaveLength(3);
  expect(archivos).toContain('textos-whatsapp-business.txt');

  await redes.getByRole('tab', { name: 'Facebook' }).click();
  await redes.getByText('Portada de la página', { exact: true }).click();
  await expect(redes.getByRole('img', { name: 'Portada de la página para Facebook' })).toBeVisible();
  await comoSeVe.getByRole('radio', { name: 'Como se ve en Facebook' }).click();
  await expect(redes.getByRole('img', { name: 'Portada de la página para Facebook' })).toBeVisible();
  await expect(redes.getByText('Seguir', { exact: true })).toBeVisible();
  await redes.getByText('Historia', { exact: true }).click();
  await expect(redes.getByRole('img', { name: 'Historia para Facebook de Pie de manzana' })).toBeVisible();
  await expect(redes.getByText('Enviar mensaje', { exact: true })).toBeVisible();
});

test('US-CRE-14: el plan de difusión trae de 10 a 14 publicaciones y se descarga en Excel, imágenes y calendario', async ({ page }) => {
  const descargas = await hastaLasDescargas(page);
  const plan = descargas.getByRole('region', { name: 'Plan de difusión' });
  await plan.getByLabel('Empieza el').fill('2026-12-14');
  const publicaciones = plan.getByRole('list', { name: 'Publicaciones del plan' }).getByRole('listitem');
  const cantidad = await publicaciones.count();
  expect(cantidad).toBeGreaterThanOrEqual(10);
  expect(cantidad).toBeLessThanOrEqual(14);
  await expect(publicaciones.first()).toContainText('lunes');
  await expect(publicaciones.first()).toContainText('Nuestro catálogo');

  const hoja = await bajar(page, plan.getByRole('button', { name: 'Descargar plan en Excel' }));
  expect(hoja.descarga.suggestedFilename()).toBe('catalogo-dulce-pacha-plan-de-difusion.xlsx');
  const filas = strFromU8(unzipSync(new Uint8Array(hoja.bytes))['xl/worksheets/sheet1.xml']!).match(/<row /g);
  expect(filas).toHaveLength(cantidad + 1);

  const zip = await bajar(page, plan.getByRole('button', { name: 'Descargar imágenes del plan' }));
  expect(zip.descarga.suggestedFilename()).toBe('catalogo-dulce-pacha-plan-de-difusion.zip');
  const archivos = unzipSync(new Uint8Array(zip.bytes));
  expect(Object.keys(archivos).filter((n) => n.endsWith('.jpg'))).toHaveLength(cantidad);
  expect(Object.keys(archivos)).toContain('plan-de-difusion.xlsx');
  expect(Object.keys(archivos).some((n) => n.startsWith('01-2026-12-14-'))).toBe(true);

  const calendario = await bajar(page, plan.getByRole('button', { name: 'Agregar a mi calendario' }));
  expect(calendario.descarga.suggestedFilename()).toBe('catalogo-dulce-pacha-plan-de-difusion.ics');
  expect(calendario.bytes.toString().match(/BEGIN:VEVENT/g)).toHaveLength(cantidad);
});

test('HU10 y US-CRE-16: el Revisor avisa lo que falta confirmar antes de descargar', async ({ page }) => {
  const descargas = await hastaLasDescargas(page);
  const revision = descargas.getByRole('region', { name: 'Revisión antes de compartir' });
  await expect(revision).toContainText('antes de compartir');
  await expect(revision).toContainText('que escribimos sin que tú lo dijeras');
  await expect(revision.getByText('Revisar', { exact: true }).first()).toBeVisible();

  // "Corrígelo en su ficha" lleva al catálogo con esa ficha abierta.
  await revision.getByRole('link', { name: 'Corrígelo en su ficha' }).first().click();
  await esperarPestana(page, 'Catálogo');
  await expect(page.getByRole('dialog', { name: /^Ficha completa de / }).getByRole('note', { name: 'Por confirmar' })).toBeVisible();
});

test('US-CRE-17: con el catálogo armado, el dueño quita un producto de las descargas y lo vuelve a agregar', async ({ page }) => {
  const descargas = await hastaLasDescargas(page);
  await expect(descargas).toContainText('3 productos y servicios');
  await abrirPestana(page, 'Catálogo');
  const catalogo = page.getByRole('region', { name: 'Catálogo' });
  await (await abrirFicha(page, 'Pie de manzana')).getByRole('button', { name: 'Quitar del catálogo' }).click();
  // Al quitarlo se cierra su ficha y sale del mosaico.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(catalogo.getByRole('button', { name: 'Ver la ficha de Pie de manzana' })).toHaveCount(0);
  const quitados = catalogo.getByRole('region', { name: 'Quitaste del catálogo' });
  await expect(quitados).toContainText('Pie de manzana');
  await abrirPestana(page, 'Descargas');
  await expect(descargas).toContainText('2 productos y servicios');

  const { bytes } = await bajar(page, 'Descargar lista en Excel');
  const hoja = strFromU8(unzipSync(new Uint8Array(bytes))['xl/worksheets/sheet1.xml']!);
  expect(hoja).not.toContain('Pie de manzana');

  await abrirPestana(page, 'Catálogo');
  await quitados.getByRole('button', { name: 'Volver a agregar' }).click();
  await expect(catalogo.getByRole('button', { name: 'Ver la ficha de Pie de manzana' })).toBeVisible();
  await abrirPestana(page, 'Descargas');
  await expect(descargas).toContainText('3 productos y servicios');
});
