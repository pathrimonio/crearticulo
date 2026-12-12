import { expect, test } from '@playwright/test';
import { abrirFicha, abrirPestana, cerrarFicha } from './ayudas.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

test('US-CRE-21: descripción, producto de marca y fotos de la marca que el dueño elige', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Celulares Ana');
  await page.getByLabel('Frase que lo describe').fill('Celulares y accesorios con garantía');
  await page.getByLabel('Rubro').fill('Tecnología');
  await page.getByLabel('Producto 1', { exact: true }).fill('Celular A15');
  await page.getByLabel('Precio').first().fill('699');
  await page.getByLabel('Descripción del producto 1').fill('Equipo nuevo, liberado, con cargador.');
  await page.getByLabel(/Es un producto de marca comercial/).first().check();
  await page.getByLabel('Marca y modelo').fill('Samsung Galaxy A15');
  await page.getByLabel(/Página del producto en el sitio de la marca/).fill('https://www.samsung.com/pe/a15/');
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Funda artesanal');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();

  const ficha = await abrirFicha(page, 'Celular A15');
  await expect(ficha).toContainText('Equipo nuevo, liberado, con cargador.');
  await expect(ficha).toContainText('Lo encontramos en samsung.com');
  const fotos = ficha.getByRole('region', { name: 'Fotos de la marca de Celular A15' });
  await expect(fotos).toContainText('Datos tomados de samsung.com');
  await expect(fotos.getByRole('img')).toHaveCount(2);
  await expect(fotos).toContainText('Sitio de la marca');
  await fotos.getByRole('button', { name: 'Usar esta foto' }).first().click();
  await expect(fotos).toContainText('Usaremos esta foto');
  await expect(fotos.getByRole('button', { name: 'Usar esta foto' })).toHaveCount(1);

  // La funda no es de marca: no se busca nada para ella.
  const funda = await abrirFicha(page, 'Funda artesanal');
  await expect(funda).toContainText('Funda artesanal');
  await expect(funda.getByRole('region', { name: /Fotos de la marca/ })).toHaveCount(0);
});

test('US-CRE-21: un enlace sin https se explica en español', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Celulares Ana');
  await page.getByLabel('Frase que lo describe').fill('Celulares y accesorios');
  await page.getByLabel('Rubro').fill('Tecnología');
  await page.getByLabel('Producto 1', { exact: true }).fill('Celular A15');
  await page.getByLabel(/Es un producto de marca comercial/).check();
  await page.getByLabel(/Página del producto en el sitio de la marca/).fill('http://samsung.com/a15');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('alert')).toContainText('Producto 1 (Celular A15), enlace de la marca: El enlace debe empezar con https://');
});

test('Solo con la marca y el modelo, el dueño elige su foto y ve lo que va costando', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Celulares Ana');
  await page.getByLabel('Frase que lo describe').fill('Celulares y accesorios con garantía');
  await page.getByLabel('Rubro').fill('Tecnología');
  await page.getByLabel('Producto 1', { exact: true }).fill('Audífonos inalámbricos');
  await page.getByLabel(/Es un producto de marca comercial/).check();
  await page.getByLabel('Marca y modelo').fill('Sony WH-1000XM5');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();

  const ficha = await abrirFicha(page, 'Audífonos inalámbricos');
  const fotos = ficha.getByRole('region', { name: 'Fotos de la marca de Audífonos inalámbricos' });
  await expect(fotos).toContainText('Datos tomados de sony.com');
  await expect(fotos).toContainText('Elige la foto del producto que tienes');
  await expect(fotos.getByRole('img')).toHaveCount(3);
  await fotos.getByRole('button', { name: 'Usar esta foto' }).nth(1).click();
  await expect(fotos).toContainText('Usaremos esta foto');
  await expect(fotos).not.toContainText('Elige la foto del producto que tienes');

  await cerrarFicha(page);
  await abrirPestana(page, 'Costos');
  const costos = page.getByRole('region', { name: 'Costos' });
  await expect(costos).toContainText('Tavily, búsquedas');
  await expect(costos).toContainText('Gemini, textos');
  await expect(costos.getByTestId('costo-total')).toContainText('US$');
  await expect(costos).toContainText('los montos son de ejemplo');
});
