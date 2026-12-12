import { readFile } from 'node:fs/promises';
import { expect, testAutomatico as test, type Page } from './ayudas.ts';

/**
 * El flujo para una persona del día a día: cuenta lo esencial una vez, su
 * equipo hace todo sin paradas y se lleva el catálogo, las imágenes y el plan.
 * Cada semana vuelve, cuenta qué hay de nuevo y el equipo lo actualiza.
 */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function contarElNegocio(page: Page) {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Panadería Rosa');
  await page.getByLabel('Rubro').fill('Panadería');
  await page.getByLabel('Frase que lo describe').fill('Pan de masa madre horneado cada mañana');
  await page.getByLabel('Producto 1', { exact: true }).fill('Pan de masa madre');
  await page.getByLabel('Precio').first().fill('12');
  await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'pan.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Agregar otro producto' }).click();
  await page.getByLabel('Producto 2', { exact: true }).fill('Ciabatta');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
}

test('un solo pedido al inicio: lo opcional queda plegado', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Nombre del negocio')).toBeVisible();
  await expect(page.getByLabel('Instagram')).toBeHidden();
  await expect(page.getByLabel('Sí, quiero que la marca los respete')).toBeHidden();
  await page.getByText('Más detalles').click();
  await expect(page.getByLabel('Instagram')).toBeVisible();
});

test('el equipo trabaja solo, se ve quién hace qué y entrega todo sin paradas', async ({ page }) => {
  await contarElNegocio(page);
  const equipo = page.getByRole('region', { name: 'Tu equipo' });
  for (const nombre of ['Diseña tu marca', 'Ordena tus productos', 'Escribe tus fichas', 'Prepara tus imágenes', 'Arma tu catálogo']) {
    await expect(equipo.getByRole('listitem', { name: nombre })).toBeVisible();
  }

  // Sin aprobar nada a mano, el catálogo queda listo.
  const catalogo = page.getByRole('region', { name: 'Tu catálogo' });
  await expect(catalogo).toContainText('Tu catálogo está listo', { timeout: 20_000 });
  // Al terminar, la tarjeta del equipo se achica a una línea, sin repetir el título; el detalle se abre aparte.
  await expect(equipo).toContainText('Tu equipo terminó los 5 pasos');
  await expect(equipo.getByRole('heading', { name: 'Tu catálogo está listo' })).toHaveCount(0);
  await expect(equipo.getByRole('listitem')).toHaveCount(0);
  await equipo.getByRole('button', { name: 'Ver detalle' }).click();
  await expect(equipo.getByRole('listitem', { name: 'Diseña tu marca' })).toContainText('Le pasó tu marca a «Ordena tus productos».');
  await expect(equipo.getByRole('listitem', { name: 'Arma tu catálogo' })).toContainText('Listo. Tu catálogo quedó armado.');
  await expect(catalogo).toContainText('Tu equipo recuerda tu marca, tus colores y lo que aprobaste.');
  // El detalle queda aparte, plegado.
  await expect(page.getByRole('tablist', { name: 'Cambiar algo' })).toBeHidden();

  // Lo que se lleva va primero; el catálogo armado queda debajo.
  const fichas = page.getByRole('region', { name: 'Catálogo', exact: true });
  expect((await catalogo.boundingBox())!.y).toBeLessThan((await fichas.boundingBox())!.y);
  // Sin WhatsApp, el catálogo no dice cómo pedir: se pide antes de descargar.
  const whatsapp = page.getByRole('region', { name: '¿A qué WhatsApp te escriben tus clientes?' });
  await expect(whatsapp).toBeVisible();
  await whatsapp.getByRole('button', { name: 'Ponerlo en mi catálogo' }).click();
  await expect(whatsapp.getByRole('alert')).toContainText('Escribe tu número completo');
  await whatsapp.getByLabel('Tu número de WhatsApp').fill('987 654 321');
  await whatsapp.getByRole('button', { name: 'Ponerlo en mi catálogo' }).click();
  await expect(page.getByText('Listo: tu WhatsApp 987 654 321 ya sale en tu catálogo y en tus imágenes.')).toBeVisible();

  // Tres botones grandes.
  // "Visualizar catálogo": primero el diseño, luego la vista previa con su botón de descarga.
  await catalogo.getByRole('button', { name: 'Visualizar catálogo', exact: true }).click();
  const vista = page.getByRole('dialog', { name: 'Tu catálogo en PDF' });
  await expect(vista.getByRole('heading', { name: '¿Cómo quieres tu catálogo en PDF?' })).toBeVisible();
  await vista.getByRole('button', { name: 'Ver mi catálogo' }).click();
  await expect(vista.locator('object[aria-label="Vista previa de catalogo-panaderia-rosa.pdf"]')).toBeAttached({ timeout: 20_000 });
  const [pdf] = await Promise.all([page.waitForEvent('download'), vista.getByRole('button', { name: 'Descargar catálogo', exact: true }).click()]);
  expect(pdf.suggestedFilename()).toBe('catalogo-panaderia-rosa.pdf');
  expect((await readFile((await pdf.path())!)).subarray(0, 5).toString()).toBe('%PDF-');
  await vista.getByRole('button', { name: 'Cerrar' }).click();
  await expect(vista).toBeHidden();
  await expect(catalogo.getByRole('button', { name: 'Descargar imágenes', exact: true })).toBeEnabled();
  await expect(catalogo.getByRole('button', { name: 'Descargar plan de la semana' })).toBeEnabled();
});

