import { expect, test, type Page, abrirFicha, abrirPestana, cerrarFicha, esperarPestana } from '../e2e/ayudas.ts';

/**
 * Capturas de las pantallas para registrarlas en las fichas de interfaz del portal.
 * Corre en modo demo, con los mismos datos de ejemplo que las pruebas E2E.
 * Salida: capturas/<interfaz>-<nn>-<nombre>.png
 */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function llenarNegocio(page: Page) {
  await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
  await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
  await page.getByLabel('Rubro').fill('Repostería');
  await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
  await page.getByLabel('Precio').first().fill('75');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Pie de manzana');
  await page.getByLabel('Precio').nth(1).fill('48');
}

async function capturar(page: Page, nombre: string) {
  await page.waitForTimeout(300);
  await page.screenshot({ path: `capturas/${nombre}.png`, fullPage: true });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

test('FIA-1 y FIA-7 en escritorio', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await capturar(page, 'FIA-1-01-alta-de-negocio');

  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tu marca espera tu visto bueno');
  await capturar(page, 'FIA-1-02-propuesta-de-marca');

  await page.getByRole('button', { name: 'Pedir cambios' }).click();
  await page.getByLabel('¿Qué te gustaría cambiar?').fill('Quiero algo menos marrón, más fresco');
  await capturar(page, 'FIA-1-03-pedir-cambios');
  await page.getByRole('button', { name: 'Enviar comentario' }).click();
  await expect(page.getByRole('tab', { name: /Versión 2 · por revisar/ })).toBeVisible();
  await page.getByRole('tab', { name: /Versión 1/ }).click();
  await capturar(page, 'FIA-1-04-versiones-anteriores');
  await page.getByRole('tab', { name: /Versión 2/ }).click();

  for (const comentario of ['Más alegre, para cumpleaños', 'Tampoco me convence']) {
    await page.getByRole('button', { name: 'Pedir cambios' }).click();
    await page.getByLabel('¿Qué te gustaría cambiar?').fill(comentario);
    await page.getByRole('button', { name: 'Enviar comentario' }).click();
  }
  await expect(page.getByText('Ya van 3 versiones')).toBeVisible();
  await page.getByRole('button', { name: 'Editar la marca a mano' }).click();
  await capturar(page, 'FIA-1-05-editar-a-mano');
  await page.getByRole('button', { name: 'Usar mi versión' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('status')).toContainText('Tu marca quedó aprobada');
  await capturar(page, 'FIA-1-06-marca-aprobada');
});

test('FIA-7: avance mientras trabaja el Estratega', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toBeVisible();
  await capturar(page, 'FIA-7-01-avance-trabajando');
});

test('FIA-7: avance cuando un agente falla', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida&simular_fallo=siempre');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Algo no salió bien');
  await capturar(page, 'FIA-7-02-avance-con-fallo');
});

test('FIA-1 en el celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await capturar(page, 'FIA-1-07-alta-en-celular');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tu marca espera tu visto bueno');
  await capturar(page, 'FIA-1-08-propuesta-en-celular');
});

test('FIA-8: catálogo en secciones con las fichas para revisar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('Las fichas están listas para que las revises');
  await capturar(page, 'FIA-8-01-fichas-por-seccion');

  const pie = await abrirFicha(page, 'Pie de manzana');
  await pie.getByRole('button', { name: 'Editar ficha' }).click();
  await capturar(page, 'FIA-8-02-editar-ficha');
});

test('FIA-5: revisión de imágenes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  const imagenes = page.getByRole('region', { name: 'Imágenes' });
  await expect(imagenes).toContainText('Las imágenes están listas para que las revises');
  await imagenes.scrollIntoViewIfNeeded();
  await capturar(page, 'FIA-5-01-revision-de-imagenes');

  // La torta tiene foto: se puede pedir otra versión. El pie y la mesa van sin foto.
  const torta = imagenes.getByRole('article', { name: 'Torta de chocolate con fudge' });
  await torta.getByRole('button', { name: 'Pedir otra' }).click();
  await page.getByLabel('¿Qué cambiarías?').fill('Que se vea la torta entera');
  await capturar(page, 'FIA-5-02-pedir-otra-imagen');
  await page.getByRole('button', { name: 'Pedir otra versión' }).click();
  await expect(torta).toContainText('como pediste');
  await page.getByRole('button', { name: /Aprobar (la que falta|las \d+ que faltan)/ }).click();
  await page.getByRole('button', { name: 'Armar el catálogo' }).click();
  await esperarPestana(page, 'Descargas');
  await abrirPestana(page, 'Imágenes');
  await expect(page.getByText('Aprobaste las imágenes')).toBeVisible();
  await capturar(page, 'FIA-5-03-imagenes-aprobadas');
});

