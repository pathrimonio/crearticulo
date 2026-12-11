import { expect, test, type Page } from '@playwright/test';

/**
 * Capturas de las pantallas para registrarlas en las fichas de interfaz del portal.
 * Corre en modo demo, con los mismos datos de ejemplo que las pruebas E2E.
 * Salida: capturas/<interfaz>-<nn>-<nombre>.png
 */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function llenarNegocio(page: Page) {
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Pie de manzana');
  await page.getByLabel('Precio').nth(1).fill('48');
}

async function capturar(page: Page, nombre: string) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `capturas/${nombre}.png`, fullPage: true });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

test('FIA-1 y FIA-7 en escritorio', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await capturar(page, 'FIA-1-01-alta-de-negocio');

  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Tu marca espera tu visto bueno');
  await capturar(page, 'FIA-1-02-propuesta-de-marca');

  await page.getByRole('button', { name: 'Pedir cambios' }).click();
  await page.getByLabel('¿Qué te gustaría cambiar?').fill('Quiero algo menos marrón, más fresco');
  await capturar(page, 'FIA-1-03-pedir-cambios');
  await page.getByRole('button', { name: 'Enviar comentario' }).click();
  await expect(page.getByRole('tab', { name: /Versión 2 · por revisar/ })).toBeVisible();
  await page.getByRole('tab', { name: /Versión 1/ }).click();
  await capturar(page, 'FIA-1-04-versiones-anteriores');
  await page.getByRole('tab', { name: /Versión 2/ }).click();

  for (const comentario of ['Más alegre, para cumpleaños', 'Tampoco me convence']) {
    await page.getByRole('button', { name: 'Pedir cambios' }).click();
    await page.getByLabel('¿Qué te gustaría cambiar?').fill(comentario);
    await page.getByRole('button', { name: 'Enviar comentario' }).click();
  }
  await expect(page.getByText('Ya van 3 versiones')).toBeVisible();
  await page.getByRole('button', { name: 'Editar la marca a mano' }).click();
  await capturar(page, 'FIA-1-05-editar-a-mano');
  await page.getByRole('button', { name: 'Usar mi versión' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('status')).toContainText('Tu marca quedó aprobada');
  await capturar(page, 'FIA-1-06-marca-aprobada');
});

test('FIA-7: avance mientras trabaja el Estratega', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Avance' })).toBeVisible();
  await capturar(page, 'FIA-7-01-avance-trabajando');
});

test('FIA-7: avance cuando un agente falla', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida&simular_fallo=siempre');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Algo no salió bien');
  await capturar(page, 'FIA-7-02-avance-con-fallo');
});

test('FIA-1 en el celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await capturar(page, 'FIA-1-07-alta-en-celular');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Tu marca espera tu visto bueno');
  await capturar(page, 'FIA-1-08-propuesta-en-celular');
});

test('FIA-8: catálogo en secciones con las fichas para revisar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('Las fichas están listas para que las revises');
  await capturar(page, 'FIA-8-01-fichas-por-seccion');

  const pie = page.getByRole('article', { name: 'Ficha de Pie de manzana' });
  await pie.getByRole('button', { name: 'Editar ficha' }).click();
  await capturar(page, 'FIA-8-02-editar-ficha');
});

test('FIA-5: revisión de imágenes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  const imagenes = page.getByRole('region', { name: 'Imágenes' });
  await expect(imagenes).toContainText('Las imágenes están listas para que las revises');
  await imagenes.scrollIntoViewIfNeeded();
  await capturar(page, 'FIA-5-01-revision-de-imagenes');

  // La torta tiene foto: se puede pedir otra versión. El pie y la mesa van sin foto.
  const torta = imagenes.getByRole('article', { name: 'Torta de chocolate con fudge' });
  await torta.getByRole('button', { name: 'Pedir otra' }).click();
  await page.getByLabel('¿Qué cambiarías?').fill('Que se vea la torta entera');
  await capturar(page, 'FIA-5-02-pedir-otra-imagen');
  await page.getByRole('button', { name: 'Pedir otra versión' }).click();
  await expect(torta).toContainText('como pediste');
  await page.getByRole('button', { name: /Aprobar las \d+ que faltan/ }).click();
  await page.getByRole('button', { name: 'Armar el catálogo' }).click();
  await expect(page.getByText('Aprobaste las imágenes')).toBeVisible();
  await capturar(page, 'FIA-5-03-imagenes-aprobadas');
});

test('FIA-9: descargas del catálogo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  await page.getByRole('button', { name: /Aprobar las \d+ que faltan/ }).click();
  await page.getByRole('button', { name: 'Armar el catálogo' }).click();
  const descargas = page.getByRole('region', { name: 'Descargas' });
  await expect(descargas).toContainText('Tu catálogo está listo');
  await descargas.scrollIntoViewIfNeeded();
  await capturar(page, 'FIA-9-01-descargas');

  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar catálogo en PDF' }).click(),
  ]);
  await descarga.path();
  await expect(descargas.getByRole('status')).toContainText('Descargaste');
  await capturar(page, 'FIA-9-02-pdf-descargado');
});

test('FIA-8: las fichas con la presentación de cada rubro y la marca en el panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Tu marca espera tu visto bueno');
  await capturar(page, 'FIA-8-03-propuesta-editorial');

  for (const [comentario, nombre] of [['Algo más fresco', 'FIA-8-04-propuesta-vitrina'], ['Más alegre', 'FIA-8-05-propuesta-cercana']] as const) {
    await page.getByRole('button', { name: 'Pedir cambios' }).click();
    await page.getByLabel('¿Qué te gustaría cambiar?').fill(comentario);
    await page.getByRole('button', { name: 'Enviar comentario' }).click();
    await expect(page.getByLabel('Cabecera de tu marca')).toContainText(/versión [23]/);
    await page.waitForTimeout(500);
    await capturar(page, nombre);
  }
  await page.getByRole('button', { name: 'Pedir cambios' }).click();
  await page.getByLabel('¿Qué te gustaría cambiar?').fill('Tampoco');
  await page.getByRole('button', { name: 'Enviar comentario' }).click();
  await page.getByRole('button', { name: 'Editar la marca a mano' }).click();
  await page.getByLabel('Cómo se presentan tus fichas').selectOption({ label: 'Ficha técnica' });
  await page.getByRole('button', { name: 'Usar mi versión' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('Las fichas están listas para que las revises');
  await capturar(page, 'FIA-8-06-fichas-tecnicas');
});

test('FIA-8: fichas editoriales en el celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('Las fichas están listas para que las revises');
  await capturar(page, 'FIA-8-07-fichas-en-celular');
});