test('si el navegador no muestra PDF dentro de la página, la vista previa no queda en blanco', async ({ page }) => {
  // Como en el celular o en Chrome cuando descarga los PDF en vez de abrirlos.
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'pdfViewerEnabled', { get: () => false, configurable: true }));
  await contarElNegocio(page);
  const catalogo = page.getByRole('region', { name: 'Tu catálogo' });
  await expect(catalogo).toContainText('Tu catálogo está listo', { timeout: 20_000 });
  await catalogo.getByRole('button', { name: 'Visualizar catálogo', exact: true }).click();
  const vista = page.getByRole('dialog', { name: 'Tu catálogo en PDF' });
  await vista.locator('label:has(input[name="diseno-en-la-vista"])').nth(1).click();
  await vista.getByRole('button', { name: 'Ver mi catálogo' }).click();
  const previa = vista.getByRole('group', { name: 'Vista previa de catalogo-panaderia-rosa.pdf' });
  await expect(previa.getByRole('link', { name: 'Abrir el catálogo' })).toBeVisible({ timeout: 20_000 });
  await expect(previa.getByRole('link', { name: 'Abrir el catálogo' })).toHaveAttribute('href', /^blob:/);
  await expect(vista.locator('object')).toHaveCount(0);
  await expect(vista.getByRole('button', { name: 'Descargar catálogo', exact: true })).toBeEnabled();
});

test('cada semana: oferta con su imagen y texto, plan de 7 días y productos nuevos', async ({ page }) => {
  await contarElNegocio(page);
  const catalogo = page.getByRole('region', { name: 'Tu catálogo' });
  await expect(catalogo).toContainText('Tu catálogo está listo', { timeout: 20_000 });
  const semana = page.getByRole('region', { name: 'Qué hay de nuevo esta semana' });

  // Oferta de la semana.
  await semana.getByRole('button', { name: /Quiero poner una oferta/ }).click();
  await semana.getByLabel('Producto en oferta').selectOption({ label: 'Pan de masa madre · S/ 12.00' });
  await semana.getByLabel('Precio de oferta').fill('9.90');
  await semana.getByRole('button', { name: 'Poner la oferta' }).click();
  await expect(semana.getByRole('status')).toContainText('Pan de masa madre a S/ 9.90 (antes S/ 12.00), hasta el domingo.');
  await expect(semana.getByRole('img', { name: 'Imagen de la oferta de Pan de masa madre' })).toBeVisible();
  await expect(semana).toContainText('Oferta de la semana: Pan de masa madre a S/ 9.90 (antes S/ 12.00), solo hasta el domingo.');

  // El plan de la semana trae la oferta.
  await semana.getByRole('button', { name: /Ver mi plan de la semana/ }).click();
  const plan = semana.getByRole('list', { name: 'Publicaciones de la semana' });
  await expect(plan.getByRole('listitem')).toHaveCount(7);
  await expect(plan.getByRole('listitem').first()).toContainText('Oferta de la semana: Pan de masa madre');

  // Productos nuevos: el equipo vuelve a trabajar y actualiza todo.
  await semana.getByRole('button', { name: /Tengo productos nuevos/ }).click();
  const formulario = semana.getByRole('form', { name: 'Agregar un producto o servicio' });
  await formulario.getByLabel('Nombre').fill('Croissant de mantequilla');
  await formulario.getByLabel('Precio').fill('6');
  await formulario.getByRole('button', { name: 'No tengo foto: búscala' }).click();
  await formulario.getByRole('list', { name: 'Fotos encontradas' }).getByRole('button').first().click();
  await formulario.getByRole('button', { name: 'Agregar al catálogo' }).click();
  await expect(catalogo).toContainText('3 productos', { timeout: 20_000 });
});