test('FIA-9: descargas del catálogo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  await page.getByRole('button', { name: /Aprobar (la que falta|las \d+ que faltan)/ }).click();
  await page.getByRole('button', { name: 'Armar el catálogo' }).click();
  const descargas = page.getByRole('region', { name: 'Descargas' });
  await expect(descargas).toContainText('Todas tus descargas');
  await descargas.scrollIntoViewIfNeeded();
  await capturar(page, 'FIA-9-01-descargas');

  const [descarga] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar catálogo en PDF' }).click(),
  ]);
  await descarga.path();
  await expect(descargas.getByRole('status')).toContainText('Descargaste');
  await capturar(page, 'FIA-9-02-pdf-descargado');

  // HU08 y US-CRE-15: la pieza de un producto con el logo (o las iniciales) y los contactos.
  await descargas.getByRole('button', { name: 'Agregar contactos' }).click();
  await descargas.getByRole('textbox', { name: 'WhatsApp', exact: true }).fill('999 888 777');
  await descargas.getByRole('textbox', { name: 'Instagram', exact: true }).fill('@dulcepacha');
  await descargas.getByRole('button', { name: 'Guardar contactos' }).click();
  const pieza = descargas.getByRole('region', { name: 'Publicita un producto' });
  for (const [nombre, archivo] of [['Post cuadrado', 'post'], ['Historia', 'historia'], ['Ficha con detalles', 'ficha']] as const) {
    await pieza.getByText(nombre, { exact: true }).click();
    await expect(pieza.getByRole('img', { name: new RegExp(`^${nombre} de `) })).toBeVisible();
    await pieza.scrollIntoViewIfNeeded();
    await pieza.screenshot({ path: `capturas/FIA-9-04-pieza-${archivo}.png` });
  }
});

test('FIA-8: las fichas con la presentación de cada rubro y la marca en el panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Agregar un servicio' }).click();
  await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tu marca espera tu visto bueno');
  await capturar(page, 'FIA-8-03-propuesta-editorial');

  for (const [comentario, nombre] of [['Algo más fresco', 'FIA-8-04-propuesta-vitrina'], ['Más alegre', 'FIA-8-05-propuesta-cercana']] as const) {
    await page.getByRole('button', { name: 'Pedir cambios' }).click();
    await page.getByLabel('¿Qué te gustaría cambiar?').fill(comentario);
    await page.getByRole('button', { name: 'Enviar comentario' }).click();
    await expect(page.getByRole('tablist', { name: 'Versiones de tu marca' })).toContainText(/Versión [23]/);
    await page.waitForTimeout(500);
    await capturar(page, nombre);
  }
  await page.getByRole('button', { name: 'Pedir cambios' }).click();
  await page.getByLabel('¿Qué te gustaría cambiar?').fill('Tampoco');
  await page.getByRole('button', { name: 'Enviar comentario' }).click();
  await page.getByRole('button', { name: 'Editar la marca a mano' }).click();
  await page.getByLabel('Cómo se presentan tus fichas').selectOption({ label: 'Ficha técnica' });
  await page.getByRole('button', { name: 'Usar mi versión' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('Las fichas están listas para que las revises');
  await capturar(page, 'FIA-8-06-fichas-tecnicas');
});

test('FIA-8: fichas editoriales en el celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('Las fichas están listas para que las revises');
  await capturar(page, 'FIA-8-07-fichas-en-celular');
});

