import { expect, test, type Page } from '@playwright/test';

// Una foto PNG de 1x1 píxel, para probar la subida sin archivos en el repo.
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

async function crearNegocio(page: Page, parametros = 'velocidad=rapida') {
  await page.goto(`/?${parametros}`);
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

test('HU01: el borrador del formulario sobrevive a recargar la página', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Producto 1', { exact: true }).fill('Pie de manzana');
  await page.reload();
  await expect(page.getByLabel('Nombre del negocio')).toHaveValue('Dulce Pacha');
  await expect(page.getByLabel('Frase que lo describe')).toHaveValue('Postres caseros de Arequipa');
  await expect(page.getByLabel('Producto 1', { exact: true })).toHaveValue('Pie de manzana');
});

test('HU01: pide nombre, frase, rubro y al menos un producto', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  const alerta = page.getByRole('alert');
  await expect(alerta).toContainText('Falta el nombre del negocio');
  await expect(alerta).toContainText('Falta la frase del negocio');
  await expect(alerta).toContainText('Agrega al menos un producto');
});

test('HU01: rechaza fotos de otro formato', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'animacion.gif', mimeType: 'image/gif', buffer: PNG });
  await expect(page.getByRole('alert')).toContainText('solo se aceptan fotos JPG, PNG o HEIC');
});

test('HU01 a HU04 y US-CRE-12: del alta a la marca aprobada, viendo el avance', async ({ page }) => {
  await crearNegocio(page);

  // US-CRE-12: el avance dice qué hace cada agente.
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Estratega de marca');
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Tu marca espera tu visto bueno');

  // HU03: página de catálogo y ficha de ejemplo con la marca, con los productos y precios cargados.
  const pagina = page.getByRole('region', { name: 'Página de catálogo de muestra' });
  await expect(pagina).toContainText('Dulce Pacha');
  await expect(pagina).toContainText('Torta de chocolate con fudge');
  await expect(pagina).toContainText(/S\/\s?75\.00/);
  await expect(pagina.getByRole('img', { name: 'Torta de chocolate con fudge' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ficha de ejemplo' })).toContainText('Así sonará tu marca');
  await expect(page.getByLabel('Paleta')).toContainText('Canela tostada');

  // HU04: aprobar pasa a la siguiente etapa.
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('status')).toContainText('Tu marca quedó aprobada');
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Taxónomo');
});

test('HU05: pedir cambios da otra versión, se conservan las anteriores y tras 3 rechazos se edita a mano', async ({ page }) => {
  await crearNegocio(page);
  const pedirCambios = async (comentario: string, version: number) => {
    await page.getByRole('button', { name: 'Pedir cambios' }).click();
    await page.getByLabel('¿Qué te gustaría cambiar?').fill(comentario);
    await page.getByRole('button', { name: 'Enviar comentario' }).click();
    if (version) await expect(page.getByRole('tab', { name: new RegExp(`Versión ${version} · por revisar`) })).toBeVisible();
  };

  await expect(page.getByRole('tab', { name: /Versión 1 · por revisar/ })).toBeVisible();

  // Sin comentario no se puede pedir cambios.
  await page.getByRole('button', { name: 'Pedir cambios' }).click();
  await page.getByRole('button', { name: 'Enviar comentario' }).click();
  await expect(page.getByRole('alert')).toContainText('Cuéntanos qué te gustaría cambiar');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  await pedirCambios('Quiero algo menos marrón, más fresco', 2);
  await expect(page.getByRole('heading', { name: 'Fresco, natural y luminoso' })).toBeVisible();

  // HU03: cambiar de versión sin recargar.
  await page.getByRole('tab', { name: /Versión 1/ }).click();
  await expect(page.getByRole('heading', { name: 'Artesanal, cálido y apetitoso' })).toBeVisible();
  await expect(page.getByText('Tu comentario: “Quiero algo menos marrón, más fresco”')).toBeVisible();
  await page.getByRole('tab', { name: /Versión 2/ }).click();

  await pedirCambios('Más alegre, para cumpleaños', 3);
  await pedirCambios('Tampoco me convence', 0);

  await expect(page.getByText('Ya van 3 versiones')).toBeVisible();
  await page.getByRole('button', { name: 'Editar la marca a mano' }).click();
  await page.getByLabel('Tono de voz').fill('Como hablo con mis clientas de siempre, con cariño.');
  await page.getByRole('button', { name: 'Usar mi versión' }).click();

  await expect(page.getByRole('tab', { name: /Versión 4 \(tuya\) · por revisar/ })).toBeVisible();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('status')).toContainText('Tu marca quedó aprobada');
});

test('La primera propuesta se ajusta a mano antes de aprobarla, sin pedir cambios', async ({ page }) => {
  await crearNegocio(page);
  await expect(page.getByRole('tab', { name: /Versión 1 · por revisar/ })).toBeVisible();
  await page.getByRole('button', { name: 'Ajustar a mano' }).click();
  const editor = page.getByRole('region', { name: 'Editar la marca a mano' });
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: 'Cancelar' }).click();
  await expect(editor).toBeHidden();

  await page.getByRole('button', { name: 'Ajustar a mano' }).click();
  await editor.getByLabel('Tono de voz').fill('Cercano y alegre, como hablo con mis clientas.');
  await editor.getByRole('button', { name: 'Usar mi versión' }).click();
  await expect(page.getByRole('tab', { name: /Versión 2 \(tuya\) · por revisar/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Versión 1 · / })).toBeVisible();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('status')).toContainText('Tu marca quedó aprobada');
});

test('US-CRE-12: si el agente falla, el dueño lo ve y puede intentar de nuevo', async ({ page }) => {
  await crearNegocio(page, 'velocidad=rapida&simular_fallo=siempre');
  const avance = page.getByRole('region', { name: 'Avance' });
  await expect(avance).toContainText('Algo no salió bien');
  await expect(avance).toContainText('Estratega de marca: no pudo terminar (el servicio no respondió a tiempo)');
  await expect(avance.getByRole('button', { name: 'Intentar de nuevo' })).toBeVisible();
});
