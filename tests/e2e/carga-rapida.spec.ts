import { expect, test, type Page, abrirHerramienta } from './ayudas.ts';

/**
 * Menos fricción al cargar lo que vende: varias fotos a la vez o una lista
 * pegada, en un carrusel de tarjetas con nombre, descripción y foto. Y en las
 * escenas, el dueño elige un estilo con un toque en vez de escribirlo.
 */

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

async function foto(page: Page, color: string): Promise<Buffer> {
  const base64 = await page.evaluate((c) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 200;
    lienzo.height = 200;
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#F4F1EC';
    ctx.fillRect(0, 0, 200, 200);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(100, 110, 60, 0, Math.PI * 2);
    ctx.fill();
    return lienzo.toDataURL('image/png').split(',')[1]!;
  }, color);
  return Buffer.from(base64, 'base64');
}

async function elNegocio(page: Page) {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
}

test('varias fotos a la vez: una tarjeta por foto, con el nombre del archivo cuando lo dice', async ({ page }) => {
  await elNegocio(page);
  await page.getByLabel('Subir varias fotos a la vez').setInputFiles([
    { name: 'torta-de-chocolate.png', mimeType: 'image/png', buffer: await foto(page, '#5B3A29') },
    { name: 'IMG_20261211_181052.png', mimeType: 'image/png', buffer: await foto(page, '#C0392B') },
    { name: 'pie_de_manzana.png', mimeType: 'image/png', buffer: await foto(page, '#E0A458') },
  ]);
  // Cada tarjeta es un elemento directo del carrusel (las miniaturas de fotos van dentro).
  const tarjetas = page.getByRole('list', { name: 'Tus productos' }).locator(':scope > li');
  await expect(tarjetas).toHaveCount(3);
  await expect(page.getByLabel('Producto 1', { exact: true })).toHaveValue('Torta de chocolate');
  await expect(page.getByLabel('Producto 2', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Producto 3', { exact: true })).toHaveValue('Pie de manzana');
  await expect(page.getByRole('img', { name: 'Foto principal: pie_de_manzana.png' })).toBeVisible();

  // La foto sin nombre no se pierde: se pide el nombre antes de seguir.
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('alert')).toContainText('Ponle nombre al producto 2: tiene foto pero no nombre.');
  await page.getByLabel('Producto 2', { exact: true }).fill('Alfajores');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toBeVisible();
});

test('pegar una lista: un producto por línea, con su descripción y su precio', async ({ page }) => {
  await elNegocio(page);
  await page.getByRole('button', { name: 'Pegar una lista' }).click();
  await page.getByLabel('Tu lista de productos').fill('1. Torta de chocolate - Con fudge, para 12 personas - 75\n2. Pie de manzana - 48\n3. Alfajores');
  await page.getByRole('button', { name: 'Agregar a mis productos' }).click();
  await expect(page.getByRole('list', { name: 'Tus productos' }).locator(':scope > li')).toHaveCount(3);
  await expect(page.getByLabel('Producto 1', { exact: true })).toHaveValue('Torta de chocolate');
  await expect(page.getByLabel('Descripción del producto 1')).toHaveValue('Con fudge, para 12 personas');
  await expect(page.getByLabel('Precio').first()).toHaveValue('75');
  await expect(page.getByLabel('Producto 2', { exact: true })).toHaveValue('Pie de manzana');
  await expect(page.getByLabel('Precio').nth(1)).toHaveValue('48');
  await expect(page.getByLabel('Producto 3', { exact: true })).toHaveValue('Alfajores');
  await expect(page.getByLabel('Tu lista de productos')).toHaveCount(0);
});

test('escenas con IA: el dueño elige un estilo de foto de su rubro en vez de escribirlo', async ({ page }) => {
  await elNegocio(page);
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta.png', mimeType: 'image/png', buffer: await foto(page, '#5B3A29') });
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();

  const torta = page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: 'Torta de chocolate' });
  await abrirHerramienta(torta, 'Escenas con IA');
  const escenas = torta.getByRole('region', { name: 'Escenas con IA de Torta de chocolate' });
  await escenas.getByRole('button', { name: 'Crear escena' }).click();

  const estilos = escenas.getByRole('list', { name: 'Estilos de foto' });
  // Primero "Lo elige tu equipo" y después los de repostería, con un ejemplo con su producto.
  await expect(estilos.getByRole('listitem').first()).toContainText('Lo elige tu equipo');
  await expect(estilos.getByRole('listitem').nth(1)).toContainText('Con sus ingredientes');
  await expect(estilos.getByRole('listitem').nth(1)).toContainText('Torta de chocolate con sus ingredientes frescos alrededor.');
  await expect(escenas.getByRole('radio', { name: /Lo elige tu equipo/ })).toBeChecked();
  // La idea escrita queda guardada aparte, por si la prefiere.
  await expect(escenas.getByLabel(/Qué ambiente imaginas/)).toBeHidden();

  await escenas.getByRole('button', { name: /Ver más estilos/ }).click();
  await expect(estilos).toContainText('Luces de neón');
  await estilos.getByText('Con sus ingredientes', { exact: true }).click();
  await expect(escenas.getByRole('radio', { name: /Con sus ingredientes/ })).toBeChecked();
  await escenas.getByRole('button', { name: /^Crear escena por US\$/ }).click();
  await expect(escenas.getByRole('img', { name: 'Escena 1 de Torta de chocolate' })).toBeVisible();
});
