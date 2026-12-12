import { expect, test, type Page } from '@playwright/test';
import { abrirEnEditor, abrirPestana, esperarPestana } from './ayudas.ts';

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
async function hastaLasImagenes(page: Page, parametros = 'velocidad=rapida') {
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
  await expect(page.getByRole('region', { name: 'Imágenes' })).toContainText('Las imágenes están listas para que las revises');
}

/** Cada producto se revisa abriéndolo en el editor, desde la tira de productos. */
const tarjeta = (page: Page, nombre: string) => abrirEnEditor(page, nombre);

test('HU07: cada producto tiene su imagen con nombre y precio como texto, sobre la foto original', async ({ page }) => {
  await hastaLasImagenes(page);
  const torta = await tarjeta(page, 'Torta de chocolate con fudge');
  await expect(torta.getByRole('figure', { name: 'Imagen de Torta de chocolate con fudge' })).toContainText(/S\/\s?75\.00/);
  await expect(torta.getByRole('img', { name: 'Torta de chocolate con fudge' })).toBeVisible();
  await expect(torta).toContainText('Propuesta del Diseñador');
  await expect(torta).toContainText('Por revisar');
  await expect(await tarjeta(page, 'Mesa de postres para eventos')).toContainText('Este producto no tiene foto.');
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Las imágenes esperan tu revisión');
});

test('HU09: pedir otra con un comentario, aprobar y volver a la foto original', async ({ page }) => {
  await hastaLasImagenes(page);
  const torta = await tarjeta(page, 'Torta de chocolate con fudge');
  await torta.getByRole('button', { name: 'Pedir otra' }).click();
  await expect(torta.getByRole('button', { name: 'Pedir otra versión' })).toBeDisabled();
  await torta.getByLabel('¿Qué cambiarías?').fill('Que se vea la torta entera');
  await torta.getByRole('button', { name: 'Pedir otra versión' }).click();
  await expect(torta).toContainText('como pediste');
  await expect(torta).toContainText('Por revisar');
  await torta.getByRole('button', { name: 'Aprobar' }).click();
  await expect(torta).toContainText('Aprobada');

  const pie = await tarjeta(page, 'Pie de manzana');
  await pie.getByRole('button', { name: 'Usar mi foto original' }).click();
  await expect(pie).toContainText('Tu foto original');
  await expect(pie).toContainText('Aprobada');

  // Con imágenes por decidir, todavía no se arma el catálogo.
  await expect(page.getByRole('button', { name: 'Armar el catálogo' })).toBeDisabled();

  // Sin foto no hay otra versión que pedir: solo se aprueba.
  const mesa = await tarjeta(page, 'Mesa de postres para eventos');
  await expect(mesa.getByRole('button', { name: 'Pedir otra' })).toHaveCount(0);
  await mesa.getByRole('button', { name: 'Aprobar' }).click();

  await page.getByRole('button', { name: 'Armar el catálogo' }).click();
  // El panel pasa solo a las descargas; las imágenes siguen a un toque.
  await esperarPestana(page, 'Descargas');
  await abrirPestana(page, 'Imágenes');
  await expect(page.getByText('Aprobaste las imágenes')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Imágenes' }).getByRole('button', { name: 'Aprobar' })).toHaveCount(0);
});

test('HU09: aprobar de una vez todas las que faltan', async ({ page }) => {
  await hastaLasImagenes(page);
  await page.getByRole('button', { name: 'Aprobar las 3 que faltan' }).click();
  await expect(page.getByRole('region', { name: 'Imágenes' })).toContainText('3 de 3 aprobadas');
  await page.getByRole('button', { name: 'Armar el catálogo' }).click();
  // El panel pasa solo a las descargas; las imágenes siguen a un toque.
  await esperarPestana(page, 'Descargas');
  await abrirPestana(page, 'Imágenes');
  await expect(page.getByText('Aprobaste las imágenes')).toBeVisible();
});

test('HU07 criterio 3: si el modelo no responde, se usa la foto original y el dueño lo ve', async ({ page }) => {
  await hastaLasImagenes(page, 'velocidad=rapida&simular_fallo=imagen');
  const torta = await tarjeta(page, 'Torta de chocolate con fudge');
  await expect(torta).toContainText('No pudimos analizar la foto, así que la dejamos como la subiste.');
  await expect(torta.getByRole('button', { name: 'Usar mi foto original' })).toHaveCount(0);
});