/** Una foto de producto con fondo parejo, para mostrar el recorte. */
async function fotoDeProducto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 480;
    lienzo.height = 480;
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#F2EEE8';
    ctx.fillRect(0, 0, 480, 480);
    ctx.fillStyle = '#4A2C1D';
    ctx.beginPath();
    ctx.ellipse(240, 300, 150, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(90, 170, 300, 130);
    ctx.fillStyle = '#6B3F28';
    ctx.beginPath();
    ctx.ellipse(240, 170, 150, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#C0392B';
    for (const x of [170, 240, 310]) { ctx.beginPath(); ctx.arc(x, 160, 16, 0, Math.PI * 2); ctx.fill(); }
    return lienzo.toDataURL('image/png').split(',')[1]!;
  });
  return Buffer.from(base64, 'base64');
}

for (const [dispositivo, ancho, alto] of [['escritorio', 1280, 800], ['celular', 390, 844]] as const) {
  test(`FIA-10: ingreso en ${dispositivo}`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/?ingreso');
    await expect(page.getByLabel('Tu correo')).toBeVisible();
    await capturar(page, `FIA-10-0${dispositivo === 'escritorio' ? 1 : 2}-ingreso-en-${dispositivo}`);
  });

  test(`FIA-5: recorte con fondo de marca en ${dispositivo}`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/?velocidad=rapida');
    const foto = await fotoDeProducto(page);
    await llenarNegocio(page);
    // La foto de prueba de 1 píxel se cambia por una con producto y fondo parejo.
    await page.getByRole('button', { name: 'Quitar la foto torta.png' }).click();
    await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta-entera.png', mimeType: 'image/png', buffer: foto });
    await page.getByRole('button', { name: 'Crear mi marca' }).click();
    await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
    await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
    const torta = page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: 'Torta de chocolate con fudge' });
    await torta.getByRole('button', { name: 'Recortar y poner fondo de marca' }).click();
    await torta.getByRole('radio', { name: 'Repisa' }).click();
    await torta.scrollIntoViewIfNeeded();
    const sufijo = dispositivo === 'escritorio' ? '' : '-en-celular';
    await capturar(page, `FIA-5-04-elegir-fondo${sufijo}`);
    await torta.getByRole('slider', { name: 'Tamaño' }).fill('120');
    await torta.getByRole('button', { name: 'Mover a la derecha' }).click();
    await capturar(page, `FIA-5-05-mover-y-tamano${sufijo}`);
    await torta.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(torta.getByRole('button', { name: 'Ajustar fondo y tamaño' })).toBeVisible();
    await page.getByRole('button', { name: /Aprobar (la que falta|las \d+ que faltan)/ }).click();
    await page.getByRole('button', { name: 'Armar el catálogo' }).click();
    const descargas = page.getByRole('region', { name: 'Descargas' });
    await expect(descargas).toContainText('Todas tus descargas');
    await descargas.scrollIntoViewIfNeeded();
    await capturar(page, `FIA-9-03-descargas-con-recorte${sufijo}`);
  });
}

test('FIA-8: la cabecera de la marca con el logo que el dueño subió al iniciar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?velocidad=rapida');
  // Un logo de prueba, apaisado como muchos logos: un ícono y el nombre al lado.
  const logo = Buffer.from(await page.evaluate(() => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 480;
    lienzo.height = 200;
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#7A2E3A';
    ctx.beginPath();
    ctx.arc(100, 100, 80, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F2C14E';
    ctx.beginPath();
    ctx.arc(100, 80, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7A2E3A';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('Pacha', 200, 125);
    return lienzo.toDataURL('image/png').split(',')[1]!;
  }), 'base64');
  await llenarNegocio(page);
  await page.getByText('Más detalles').click();
  await page.getByLabel('Sí, quiero que la marca los respete').check();
  await page.getByLabel('Logo (opcional)').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: logo });
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tu marca espera tu visto bueno');
  const cabecera = page.getByLabel('Cabecera de tu marca');
  await expect(cabecera.getByRole('img', { name: 'Logo de Dulce Pacha' })).toBeVisible();
  await page.waitForTimeout(300);
  await cabecera.screenshot({ path: 'capturas/FIA-8-07-cabecera-con-logo.png' });
});

