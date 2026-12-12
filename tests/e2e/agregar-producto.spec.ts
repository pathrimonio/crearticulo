import { abrirFicha, expect, test, type Page } from './ayudas.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Un negocio con 2 productos y 1 servicio, con la marca aprobada y las fichas escritas. */
async function hastaElCatalogo(page: Page, extra = '') {
  await page.goto(`/?velocidad=rapida${extra}`);
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Pie de manzana');
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  const catalogo = page.getByRole('region', { name: 'Catálogo' });
  await expect(catalogo).toContainText('3 de 3 fichas escritas');
  return catalogo;
}

test('el dueño registra un producto nuevo en una sección y recibe su ficha como los demás', async ({ page }) => {
  const catalogo = await hastaElCatalogo(page);
  const boton = catalogo.getByRole('button', { name: 'Agregar producto' });
  await boton.click();
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
  const formulario = catalogo.getByRole('form', { name: 'Agregar un producto o servicio' });
  await expect(formulario.getByLabel('Nombre')).toBeFocused();

  // Sin nombre no se agrega; un precio que no es número se corrige.
  await formulario.getByLabel('Precio').fill('treinta');
  await formulario.getByLabel('Nombre').fill('Cheesecake de maracuyá');
  await formulario.getByRole('button', { name: 'Agregar al catálogo' }).click();
  await expect(formulario.getByRole('alert')).toContainText('Escribe el precio con números');
  await formulario.getByLabel('Precio').fill('S/ 48,50');
  await formulario.getByLabel('Sección').selectOption({ label: 'Productos' });

  // Sin foto no se agrega: "Subir foto" va primero y, si no tiene, la buscamos con el nombre y la descripción.
  await formulario.getByRole('button', { name: 'Agregar al catálogo' }).click();
  await expect(formulario.getByRole('alert')).toContainText('Falta la foto');
  const foto = formulario.getByRole('group', { name: 'Foto' });
  await expect(foto.getByText('Subir foto')).toBeVisible();
  await formulario.getByLabel('Qué es, cómo es, qué incluye').fill('Cheesecake frío con coulis de maracuyá');
  await foto.getByRole('button', { name: 'No tengo foto: búscala' }).click();
  const encontradas = foto.getByRole('list', { name: 'Fotos encontradas' });
  await expect(encontradas.getByRole('button')).toHaveCount(4);
  await encontradas.getByRole('button', { name: 'Usar la foto 2, de www.ejemplo.com (Google · Del sitio de origen)' }).click();
  await expect(foto).toContainText('Foto de internet, de www.ejemplo.com');
  await expect(foto.getByRole('img', { name: 'Foto de Cheesecake de maracuyá' })).toBeVisible();
  await formulario.getByRole('button', { name: 'Agregar al catálogo' }).click();

  await expect(formulario).toBeHidden();
  await expect(catalogo.getByRole('status')).toContainText('Agregaste Cheesecake de maracuyá');
  await expect(catalogo).toContainText('4 de 4 fichas escritas');
  const productos = page.getByRole('region', { name: 'Sección Productos' });
  await expect(productos.getByRole('button', { name: 'Ver la ficha de Cheesecake de maracuyá' })).toContainText(/S\/\s?48\.50/);
  await expect(catalogo.getByRole('button', { name: 'Seguir con las imágenes' })).toBeVisible();

  // Queda guardado.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('4 de 4 fichas escritas');
});

