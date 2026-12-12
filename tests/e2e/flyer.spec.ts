import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from './ayudas.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Una foto de producto ancho (como una placa madre): un rectángulo verde sobre un fondo claro y parejo. */
async function fotoDeProductoAncho(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 320;
    lienzo.height = 240;
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#F4F1EC';
    ctx.fillRect(0, 0, 320, 240);
    ctx.fillStyle = '#1F5130';
    ctx.fillRect(40, 85, 240, 90);
    return lienzo.toDataURL('image/png').split(',')[1]!;
  });
  return Buffer.from(base64, 'base64');
}

async function hastaElEditor(page: Page): Promise<Locator> {
  await hastaLasDescargas(page);
  return abrirEdicionPorCapas(page);
}

async function hastaLasDescargas(page: Page): Promise<void> {
  await page.goto('/?velocidad=rapida');
  const foto = await fotoDeProductoAncho(page);
  await page.getByLabel('Nombre del negocio').fill('Grupo Tecno');
  await page.getByLabel('Frase que lo describe').fill('Tecnología al mejor precio');
  await page.getByLabel('Rubro').fill('Tecnología');
  await page.getByLabel('Producto 1', { exact: true }).fill('Placa madre A88');
  await page.getByLabel('Precio').first().fill('155');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'placa.png', mimeType: 'image/png', buffer: foto });
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  await page.getByRole('button', { name: /Aprobar (la que falta|las \d+ que faltan)/ }).click();
  await page.getByRole('button', { name: 'Armar el catálogo' }).click();
  await expect(page.getByRole('region', { name: 'Descargas' })).toContainText('Todas tus descargas');
}

/** El editor por capas está en Imágenes, debajo del selector de arriba; Descargas lleva a él, en Flyer. */
async function abrirEdicionPorCapas(page: Page): Promise<Locator> {
  await page.getByRole('link', { name: 'Ir a la edición por capas' }).click();
  const flyer = page.getByRole('radiogroup', { name: 'Para usar en' }).getByRole('radio', { name: /^Flyer/ });
  await expect(flyer).toHaveAttribute('aria-checked', 'true');
  const editor = page.getByRole('region', { name: 'Edición por capas' });
  await expect(editor).toBeVisible();
  return editor;
}

/** Las referencias de diseño son una tarjeta plegada del panel de herramientas. */
async function abrirReferencias(editor: Locator): Promise<void> {
  await editor.locator('summary', { hasText: 'Referencias de diseño' }).click();
}

async function medidasDelJpg(page: Page, ruta: string): Promise<number[]> {
  const base64 = (await readFile(ruta)).toString('base64');
  return page.evaluate(async (b64) => {
    const imagen = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
    return [imagen.width, imagen.height];
  }, base64);
}

test('el flyer lleva la dirección del negocio, quita el fondo y la varita sugiere según la forma', async ({ page }) => {
  await hastaLasDescargas(page);

  // La dirección se agrega con los contactos y llega al flyer.
  await page.getByRole('button', { name: /Agregar contactos|Cambiar contactos/ }).click();
  await page.getByRole('textbox', { name: 'WhatsApp', exact: true }).fill('924 215 320');
  await page.getByLabel('Dirección del local', { exact: true }).fill('Jr. Alfonso Ugarte 493');
  await page.getByRole('button', { name: 'Guardar contactos' }).click();
  await expect(page.getByRole('list', { name: 'Contactos que salen en las piezas' })).toContainText('Jr. Alfonso Ugarte 493');
  const editor = await abrirEdicionPorCapas(page);

  await expect(editor.getByRole('img', { name: 'Flyer de Placa madre A88. Toca una parte para elegirla.' })).toBeVisible();
  const capas = editor.getByRole('list', { name: 'Capas del flyer' });
  await editor.getByRole('button', { name: 'Poner otra vez los datos del negocio' }).click();
  await capas.getByRole('button', { name: 'Dirección', exact: true }).click();
  await expect(editor.getByLabel('Texto', { exact: true })).toHaveValue('Jr. Alfonso Ugarte 493');

  // Sin quitar el fondo, la varita propone primero usar la imagen completa.
  await editor.getByRole('button', { name: 'Varita: sugerir diseños' }).click();
  const sugerencias = editor.getByRole('group', { name: 'Diseños que sugiere la varita' });
  await expect(sugerencias.getByRole('button')).toHaveCount(4); // 3 diseños y cerrar
  await expect(sugerencias.getByRole('button', { name: /^Usar el diseño Foto con marca/ })).toBeVisible();
  await sugerencias.getByRole('button', { name: 'Cerrar sugerencias' }).click();

  // Quitar el fondo se hace en el navegador; luego la varita ve un producto ancho.
  await editor.getByRole('button', { name: 'Quitar fondo' }).click();
  await expect(editor.getByLabel('Sin el fondo de la foto')).toBeChecked();
  await editor.getByRole('button', { name: 'Varita: sugerir diseños' }).click();
  await expect(sugerencias).toContainText('Tu producto es ancho y bajo.');
  await sugerencias.getByRole('button', { name: /^Usar el diseño Banda/ }).click();
  await expect(editor.getByRole('status')).toContainText('Usaste el diseño Banda');
});

