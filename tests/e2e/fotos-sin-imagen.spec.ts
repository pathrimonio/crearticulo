import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

async function hastaLasImagenes(page: import('@playwright/test').Page) {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Transportes Andinos');
  await page.getByLabel('Frase que lo describe').fill('Carga segura por todo el sur');
  await page.getByLabel('Rubro').fill('Transporte');
  await page.getByLabel('Producto 1', { exact: true }).fill('Camión de carga');
  await page.getByLabel('Precio').first().fill('900');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  return page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: 'Camión de carga' });
}

test('un producto guardado sin foto: el dueño busca fotos en internet, elige una y su imagen de catálogo la usa', async ({ page }) => {
  const camion = await hastaLasImagenes(page);
  const foto = camion.getByRole('region', { name: 'Foto para Camión de carga' });
  await expect(foto).toContainText('Este producto no tiene foto');
  await expect(foto.getByLabel('Qué buscar')).toHaveValue('Camión de carga Transporte');
  await expect(foto).toContainText('Quedan 3 de 3');

  await foto.getByLabel('Qué buscar').fill('camión volvo fh rojo');
  await foto.getByRole('button', { name: 'Buscar fotos en internet' }).click();
  await expect(foto.getByRole('img', { name: 'Foto 1 encontrada de Camión de carga' })).toBeVisible();
  await expect(foto).toContainText('Quedan 2 de 3');

  await foto.getByRole('button', { name: 'Usar la foto 2 para Camión de carga' }).click();
  // El Diseñador prepara otra imagen con la foto elegida: ya no queda como "Sin foto".
  await expect(foto).toHaveCount(0);
  await expect(camion.getByRole('img', { name: 'Camión de carga', exact: true })).toBeVisible();
  await expect(camion).not.toContainText('Sin foto.');
});

test('un producto guardado sin foto: el dueño sube la suya, y si no es una imagen válida se le avisa', async ({ page }) => {
  const camion = await hastaLasImagenes(page);
  const foto = camion.getByRole('region', { name: 'Foto para Camión de carga' });
  await foto.getByLabel('Subir una foto de Camión de carga').setInputFiles({ name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
  await expect(foto.getByRole('alert')).toContainText('Sube una foto JPG, PNG o WEBP.');

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  await foto.getByLabel('Subir una foto de Camión de carga').setInputFiles({ name: 'camion.png', mimeType: 'image/png', buffer: png });
  await expect(foto).toHaveCount(0);
  await expect(camion.getByRole('img', { name: 'Camión de carga', exact: true })).toBeVisible();
});
