import { expect, test, type Page, abrirEnEditor, abrirFicha, abrirHerramienta, abrirPestana } from './ayudas.ts';

// Una foto PNG de 1x1 píxel, para probar sin archivos en el repo.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Dos productos con foto y un servicio sin foto, hasta la revisión de imágenes. */
async function hastaLasImagenes(page: Page) {
  await page.goto('/?velocidad=rapida');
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
  await expect(page.getByRole('region', { name: 'Imágenes' })).toContainText('Las imágenes están listas para que las revises');
  return page.getByRole('region', { name: 'Imágenes' });
}

test('Imágenes como un editor: tira de productos, una imagen abierta en el lienzo y herramientas en pestañas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const imagenes = await hastaLasImagenes(page);
  const tira = imagenes.getByRole('navigation', { name: 'Tus productos' });
  await expect(tira.getByRole('button')).toHaveCount(3);
  await expect(imagenes).toContainText('0 de 3 aprobadas');

  // Se abre el primero por revisar, y solo uno a la vez.
  await expect(tira.getByRole('button', { name: /^Torta de chocolate con fudge/ })).toHaveAttribute('aria-current', 'true');
  await expect(imagenes.getByRole('article')).toHaveCount(1);
  const torta = imagenes.getByRole('article', { name: 'Torta de chocolate con fudge' });

  // Con foto, el panel arranca en Fondo; las flechas pasan a Foto (para cambiarla) y a Escenas con IA.
  const herramientas = torta.getByRole('tablist', { name: 'Herramientas de Torta de chocolate con fudge' });
  await expect(herramientas.getByRole('tab')).toHaveText(['Fondo', 'Foto', 'Escenas con IA'].map((t) => new RegExp(t)));
  await expect(torta.getByRole('button', { name: 'Recortar y poner fondo de marca' })).toBeVisible();
  await herramientas.getByRole('tab', { name: 'Fondo' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(herramientas.getByRole('tab', { name: 'Foto', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(herramientas.getByRole('tab', { name: 'Escenas con IA' })).toHaveAttribute('aria-selected', 'true');
  await expect(herramientas.getByRole('tab', { name: 'Escenas con IA' })).toBeFocused();
  await expect(torta.getByRole('region', { name: 'Escenas con IA de Torta de chocolate con fudge' })).toBeVisible();

  // En pantalla ancha: la tira a la izquierda, el lienzo al centro y las herramientas a la derecha.
  const cajaTira = (await tira.boundingBox())!;
  const cajaLienzo = (await torta.getByRole('figure', { name: 'Imagen de Torta de chocolate con fudge' }).boundingBox())!;
  const cajaPanel = (await herramientas.boundingBox())!;
  expect(cajaTira.x + cajaTira.width).toBeLessThanOrEqual(cajaLienzo.x);
  expect(cajaLienzo.x + cajaLienzo.width).toBeLessThanOrEqual(cajaPanel.x);

  // Aprobar deja abierta la misma imagen y la tira lo muestra.
  await torta.getByRole('button', { name: 'Aprobar' }).click();
  await expect(torta).toContainText('Aprobada');
  await expect(tira.getByRole('button', { name: /^Torta de chocolate con fudge/ })).toContainText('Aprobada');
  await expect(imagenes).toContainText('1 de 3 aprobadas');

  // Sin foto, el panel arranca en Foto.
  const mesa = await abrirEnEditor(page, 'Mesa de postres para eventos');
  await expect(mesa.getByRole('tab', { name: 'Foto', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(mesa.getByRole('region', { name: 'Adjuntar imagen de Mesa de postres para eventos' })).toBeVisible();
  await abrirHerramienta(mesa, 'Escenas con IA');
  await expect(imagenes.getByRole('article', { name: 'Torta de chocolate con fudge' })).toHaveCount(0);
});

test('un producto que ya tiene foto también puede cambiarla desde la herramienta Foto, en el celular', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const imagenes = await hastaLasImagenes(page);
  const torta = imagenes.getByRole('article', { name: 'Torta de chocolate con fudge' });
  await abrirHerramienta(torta, 'Foto');
  const adjuntar = torta.getByRole('region', { name: 'Adjuntar imagen de Torta de chocolate con fudge' });
  await expect(adjuntar).toBeVisible();
  await adjuntar.getByLabel('Subir una foto de Torta de chocolate con fudge').setInputFiles({ name: 'torta-nueva.png', mimeType: 'image/png', buffer: PNG });
  // Queda la foto nueva: o avisa que la usa, o el equipo ya está rehaciendo la imagen con ella. Nunca un error.
  const listo = torta.getByText(/^Listo\. (El Diseñador|La foto ya está)/);
  await expect.poll(async () => (await listo.count()) > 0 || (await adjuntar.count()) === 0, { timeout: 15_000 }).toBe(true);
  await expect(torta.getByRole('alert')).toHaveCount(0);
});

test('en el celular, la tira corre de lado, el lienzo ocupa el ancho y las herramientas quedan debajo', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const imagenes = await hastaLasImagenes(page);
  const torta = imagenes.getByRole('article', { name: 'Torta de chocolate con fudge' });
  const lienzo = (await torta.getByRole('figure', { name: 'Imagen de Torta de chocolate con fudge' }).boundingBox())!;
  const panel = (await torta.getByRole('tablist', { name: 'Herramientas de Torta de chocolate con fudge' }).boundingBox())!;
  expect(lienzo.width).toBeGreaterThan(280);
  expect(panel.y).toBeGreaterThan(lienzo.y + lienzo.height);
  for (const pestana of await torta.getByRole('tab').all()) expect((await pestana.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  for (const boton of await imagenes.getByRole('navigation', { name: 'Tus productos' }).getByRole('button').all()) {
    expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const pie = await abrirEnEditor(page, 'Pie de manzana');
  await expect(pie.getByRole('figure', { name: 'Imagen de Pie de manzana' })).toBeVisible();
});

test('Editar ficha desde el catálogo lleva al editor, en Ficha del catálogo, con el formulario debajo de la ficha', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await hastaLasImagenes(page);
  await abrirPestana(page, 'Catálogo');
  const enCatalogo = await abrirFicha(page, 'Pie de manzana');
  await enCatalogo.getByRole('button', { name: 'Editar ficha' }).click();

  // La hoja se cierra y se abre el editor de Imágenes con ese producto y la ficha del catálogo elegida.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const imagenes = page.getByRole('region', { name: 'Imágenes' });
  await expect(imagenes).toBeVisible();
  await expect(imagenes.getByRole('navigation', { name: 'Tus productos' }).getByRole('button', { name: /^Pie de manzana/ })).toHaveAttribute('aria-current', 'true');
  await expect(imagenes.getByRole('radio', { name: /^Ficha del catálogo/ })).toHaveAttribute('aria-checked', 'true');

  // La ficha sigue a la vista y el formulario va justo debajo.
  const editor = imagenes.getByRole('article', { name: 'Ficha de Pie de manzana en el editor' });
  const formulario = editor.getByRole('form', { name: 'Editar la ficha de Pie de manzana' });
  await expect(formulario).toBeVisible();
  await expect(formulario.getByLabel('Nombre en el catálogo')).toBeFocused();
  const ficha = editor.locator('[data-lienzo-de-ficha]');
  const cajaFicha = (await ficha.boundingBox())!;
  const cajaFormulario = (await formulario.boundingBox())!;
  expect(cajaFormulario.y).toBeGreaterThanOrEqual(cajaFicha.y + cajaFicha.height - 1);

  // Al guardar, la ficha se actualiza y el formulario se cierra.
  await formulario.getByLabel('Descripción').fill('Pie de manzana horneado cada mañana, con masa crocante y mucha fruta.');
  await formulario.getByRole('button', { name: 'Guardar ficha' }).click();
  await expect(formulario).toHaveCount(0);
  await expect(editor).toContainText('horneado cada mañana');
});
