import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Una foto de producto de prueba: un círculo café sobre un fondo claro y parejo. */
async function fotoDeProducto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 240;
    lienzo.height = 240;
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#F4F1EC';
    ctx.fillRect(0, 0, 240, 240);
    ctx.fillStyle = '#5B3A29';
    ctx.beginPath();
    ctx.arc(120, 130, 70, 0, Math.PI * 2);
    ctx.fill();
    return lienzo.toDataURL('image/png').split(',')[1]!;
  });
  return Buffer.from(base64, 'base64');
}

test('el dueño recorta su producto en el navegador, prueba fondos de su marca y lo guarda', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  const foto = await fotoDeProducto(page);
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta.png', mimeType: 'image/png', buffer: foto });
  await expect(page.getByRole('button', { name: 'Quitar la foto torta.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();

  const torta = page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: 'Torta de chocolate con fudge' });
  await torta.getByRole('button', { name: 'Recortar y poner fondo de marca' }).click();
  const fondos = torta.getByRole('radiogroup', { name: 'Fondo de marca para Torta de chocolate con fudge' });
  await expect(fondos.getByRole('radio', { name: 'Estudio' })).toHaveAttribute('aria-checked', 'true');
  // Mientras prueba fondos, no decide la imagen.
  await expect(torta.getByRole('button', { name: 'Aprobar' })).toHaveCount(0);

  await fondos.getByRole('radio', { name: 'Repisa' }).click();
  await expect(torta.locator('[data-fondo="superficie"]')).toBeVisible();
  await torta.getByRole('button', { name: 'Guardar', exact: true }).click();

  await expect(torta.getByRole('button', { name: 'Ajustar fondo y tamaño' })).toBeVisible();
  await expect(torta.locator('[data-fondo="superficie"]')).toBeVisible();
  await expect(torta.getByRole('figure', { name: 'Imagen de Torta de chocolate con fudge' })).toContainText(/S\/\s?75\.00/);

  await torta.getByRole('button', { name: 'Ajustar fondo y tamaño' }).click();
  await torta.getByRole('radio', { name: 'Color de acento' }).click();
  await torta.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(torta.locator('[data-fondo="color"]')).toBeVisible();

  await torta.getByRole('button', { name: 'Quitar recorte' }).click();
  await expect(torta.getByRole('button', { name: 'Recortar y poner fondo de marca' })).toBeVisible();
  await expect(torta.locator('[data-fondo]')).toHaveCount(0);
  await torta.getByRole('button', { name: 'Aprobar' }).click();
  await expect(torta).toContainText('Aprobada');
});

test('el dueño agranda y mueve el producto recortado, y queda así al volver', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  const foto = await fotoDeProducto(page);
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta.png', mimeType: 'image/png', buffer: foto });
  await expect(page.getByRole('button', { name: 'Quitar la foto torta.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();

  const torta = page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: 'Torta de chocolate con fudge' });
  await torta.getByRole('button', { name: 'Recortar y poner fondo de marca' }).click();
  const producto = torta.getByRole('figure', { name: 'Imagen de Torta de chocolate con fudge' }).locator('[data-fondo] img');
  await expect(torta.getByRole('button', { name: 'Centrar' })).toBeDisabled();

  await torta.getByRole('slider', { name: 'Tamaño' }).fill('130');
  await expect(producto).toHaveAttribute('data-posicion', '0,0,1.3');
  await torta.getByRole('button', { name: 'Mover a la derecha' }).click();
  await torta.getByRole('button', { name: 'Mover arriba' }).click();
  await expect(producto).toHaveAttribute('data-posicion', '0.05,-0.05,1.3');

  // Arrastrar el producto lo corre hacia la izquierda.
  await producto.scrollIntoViewIfNeeded();
  const caja = (await producto.boundingBox())!;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width / 2 - 40, caja.y + caja.height / 2, { steps: 5 });
  await page.mouse.up();
  const tras = (await producto.getAttribute('data-posicion'))!.split(',').map(Number);
  expect(tras[0]).toBeLessThan(0.05);
  expect(tras[1]).toBeCloseTo(-0.05, 2);

  await torta.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(torta.getByRole('button', { name: 'Ajustar fondo y tamaño' })).toBeVisible();
  await expect(producto).toHaveAttribute('data-posicion', tras.join(','));

  // Al volver a ajustar, arranca donde quedó; Centrar lo devuelve al medio.
  await torta.getByRole('button', { name: 'Ajustar fondo y tamaño' }).click();
  await expect(torta.getByRole('slider', { name: 'Tamaño' })).toHaveValue('130');
  await torta.getByRole('button', { name: 'Centrar' }).click();
  await expect(torta.getByRole('slider', { name: 'Tamaño' })).toHaveValue('100');
  await torta.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(torta.getByRole('button', { name: 'Ajustar fondo y tamaño' })).toBeVisible();
  await expect(torta.locator('img[data-posicion]')).toHaveCount(0);
});
