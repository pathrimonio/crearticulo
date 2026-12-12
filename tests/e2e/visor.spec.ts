import { expect, test, type Page } from '@playwright/test';
import { abrirHerramienta } from './ayudas.ts';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

async function fotoDeProducto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 240;
    lienzo.height = 240;
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#F4F1EC';
    ctx.fillRect(0, 0, 240, 240);
    ctx.fillStyle = '#C62828';
    ctx.fillRect(40, 90, 160, 70);
    return lienzo.toDataURL('image/png').split(',')[1]!;
  });
  return Buffer.from(base64, 'base64');
}

test('en el celular, tocar una escena la abre en pantalla completa dentro de la app, con usar, descargar y cerrar', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  const foto = await fotoDeProducto(page);
  await page.getByLabel('Nombre del negocio').fill('Transportes Agua Dulce');
  await page.getByLabel('Frase que lo describe').fill('Transporte de mercancías en todo el norte del Perú');
  await page.getByLabel('Rubro').fill('Transporte');
  await page.getByLabel('Producto 1', { exact: true }).fill('Transporte Chiclayo - Trujillo');
  await page.getByLabel('Precio').first().fill('12');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'camion.png', mimeType: 'image/png', buffer: foto });
  await expect(page.getByRole('button', { name: 'Quitar la foto camion.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();

  const nombre = 'Transporte Chiclayo - Trujillo';
  const ficha = page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: nombre });
  await abrirHerramienta(ficha, 'Escenas con IA');
  const escenas = ficha.getByRole('region', { name: `Escenas con IA de ${nombre}` });
  await escenas.getByRole('button', { name: 'Crear escena' }).click();
  await escenas.getByRole('button', { name: /^Crear escena por US\$/ }).click();
  await expect(escenas.getByRole('img', { name: `Escena 1 de ${nombre}` })).toBeVisible();

  const paginasAntes = page.context().pages().length;
  await escenas.getByRole('button', { name: 'Ver la escena 1 en pantalla completa' }).click();
  const visor = page.getByRole('dialog', { name: `Escenas de ${nombre}` });
  await expect(visor).toBeVisible();
  await expect(visor.getByRole('img', { name: `Escena 1 de ${nombre} en pantalla completa` })).toBeVisible();
  // No abre otra pestaña ni sale de la app.
  expect(page.context().pages().length).toBe(paginasAntes);
  expect(new URL(page.url()).host).toBe('localhost:4173');

  // La imagen ocupa el ancho del celular.
  const caja = await visor.getByRole('img').boundingBox();
  expect(caja!.width).toBeGreaterThan(300);

  // Usar desde el visor la pone en el catálogo.
  await visor.getByRole('button', { name: 'Usar la escena 1 en el catálogo' }).click();
  await expect(visor.getByRole('button', { name: 'Dejar de usar la escena 1' })).toBeVisible();
  await expect(ficha.locator('figure[data-escena]')).toHaveCount(1);

  // Descargar guarda el archivo sin salir de la página.
  const descarga = page.waitForEvent('download');
  await visor.getByRole('button', { name: 'Descargar' }).click();
  expect((await descarga).suggestedFilename()).toMatch(/^transporte-chiclayo-trujillo-escena-1\.(png|jpg|webp)$/);
  expect(new URL(page.url()).host).toBe('localhost:4173');

  // Se cierra con la X y también con Escape.
  await visor.getByRole('button', { name: 'Cerrar la imagen' }).click();
  await expect(visor).toHaveCount(0);
  await escenas.getByRole('button', { name: 'Ver la escena 1 en pantalla completa' }).click();
  await expect(visor).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(visor).toHaveCount(0);
});