test('el dueño elige varias fotos de internet: la primera es la principal y las otras se ven en su ficha', async ({ page }) => {
  const catalogo = await hastaElCatalogo(page);
  await catalogo.getByRole('button', { name: 'Agregar producto' }).click();
  const formulario = catalogo.getByRole('form', { name: 'Agregar un producto o servicio' });
  await formulario.getByLabel('Nombre').fill('Cheesecake de maracuyá');
  await formulario.getByLabel('Qué es, cómo es, qué incluye').fill('Cheesecake frío con coulis de maracuyá');
  const foto = formulario.getByRole('group', { name: 'Foto' });
  await foto.getByRole('button', { name: 'No tengo foto: búscala' }).click();
  const encontradas = foto.getByRole('list', { name: 'Fotos encontradas' });
  const segunda = encontradas.getByRole('button', { name: /^Usar la foto 2,/ });
  const tercera = encontradas.getByRole('button', { name: /^Usar la foto 3,/ });
  await segunda.click();
  await tercera.click();
  await expect(segunda).toHaveAttribute('aria-pressed', 'true');
  await expect(tercera).toHaveAttribute('aria-pressed', 'true');
  await expect(foto).toContainText('La otra se ve en su ficha.');
  await expect(foto.getByRole('img', { name: 'Foto de Cheesecake de maracuyá' })).toBeVisible();
  await expect(foto.getByRole('img', { name: 'Foto 2 de Cheesecake de maracuyá' })).toBeVisible();
  // Tocar una elegida la suelta; volver a tocarla la suma al final.
  await tercera.click();
  await expect(tercera).toHaveAttribute('aria-pressed', 'false');
  await tercera.click();
  await formulario.getByRole('button', { name: 'Agregar al catálogo' }).click();
  await expect(formulario).toBeHidden();
  await expect(catalogo).toContainText('4 de 4 fichas escritas');

  // En su ficha, la principal y una tira para ver la otra.
  const ficha = await abrirFicha(page, 'Cheesecake de maracuyá');
  const fotos = ficha.getByRole('group', { name: 'Fotos de Cheesecake de maracuyá' });
  await expect(fotos.getByRole('button')).toHaveCount(2);
  await expect(fotos.getByRole('button', { name: 'Ver la foto principal de Cheesecake de maracuyá' })).toHaveAttribute('aria-pressed', 'true');
  await fotos.getByRole('button', { name: 'Ver la foto 2 de Cheesecake de maracuyá' }).click();
  await expect(ficha.getByRole('img', { name: 'Foto 2 de Cheesecake de maracuyá' })).toBeVisible();
});

test('en el celular el formulario entra en la pantalla y sus botones se tocan bien', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const catalogo = await hastaElCatalogo(page);
  const boton = catalogo.getByRole('button', { name: 'Agregar producto' });
  expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await boton.click();
  const formulario = catalogo.getByRole('form', { name: 'Agregar un producto o servicio' });
  const caja = (await formulario.boundingBox())!;
  expect(caja.x).toBeGreaterThanOrEqual(0);
  expect(caja.x + caja.width).toBeLessThanOrEqual(390);
  for (const nombre of ['Producto', 'Servicio']) {
    expect((await formulario.getByRole('radio', { name: nombre }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await formulario.getByRole('button', { name: 'Cancelar' }).click();
  await expect(formulario).toBeHidden();
});

test('si la búsqueda no encuentra la foto, se puede crear con IA sin salir del formulario', async ({ page }) => {
  const catalogo = await hastaElCatalogo(page, '&simular_fallo=fotos');
  await catalogo.getByRole('button', { name: 'Agregar producto' }).click();
  const formulario = catalogo.getByRole('form', { name: 'Agregar un producto o servicio' });
  const foto = formulario.getByRole('group', { name: 'Foto' });

  // Sin nombre no hay qué buscar.
  await foto.getByRole('button', { name: 'No tengo foto: búscala' }).click();
  await expect(foto.getByRole('alert')).toContainText('Escribe primero el nombre');
  await formulario.getByLabel('Nombre').fill('Alfajor de pecanas');
  await foto.getByRole('button', { name: 'No tengo foto: búscala' }).click();
  await expect(foto).toContainText('No encontramos fotos de');
  await foto.getByRole('button', { name: 'Crear la foto con IA' }).click();
  await expect(foto).toContainText('La creamos con IA al agregarlo');
  await formulario.getByRole('button', { name: 'Agregar al catálogo' }).click();
  await expect(formulario).toBeHidden();
  await expect(catalogo.getByRole('status')).toContainText('Agregaste Alfajor de pecanas');
});