test('FIA-8: sin logo, el dueño lo sube desde el ícono sobre las siglas', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?velocidad=rapida');
  const logo = Buffer.from(await page.evaluate(() => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 300;
    lienzo.height = 300;
    const ctx = lienzo.getContext('2d')!;
    ctx.fillStyle = '#1F4E5F';
    ctx.beginPath();
    ctx.arc(150, 150, 140, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F4D35E';
    ctx.beginPath();
    ctx.moveTo(150, 50);
    ctx.lineTo(240, 220);
    ctx.lineTo(60, 220);
    ctx.closePath();
    ctx.fill();
    return lienzo.toDataURL('image/png').split(',')[1]!;
  }), 'base64');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tu marca espera tu visto bueno');
  const cabecera = page.getByLabel('Cabecera de tu marca');
  await expect(cabecera.getByRole('button', { name: 'Subir el logo de tu marca' })).toBeVisible();
  await capturar(page, 'FIA-8-08-cabecera-sin-logo-a-lo-ancho');
  // El ícono abre el selector de archivos; la prueba le entrega el archivo directo.
  await cabecera.locator('input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: logo });
  await expect(cabecera.getByRole('img', { name: 'Logo de Dulce Pacha' })).toBeVisible();
  await expect(cabecera.getByRole('button', { name: 'Subir el logo de tu marca' })).toHaveCount(0);
  await page.waitForTimeout(300);
  await cabecera.screenshot({ path: 'capturas/FIA-8-09-cabecera-con-logo-subido.png' });
});

test('El sitio ocupa la pantalla de lado a lado', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto('/?velocidad=rapida');
  await llenarNegocio(page);
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tu marca espera tu visto bueno');
  // El avance va a lo ancho: deja solo el margen de los costados.
  const caja = await page.getByRole('region', { name: 'Tu equipo' }).boundingBox();
  expect(caja!.width).toBeGreaterThan(1700);
  await capturar(page, 'FIA-8-10-panel-a-lo-ancho');
});

for (const [dispositivo, ancho, alto] of [['escritorio', 1280, 900], ['celular', 390, 844]] as const) {
  test(`FIA-9: editor de flyers por capas en ${dispositivo}`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/?velocidad=rapida');
    await llenarNegocio(page);
    await page.getByRole('button', { name: 'Crear mi marca' }).click();
    await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
    await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
    await page.getByRole('button', { name: /Aprobar (la que falta|las \d+ que faltan)/ }).click();
    await page.getByRole('button', { name: 'Armar el catálogo' }).click();
    await expect(page.getByRole('region', { name: 'Descargas' })).toContainText('Todas tus descargas');

    await page.getByRole('button', { name: /Agregar contactos|Cambiar contactos/ }).click();
    await page.getByRole('textbox', { name: 'WhatsApp', exact: true }).fill('999 888 777');
    await page.getByLabel('Dirección del local', { exact: true }).fill('Calle Mercaderes 210, Arequipa');
    await page.getByRole('button', { name: 'Guardar contactos' }).click();

    await page.getByRole('link', { name: 'Ir a la edición por capas' }).click();
    // El selector de arriba (perfil, flyer o ficha) y, debajo, el editor de lo elegido.
    const zona = page.locator('#edicion-por-capas');
    const usos = page.getByRole('radiogroup', { name: 'Para usar en' });
    await usos.getByRole('radio', { name: /^Flyer/ }).click();
    const editor = page.getByRole('region', { name: 'Edición por capas' });
    await editor.getByRole('button', { name: 'Poner otra vez los datos del negocio' }).click();
    await zona.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await zona.screenshot({ path: `capturas/FIA-9-10-editor-flyer-${dispositivo}.png` });

    await editor.getByRole('button', { name: 'Varita: sugerir diseños' }).click();
    await page.waitForTimeout(500);
    await editor.screenshot({ path: `capturas/FIA-9-11-varita-${dispositivo}.png` });
    await editor.getByRole('group', { name: 'Diseños que sugiere la varita' }).getByRole('button').first().click();

    await editor.getByRole('list', { name: 'Capas del flyer' }).getByRole('button', { name: 'Precio', exact: true }).click();
    await page.waitForTimeout(300);
    await editor.screenshot({ path: `capturas/FIA-9-12-capa-precio-${dispositivo}.png` });

    // Las referencias de diseño son una tarjeta plegada del panel de herramientas.
    await editor.locator('summary', { hasText: 'Referencias de diseño' }).click();
    const referencias = editor.getByRole('group', { name: 'Referencias de tu rubro' });
    await referencias.scrollIntoViewIfNeeded();
    await referencias.getByRole('button').first().click();
    await page.waitForTimeout(500);
    await editor.screenshot({ path: `capturas/FIA-9-13-referencias-${dispositivo}.png` });

    // Sugerencias de internet: el botón dice el costo antes de buscar.
    await editor.getByRole('button', { name: /^Buscar en internet/ }).click();
    const deInternet = editor.getByRole('group', { name: 'Estructuras de flyers de internet' });
    await expect(deInternet.getByRole('button').first()).toBeVisible();
    await deInternet.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await editor.screenshot({ path: `capturas/FIA-9-14-sugerencias-internet-${dispositivo}.png` });

    // El flyer con un fondo de marca.
    const capas = editor.getByRole('list', { name: 'Capas del flyer' });
    await capas.getByRole('button', { name: /^Fondo/ }).first().click();
    await editor.getByLabel('Estilo').selectOption('marca');
    await editor.getByRole('radiogroup', { name: 'Fondo de marca' }).getByRole('radio', { name: 'Formas' }).click();
    await zona.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await zona.screenshot({ path: `capturas/FIA-9-15-flyer-fondo-formas-${dispositivo}.png` });
    // La ficha del catálogo, en el mismo lugar.
    await usos.getByRole('radio', { name: /^Ficha del catálogo/ }).click();
    await expect(editor.getByRole('button', { name: /^Descargar ficha del catálogo/ })).toBeVisible();
    await page.waitForTimeout(500);
    await zona.screenshot({ path: `capturas/FIA-9-16-ficha-del-catalogo-${dispositivo}.png` });
    // El perfil: la imagen del producto de siempre, con sus herramientas.
    await usos.getByRole('radio', { name: /^Perfil/ }).click();
    await expect(editor).toBeHidden();
    await page.waitForTimeout(500);
    await zona.screenshot({ path: `capturas/FIA-9-17-perfil-${dispositivo}.png` });
  });
}