test('el dueño cambia el texto, la fuente y el color, y descarga el flyer en dos medidas', async ({ page }) => {
  const editor = await hastaElEditor(page);
  const capas = editor.getByRole('list', { name: 'Capas del flyer' });

  await capas.getByRole('button', { name: 'Nombre del producto', exact: true }).click();
  const panel = editor.getByRole('group', { name: 'Cambiar Nombre del producto' });
  await panel.getByLabel('Texto', { exact: true }).fill('OFERTA PLACA A88');
  // Las fuentes de la marca van primero, y avisa si se usa otra.
  const fuente = panel.getByLabel('Fuente');
  const deLaMarca = await fuente.locator('optgroup[label="Fuentes de tu marca"] option').allTextContents();
  expect(deLaMarca).toHaveLength(2);
  await fuente.selectOption('Pacifico');
  await expect(panel).toContainText('Esta fuente no es de tu marca');
  await panel.getByRole('radiogroup', { name: 'Color del texto' }).getByRole('radio', { name: 'Negro' }).click();
  await expect(panel.getByRole('radiogroup', { name: 'Color del texto' }).getByRole('radio', { name: 'Negro' })).toHaveAttribute('aria-checked', 'true');

  // Deshacer vuelve al color de antes.
  await editor.getByRole('button', { name: 'Deshacer' }).click();
  await expect(panel.getByRole('radiogroup', { name: 'Color del texto' }).getByRole('radio', { name: 'Negro' })).toHaveAttribute('aria-checked', 'false');
  // Rehacer lo vuelve a poner, y Ctrl+Z lo deshace otra vez.
  await editor.getByRole('button', { name: 'Rehacer' }).click();
  await expect(panel.getByRole('radiogroup', { name: 'Color del texto' }).getByRole('radio', { name: 'Negro' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Control+z');
  await expect(panel.getByRole('radiogroup', { name: 'Color del texto' }).getByRole('radio', { name: 'Negro' })).toHaveAttribute('aria-checked', 'false');

  const [post] = await Promise.all([page.waitForEvent('download'), editor.getByRole('button', { name: /^Descargar flyer \(post cuadrado/ }).click()]);
  expect(post.suggestedFilename()).toBe('catalogo-grupo-tecno-placa-madre-a88-flyer-post-cuadrado.jpg');
  expect(await medidasDelJpg(page, (await post.path())!)).toEqual([1080, 1080]);

  await editor.getByLabel('Medida').selectOption('historia');
  const [historia] = await Promise.all([page.waitForEvent('download'), editor.getByRole('button', { name: /^Descargar flyer \(historia/ }).click()]);
  expect(await medidasDelJpg(page, (await historia.path())!)).toEqual([1080, 1920]);

  // El diseño queda guardado en el navegador: al volver, sigue el texto cambiado.
  await page.reload();
  const otraVez = await abrirEdicionPorCapas(page);
  await otraVez.getByRole('list', { name: 'Capas del flyer' }).getByRole('button', { name: 'Nombre del producto', exact: true }).click();
  await expect(otraVez.getByLabel('Texto', { exact: true })).toHaveValue('OFERTA PLACA A88');
});

test('el editor sugiere solo diseños de su rubro y de internet, y subir uno propio es opcional', async ({ page }) => {
  const editor = await hastaElEditor(page);
  await abrirReferencias(editor);
  const referencias = editor.getByRole('group', { name: 'Referencias de tu rubro' });
  await expect(editor).toContainText('Sugerencias para tecnología');
  await expect(referencias.getByRole('button')).toHaveCount(4);

  // Una referencia propia del rubro: el precio va en una estrella de oferta.
  await referencias.getByRole('button', { name: /^Usar el diseño Oferta oscura/ }).click();
  await expect(editor.getByRole('status')).toContainText('Usaste la referencia Oferta oscura');
  const capas = editor.getByRole('list', { name: 'Capas del flyer' });
  await expect(capas.getByRole('button', { name: 'Estrella del precio', exact: true })).toBeVisible();
  await expect(capas.getByRole('button', { name: 'Nombre del producto', exact: true })).toBeVisible();

  // Las estructuras de los flyers mejor posicionados se buscan con un toque; antes dice cuánto cuesta.
  const buscar = editor.getByRole('button', { name: /^Buscar en internet · US\$ 0[.,]008/ });
  await expect(buscar).toBeVisible();
  await buscar.click();
  const deInternet = editor.getByRole('group', { name: 'Estructuras de flyers de internet' });
  await expect(deInternet.getByRole('button')).toHaveCount(2);
  await deInternet.getByRole('button', { name: /^Usar el diseño Puesto 1 en internet/ }).click();
  await expect(editor.getByRole('status')).toContainText('Usaste la estructura de un flyer de ejemplo de la demo');

  // Subir una referencia propia sigue disponible, como opción.
  await editor.getByText('¿Tienes un flyer que te guste? Súbelo (opcional)').click();
  const referencia = await fotoDeProductoAncho(page);
  await editor.getByLabel('Imagen de referencia').setInputFiles({ name: 'referencia.png', mimeType: 'image/png', buffer: referencia });
  await expect(editor.getByRole('status')).toContainText('Tomé el fondo');
  await expect(editor.getByRole('img', { name: 'Tu imagen de referencia' })).toBeVisible();

  // Deshacer vuelve al diseño de antes.
  await editor.getByRole('button', { name: 'Deshacer' }).click();
  await expect(editor.getByRole('status')).toBeVisible();
});

test('el selector de arriba cambia entre perfil, flyer y ficha; el flyer lleva un fondo de marca y otro logo', async ({ page }) => {
  const editor = await hastaElEditor(page);
  const usos = page.getByRole('radiogroup', { name: 'Para usar en' });
  // El selector va arriba de Deshacer y Rehacer.
  const arribaDelSelector = (await usos.boundingBox())!.y;
  expect(arribaDelSelector).toBeLessThan((await editor.getByRole('button', { name: 'Deshacer' }).boundingBox())!.y);
  // Ficha del catálogo: la misma ficha que se abre en el catálogo, con sus capas para cambiar cada parte.
  await usos.getByRole('radio', { name: /^Ficha del catálogo/ }).click();
  await expect(editor).toBeHidden();
  const ficha = page.getByRole('article', { name: /^Ficha de .+ en el editor$/ });
  await expect(ficha.locator('[data-presentacion]')).toBeVisible();
  const capasDeLaFicha = ficha.getByRole('list', { name: /^Capas de la ficha de/ });
  await expect(capasDeLaFicha.getByRole('button')).toHaveText([/^Foto/, /^Sección/, /^Nombre/, /^Descripción/, /^Características/, /^Precio/]);
  await capasDeLaFicha.getByRole('button', { name: /^Descripción/ }).click();
  await expect(ficha.getByLabel('Descripción')).toBeFocused();
  await ficha.getByRole('button', { name: 'Cancelar' }).click();
  // Perfil muestra la imagen como en el mosaico del catálogo, con sus herramientas y sus capas, en el mismo lugar.
  await usos.getByRole('radio', { name: /^Perfil/ }).click();
  await expect(ficha).toBeHidden();
  await expect(page.getByRole('tablist', { name: 'Herramientas de Placa madre A88' })).toBeVisible();
  const capasDelPerfil = page.getByRole('list', { name: 'Capas de la imagen de Placa madre A88' });
  await expect(capasDelPerfil.getByRole('button')).toHaveText([/^Foto/, /^Insignia/, /^Nombre/, /^Precio/]);
  await expect(page.getByRole('button', { name: /^Mantener la foto de fondo/ })).toHaveAttribute('aria-pressed', 'true');
  await usos.getByRole('radio', { name: /^Flyer/ }).click();
  await expect(editor).toBeVisible();

  // El fondo, como capa: uno de los fondos de marca.
  const capas = editor.getByRole('list', { name: 'Capas del flyer' });
  await capas.getByRole('button', { name: 'Fondo', exact: true }).click();
  await editor.getByLabel('Estilo').selectOption('marca');
  const fondos = editor.getByRole('radiogroup', { name: 'Fondo de marca' });
  await fondos.getByRole('radio', { name: 'Formas' }).click();
  await expect(fondos.getByRole('radio', { name: 'Formas' })).toHaveAttribute('aria-checked', 'true');
  await fondos.getByRole('radio', { name: 'Podio' }).click();
  await expect(fondos.getByRole('radio', { name: 'Podio' })).toHaveAttribute('aria-checked', 'true');

  // El logo se cambia solo para los diseños, y se puede volver al del negocio.
  await capas.getByRole('button', { name: /^(Logo|Iniciales del negocio)$/ }).click();
  const logo = await fotoDeProductoAncho(page);
  await editor.getByLabel('Subir otro logo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: logo });
  await expect(editor.getByRole('button', { name: /Quitar el logo que subí|Volver al logo del negocio/ })).toBeVisible();
});

test('en el celular el editor entra en la pantalla sin moverse de lado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const editor = await hastaElEditor(page);
  await editor.scrollIntoViewIfNeeded();
  const caja = await editor.boundingBox();
  expect(caja!.width).toBeLessThanOrEqual(390);
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(0);
  // Con la foto completa, la varita arranca con el diseño Foto con marca; elegir una capa abre su panel.
  await editor.getByRole('list', { name: 'Capas del flyer' }).getByRole('button', { name: 'Nombre del producto', exact: true }).click();
  await expect(editor.getByRole('group', { name: 'Cambiar Nombre del producto' })).toBeVisible();
});

test('al elegir o mover una capa aparece una papelera, y eliminarla se puede deshacer', async ({ page }) => {
  const editor = await hastaElEditor(page);
  const capas = editor.getByRole('list', { name: 'Capas del flyer' });
  await capas.getByRole('button', { name: 'Nombre del producto', exact: true }).click();
  const papelera = editor.getByRole('button', { name: 'Eliminar Nombre del producto' });
  await expect(papelera).toBeVisible();
  await papelera.click();
  await expect(capas.getByRole('button', { name: 'Nombre del producto', exact: true })).toHaveCount(0);
  await editor.getByRole('button', { name: 'Deshacer' }).click();
  await expect(capas.getByRole('button', { name: 'Nombre del producto', exact: true })).toBeVisible();

  // También con la tecla Suprimir, y en el celular la papelera se toca sin errar.
  await page.setViewportSize({ width: 390, height: 844 });
  await capas.getByRole('button', { name: 'Nombre del producto', exact: true }).click();
  expect((await papelera.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Delete');
  await expect(capas.getByRole('button', { name: 'Nombre del producto', exact: true })).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(capas.getByRole('button', { name: 'Nombre del producto', exact: true })).toBeVisible();
});
