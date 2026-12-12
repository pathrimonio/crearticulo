import { expect, test, type Page, abrirFicha, cerrarFicha } from './ayudas.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Un negocio con 2 productos y 1 servicio, con la marca ya aprobada. */
async function hastaLasFichas(page: Page, parametros = 'velocidad=rapida') {
  await page.goto(`/?${parametros}`);
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Pie de manzana');
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
}

/** Abre la ficha completa del producto desde su tarjeta en el mosaico. */
const ficha = (page: Page, nombre: string) => abrirFicha(page, nombre);

test('HU06 y N1: tras aprobar la marca, el catálogo queda en secciones con tags y una ficha por producto', async ({ page }) => {
  await hastaLasFichas(page);
  const catalogo = page.getByRole('region', { name: 'Catálogo' });
  await expect(catalogo).toContainText('Las fichas están listas para que las revises');
  await expect(catalogo).toContainText('2 secciones · 3 de 3 fichas escritas');

  await expect(page.getByRole('region', { name: 'Sección Productos' })).toContainText('Torta de chocolate con fudge');
  await expect(page.getByRole('region', { name: 'Sección Servicios' })).toContainText('Mesa de postres para eventos');
  // En el mosaico, cada tarjeta muestra el nombre y el precio.
  await expect(page.getByRole('button', { name: 'Ver la ficha de Torta de chocolate con fudge' })).toContainText(/S\/\s?75\.00/);
  await expect(page.getByRole('button', { name: 'Ver la ficha de Pie de manzana' })).toContainText('Precio a consultar');
  // Al tocarla se abre la ficha completa.
  const torta = await ficha(page, 'Torta de chocolate con fudge');
  await expect(torta).toContainText(/S\/\s?75\.00/);
  await expect(torta.getByLabel('Tags')).toContainText('#repostería');
  await expect(await ficha(page, 'Pie de manzana')).toContainText('Precio a consultar');
  await cerrarFicha(page);
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tus fichas están listas para que las leas.');
});

test('N1: lo no confirmado se resalta y el dueño lo confirma o corrige la ficha', async ({ page }) => {
  await hastaLasFichas(page);
  const torta = await ficha(page, 'Torta de chocolate con fudge');
  await expect(torta.getByRole('note', { name: 'Por confirmar' })).toBeVisible();
  await torta.getByRole('button', { name: 'Es correcto' }).click();
  await expect(torta.getByRole('note', { name: 'Por confirmar' })).toHaveCount(0);
  await expect(torta).toContainText('Editada por ti (versión 2)');

  const pie = await ficha(page, 'Pie de manzana');
  await pie.getByRole('button', { name: 'Editar ficha' }).click();
  await pie.getByLabel(/Características/).fill('Solo una');
  await pie.getByRole('button', { name: 'Guardar ficha' }).click();
  await expect(pie.getByRole('alert')).toContainText('Características: Escribe al menos 3 características');

  await pie.getByLabel(/Características/).fill('Masa crocante\nRelleno de manzana\nPara 8 personas');
  await pie.getByLabel('Descripción').fill('Pie de manzana horneado cada mañana, con masa crocante y mucha fruta.');
  await pie.getByRole('button', { name: 'Guardar ficha' }).click();
  await expect(pie).toContainText('horneado cada mañana');
  await expect(pie).toContainText('Para 8 personas');
});

test('HU06: el dueño mueve un producto de sección y sigue con las imágenes', async ({ page }) => {
  await hastaLasFichas(page);
  await (await ficha(page, 'Pie de manzana')).getByLabel('Sección').selectOption({ label: 'Servicios' });
  await cerrarFicha(page);
  await expect(page.getByRole('region', { name: 'Sección Servicios' })).toContainText('Pie de manzana');
  await expect(page.getByRole('region', { name: 'Sección Productos' })).not.toContainText('Pie de manzana');

  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  await expect(page.getByRole('region', { name: 'Imágenes' })).toContainText('Las imágenes están listas para que las revises');
});

test('HU06: con "Otra…" el dueño crea una sección nueva y mueve ahí el producto', async ({ page }) => {
  await hastaLasFichas(page);
  const pie = await ficha(page, 'Pie de manzana');
  await pie.getByRole('combobox', { name: /^Sección/ }).selectOption({ label: 'Otra…' });
  await pie.getByLabel('Nombre de la sección nueva').fill('Postres fríos');
  await pie.getByRole('button', { name: 'Crear sección' }).click();
  await expect(pie.getByRole('combobox', { name: /^Sección/ }).locator('option:checked')).toHaveText('Postres fríos');
  await cerrarFicha(page);
  await expect(page.getByRole('region', { name: 'Sección Postres fríos' })).toContainText('Pie de manzana');
});

test('US-CRE-12: si una ficha falla, el dueño lo ve y reintenta sin volver a empezar', async ({ page }) => {
  await hastaLasFichas(page, 'velocidad=rapida&simular_fallo=ficha');
  const avance = page.getByRole('region', { name: 'Tu equipo' });
  await expect(avance).toContainText('No pudo terminar 1 de 3. Puedes pedirle que lo intente de nuevo.');
  await avance.getByRole('button', { name: 'Intentar de nuevo' }).click();
  await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('3 de 3 fichas escritas');
  await expect(avance).toContainText('Listo. Le pasó tus productos ordenados a «Escribe tus fichas».');
});
