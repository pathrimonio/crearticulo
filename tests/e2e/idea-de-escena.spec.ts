import { expect, test, type Page, abrirHerramienta } from './ayudas.ts';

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
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(40, 90, 160, 70);
    return lienzo.toDataURL('image/png').split(',')[1]!;
  });
  return Buffer.from(base64, 'base64');
}

test('la última idea de una escena queda en el campo para editarla, escribir otra encima o borrarla con la ✕', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  const foto = await fotoDeProducto(page);
  await page.getByLabel('Nombre del negocio').fill('Transportes Agua Dulce');
  await page.getByLabel('Frase que lo describe').fill('Carga segura en todo el norte');
  await page.getByLabel('Rubro').fill('Transporte');
  await page.getByLabel('Producto 1', { exact: true }).fill('Camión de carga');
  await page.getByLabel('Precio').first().fill('900');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'camion.png', mimeType: 'image/png', buffer: foto });
  await expect(page.getByRole('button', { name: 'Quitar la foto camion.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();

  const camion = page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: 'Camión de carga' });
  await abrirHerramienta(camion, 'Escenas con IA');
  const escenas = camion.getByRole('region', { name: 'Escenas con IA de Camión de carga' });
  await escenas.getByRole('button', { name: 'Crear escena' }).click();
  const campo = escenas.getByLabel(/Qué ambiente imaginas/);
  await expect(campo).toHaveValue('');
  await expect(escenas.getByRole('button', { name: 'Borrar la idea' })).toHaveCount(0);
  await escenas.getByText('Prefiero escribir mi idea').click();
  await campo.fill('Frente a la catedral de Trujillo');
  await escenas.getByRole('button', { name: /^Crear escena por US\$/ }).click();
  await expect(escenas.getByRole('img', { name: 'Escena 1 de Camión de carga' })).toBeVisible();

  // Al volver a abrir, la idea anterior ya está escrita y queda guardada en el navegador.
  await escenas.getByRole('button', { name: 'Crear escena' }).click();
  await expect(campo).toHaveValue('Frente a la catedral de Trujillo');
  await expect(escenas).toContainText('Es tu última idea');
  expect(await page.evaluate(() => Object.entries(localStorage).find(([k]) => k.startsWith('crearticulo:idea-de-escena:'))?.[1]))
    .toBe('Frente a la catedral de Trujillo');

  // Se puede editar encima.
  await campo.fill('Frente a la catedral de Trujillo, de noche');
  await expect(campo).toHaveValue('Frente a la catedral de Trujillo, de noche');

  // La ✕ la borra, y vacía se queda vacía.
  await escenas.getByRole('button', { name: 'Borrar la idea' }).click();
  await expect(campo).toHaveValue('');
  await escenas.getByRole('button', { name: 'Cancelar' }).click();
  await escenas.getByRole('button', { name: 'Crear escena' }).click();
  await expect(campo).toHaveValue('');
});
