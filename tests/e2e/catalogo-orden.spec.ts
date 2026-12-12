import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Un negocio con 2 productos y 1 servicio, con la marca aprobada y las fichas escritas. */
async function hastaElCatalogo(page: Page) {
  await page.goto('/?velocidad=rapida');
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
  const catalogo = page.getByRole('region', { name: 'Catálogo' });
  await expect(catalogo).toContainText('3 de 3 fichas escritas');
  return catalogo;
}

test('el dueño ordena los productos y cambia el nombre, el precio y la insignia de uno', async ({ page }) => {
  const catalogo = await hastaElCatalogo(page);
  const productos = page.getByRole('region', { name: 'Sección Productos' });
  const tarjetas = productos.getByRole('button', { name: /^Ver la ficha de / });
  await expect(tarjetas.first()).toHaveAccessibleName('Ver la ficha de Torta de chocolate con fudge');

  await catalogo.getByRole('button', { name: 'Ordenar y editar etiquetas' }).click();
  const lista = productos.getByRole('list', { name: 'Productos en orden' });
  await expect(lista.getByRole('button', { name: 'Subir Torta de chocolate con fudge' })).toBeDisabled();
  await lista.getByRole('button', { name: 'Bajar Torta de chocolate con fudge' }).click();
  await expect(catalogo.getByText('Moviste Torta de chocolate con fudge al lugar 2', { exact: false })).toBeVisible();
  await expect(lista.getByRole('listitem').first()).toContainText('Pie de manzana');

  await lista.getByRole('button', { name: 'Editar la etiqueta de Pie de manzana' }).click();
  await lista.getByLabel('Nombre').fill('Pie de manzana casero');
  await lista.getByLabel('Precio').fill('32.50');
  await lista.getByRole('group', { name: 'Insignias sugeridas' }).getByRole('button', { name: 'Nuevo' }).click();
  await lista.getByRole('button', { name: 'Guardar etiqueta' }).click();
  await expect(lista.getByRole('listitem').first()).toContainText('Pie de manzana casero');
  await expect(lista.getByRole('listitem').first()).toContainText('Nuevo');

  await catalogo.getByRole('button', { name: 'Listo, ver el catálogo' }).click();
  await expect(tarjetas.first()).toHaveAccessibleName('Ver la ficha de Pie de manzana casero');
  await expect(tarjetas.first()).toContainText('Nuevo');
  await expect(tarjetas.first()).toContainText(/S\/\s?32\.50/);

  // El orden queda guardado.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Sección Productos' }).getByRole('button', { name: /^Ver la ficha de / }).first())
    .toHaveAccessibleName('Ver la ficha de Pie de manzana casero');
});

test('en el celular el modo de ordenar entra en la pantalla y usa flechas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const catalogo = await hastaElCatalogo(page);
  await catalogo.getByRole('button', { name: 'Ordenar y editar etiquetas' }).click();
  const lista = page.getByRole('region', { name: 'Sección Productos' }).getByRole('list', { name: 'Productos en orden' });
  await expect(lista.getByRole('button', { name: 'Bajar Torta de chocolate con fudge' })).toBeVisible();
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(0);
});
