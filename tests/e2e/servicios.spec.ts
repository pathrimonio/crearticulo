import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

test('el alta admite servicios, sin foto ni precio, y la muestra los marca', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Uñas Carla');
  await page.getByLabel('Frase que lo describe').fill('Manicure y pedicure a domicilio en Lima');
  await page.getByLabel('Rubro').fill('Belleza');
  await page.getByLabel('Tipo 1').selectOption('servicio');
  await page.getByLabel('Servicio 1', { exact: true }).fill('Manicure a domicilio');
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Esmalte en gel');
  await page.getByLabel('Precio').nth(1).fill('S/ 30');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();

  const pagina = page.getByRole('region', { name: 'Página de catálogo de muestra' });
  await expect(pagina).toContainText('Manicure a domicilio');
  await expect(pagina).toContainText('Servicio');
  await expect(pagina).toContainText('Consultar precio');
  await expect(pagina).toContainText(/S\/\s?30\.00/);
});

test('un precio que no es número se explica en español, en la fila correcta', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Uñas Carla');
  await page.getByLabel('Frase que lo describe').fill('Manicure a domicilio');
  await page.getByLabel('Rubro').fill('Belleza');
  await page.getByLabel('Producto 1', { exact: true }).fill('Esmalte en gel');
  await page.getByLabel('Precio').first().fill('a consultar');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();

  const alerta = page.getByRole('alert');
  await expect(alerta).toContainText('Producto 1 (Esmalte en gel), precio: Escribe el precio solo con números');
  await expect(alerta).not.toContainText(/expected|received|nan/i);
});