for (const ancho of [360, 430]) {
  test(`Celular a ${ancho} px: cada pestaña del panel, el mosaico y la ficha completa`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: ancho, height: 860 });
    await page.goto('/?velocidad=rapida');
    const foto = await fotoDeProducto(page);
    await llenarNegocio(page);
    await page.getByRole('button', { name: 'Quitar la foto torta.png' }).click();
    await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta-entera.png', mimeType: 'image/png', buffer: foto });
    await page.getByRole('button', { name: 'Agregar un servicio' }).click();
    await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
    await page.getByRole('button', { name: 'Crear mi marca' }).click();
    await expect(page.getByRole('region', { name: 'Tu equipo' })).toContainText('Tu marca espera tu visto bueno');
    await capturar(page, `CEL-${ancho}-01-marca`);
    await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
    await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('Las fichas están listas para que las revises');
    await capturar(page, `CEL-${ancho}-02-catalogo-en-mosaico`);
    await page.getByRole('region', { name: 'Catálogo' }).getByRole('button', { name: 'Ordenar y editar etiquetas' }).click();
    await page.getByRole('region', { name: 'Sección Productos' }).getByRole('button', { name: /^Editar la etiqueta de / }).first().click();
    await capturar(page, `CEL-${ancho}-02b-ordenar-y-etiquetas`);
    await page.getByRole('region', { name: 'Catálogo' }).getByRole('button', { name: 'Listo, ver el catálogo' }).click();
    await abrirFicha(page, 'Torta de chocolate con fudge');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `capturas/CEL-${ancho}-03-ficha-completa.png` });
    await cerrarFicha(page);
    await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
    await expect(page.getByRole('region', { name: 'Imágenes' })).toContainText('Las imágenes están listas para que las revises');
    await capturar(page, `CEL-${ancho}-04-imagenes`);
    await page.getByRole('button', { name: /Aprobar (la que falta|las \d+ que faltan)/ }).click();
    await page.getByRole('button', { name: 'Armar el catálogo' }).click();
    await expect(page.getByRole('region', { name: 'Descargas' })).toContainText('Todas tus descargas');
    await capturar(page, `CEL-${ancho}-05-descargas`);
    await abrirPestana(page, 'Costos');
    await capturar(page, `CEL-${ancho}-06-costos`);
  });
}
