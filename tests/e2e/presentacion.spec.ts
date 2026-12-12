import { expect, test, type Page } from '@playwright/test';
import { abrirFicha } from './ayudas.ts';

/**
 * La presentación de las fichas la decide el Estratega según el rubro
 * (editorial, vitrina, ficha técnica o cercana), y la identidad de la marca
 * viste el panel: cabecera con el sello, la paleta y las tipografías.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

async function crearNegocio(page: Page) {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Pie de manzana');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Tu marca espera tu visto bueno');
}

test('la cabecera lleva el nombre, el sello y la marca propuesta', async ({ page }) => {
  await crearNegocio(page);
  const cabecera = page.getByLabel('Cabecera de tu marca');
  await expect(cabecera).toContainText('Dulce Pacha');
  await expect(cabecera).not.toContainText('versión');
  await expect(page.getByRole('tablist', { name: 'Versiones de tu marca' })).toContainText('Versión 1');
  await expect(page.getByText('Tus fichas: Editorial, como revista.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Ficha de ejemplo' }).locator('[data-presentacion="editorial"]')).toBeVisible();
});

test('con la marca aprobada, las fichas salen con la presentación del Estratega', async ({ page }) => {
  await crearNegocio(page);
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('status')).toContainText('Tu marca quedó aprobada');
  await expect(page.getByLabel('Cabecera de tu marca')).not.toContainText('versión');
  const catalogo = page.getByRole('region', { name: 'Catálogo' });
  await expect(catalogo).toContainText('Presentación editorial, como revista.');
  const torta = await abrirFicha(page, 'Torta de chocolate con fudge');
  await expect(torta.locator('[data-presentacion="editorial"]')).toBeVisible();
  await expect(torta).toContainText('Lo que lo hace especial');
});

test('cada nueva versión puede traer otra presentación, y a mano el dueño elige la suya', async ({ page }) => {
  await crearNegocio(page);
  const pedirCambios = async (comentario: string) => {
    await page.getByRole('button', { name: 'Pedir cambios' }).click();
    await page.getByLabel('¿Qué te gustaría cambiar?').fill(comentario);
    await page.getByRole('button', { name: 'Enviar comentario' }).click();
  };
  await pedirCambios('Algo más fresco');
  await expect(page.getByText('Tus fichas: Vitrina comercial.')).toBeVisible();
  await pedirCambios('Más alegre');
  await expect(page.getByText('Tus fichas: Cercano y artesanal.')).toBeVisible();
  await pedirCambios('Tampoco');

  await page.getByRole('button', { name: 'Editar la marca a mano' }).click();
  await page.getByLabel('Cómo se presentan tus fichas').selectOption({ label: 'Ficha técnica' });
  await page.getByRole('button', { name: 'Usar mi versión' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  const torta = await abrirFicha(page, 'Torta de chocolate con fudge');
  await expect(torta.locator('[data-presentacion="tecnico"]')).toBeVisible();
  await expect(torta).toContainText('Especificaciones');
});
