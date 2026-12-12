import { expect, test, type Page } from '@playwright/test';
import { abrirHerramienta } from './ayudas.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Una foto de producto de prueba: un círculo café sobre un fondo claro. */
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

test('el dueño elige el nivel de detalle con su costo, crea una escena con IA y la usa en el catálogo', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  const foto = await fotoDeProducto(page);
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta.png', mimeType: 'image/png', buffer: foto });
  await expect(page.getByRole('button', { name: 'Quitar la foto torta.png' })).toBeVisible();

  // Cada nivel muestra su modelo y lo que cuesta por producto antes de elegir.
  const niveles = page.getByRole('radiogroup', { name: 'Nivel de detalle' });
  await expect(niveles.getByRole('radio', { name: 'Detallado' })).toHaveAttribute('aria-checked', 'true');
  await expect(niveles).toContainText('Con 3 escenas, unos');
  await expect(niveles).toContainText('gemini-4-hydrogen');
  await expect(niveles).toContainText('Ficha: gratis');
  await niveles.getByRole('radio', { name: 'Máximo' }).click();
  await expect(niveles.getByRole('radio', { name: 'Máximo' })).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();

  const imagenes = page.getByRole('region', { name: 'Imágenes' });
  await expect(imagenes).toContainText('Nivel de detalle: Máximo.');

  const torta = imagenes.getByRole('article', { name: 'Torta de chocolate con fudge' });
  await abrirHerramienta(torta, 'Escenas con IA');
  const escenas = torta.getByRole('region', { name: 'Escenas con IA de Torta de chocolate con fudge' });
  await expect(escenas).toContainText('Quedan 3 de 3');
  await escenas.getByRole('button', { name: 'Crear escena' }).click();
  await escenas.getByLabel(/Qué ambiente imaginas/).fill('Sobre una mesa de madera, luz de tarde');
  await escenas.getByRole('button', { name: /^Crear escena por US\$/ }).click();

  await expect(escenas.getByRole('img', { name: 'Escena 1 de Torta de chocolate con fudge' })).toBeVisible();
  await expect(escenas).toContainText('Quedan 2 de 3');

  await escenas.getByRole('button', { name: 'Usar la escena 1 en el catálogo' }).click();
  await expect(torta.locator('figure[data-escena]')).toBeVisible();
  await expect(torta.getByRole('img', { name: 'Torta de chocolate con fudge en una escena de tu marca' })).toBeVisible();

  await escenas.getByRole('button', { name: 'Dejar de usar la escena 1' }).click();
  await expect(torta.locator('figure[data-escena]')).toHaveCount(0);

  // El nivel se puede cambiar después, desde la misma pantalla.
  await imagenes.getByRole('button', { name: 'Cambiar nivel' }).click();
  await imagenes.getByRole('radiogroup', { name: 'Nivel de detalle' }).getByRole('radio', { name: 'Rápido' }).click();
  await imagenes.getByRole('button', { name: 'Listo' }).click();
  await expect(imagenes).toContainText('Nivel de detalle: Rápido.');
});
