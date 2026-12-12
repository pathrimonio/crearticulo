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

async function llegarAImagenes(page: Page) {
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
  return page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: 'Torta de chocolate con fudge' });
}

test('el dueño deshace, rehace y vuelve al original mientras edita la imagen', async ({ page }) => {
  const torta = await llegarAImagenes(page);
  const barra = torta.getByRole('toolbar', { name: 'Historial de cambios de Torta de chocolate con fudge' });
  const deshacer = barra.getByRole('button', { name: 'Deshacer' });
  const rehacer = barra.getByRole('button', { name: 'Rehacer' });
  const original = barra.getByRole('button', { name: 'Volver al original' });
  await expect(deshacer).toBeDisabled();
  await expect(rehacer).toBeDisabled();
  await expect(original).toBeDisabled();

  // Mientras prueba fondos, deshacer y rehacer actúan sobre lo que todavía no guardó.
  await torta.getByRole('button', { name: 'Recortar y poner fondo de marca' }).click();
  const fondos = torta.getByRole('radiogroup', { name: 'Fondo de marca para Torta de chocolate con fudge' });
  await fondos.getByRole('radio', { name: 'Repisa' }).click();
  await expect(torta.locator('[data-fondo="superficie"]')).toBeVisible();
  await deshacer.click();
  await expect(fondos.getByRole('radio', { name: 'Estudio' })).toHaveAttribute('aria-checked', 'true');
  await rehacer.click();
  await expect(fondos.getByRole('radio', { name: 'Repisa' })).toHaveAttribute('aria-checked', 'true');
  // También con el teclado.
  await page.keyboard.press('Control+z');
  await expect(fondos.getByRole('radio', { name: 'Estudio' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Control+Shift+z');
  await expect(fondos.getByRole('radio', { name: 'Repisa' })).toHaveAttribute('aria-checked', 'true');
  await torta.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(torta.getByRole('button', { name: 'Ajustar fondo y tamaño' })).toBeVisible();

  // Con lo guardado: quitar el recorte se deshace y vuelve con su fondo.
  await torta.getByRole('button', { name: 'Quitar recorte' }).click();
  await expect(torta.locator('[data-fondo]')).toHaveCount(0);
  await deshacer.click();
  await expect(torta.locator('[data-fondo="superficie"]')).toBeVisible();
  await rehacer.click();
  await expect(torta.locator('[data-fondo]')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(torta.locator('[data-fondo="superficie"]')).toBeVisible();

  // Volver al original deja la imagen como la preparó el Diseñador, y también se deshace.
  await expect(original).toBeEnabled();
  await original.click();
  await expect(torta.locator('[data-fondo]')).toHaveCount(0);
  await expect(original).toBeDisabled();
  await deshacer.click();
  await expect(torta.locator('[data-fondo="superficie"]')).toBeVisible();
});

test('en el celular, deshacer y rehacer se tocan sin errar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const torta = await llegarAImagenes(page);
  const barra = torta.getByRole('toolbar', { name: 'Historial de cambios de Torta de chocolate con fudge' });
  for (const nombre of ['Deshacer', 'Rehacer', 'Volver al original']) {
    const boton = barra.getByRole('button', { name: nombre });
    await expect(boton).toBeVisible();
    expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});
