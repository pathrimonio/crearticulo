import { expect, testConJefe as test } from './ayudas.ts';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const foto = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

test('en la conversación se mandan varias fotos juntas, Catalia pregunta sección y nombre comercial, y les da a varias un mismo estilo', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Cuéntale a Catalia qué vendes').fill('Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50.');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await page.getByRole('button', { name: 'No tengo logo' }).click();

  const conversacion = page.getByRole('dialog', { name: 'Conversación con Catalia' });
  const botonFlotante = page.getByRole('button', { name: /Habla con Catalia/ });
  await expect(conversacion.or(botonFlotante)).toBeVisible({ timeout: 15_000 });
  if (!(await conversacion.isVisible())) await botonFlotante.click();
  await conversacion.getByRole('list', { name: 'Fotos para Torta de chocolate' }).getByRole('button').first().click({ timeout: 15_000 });
  await conversacion.getByRole('button', { name: 'Elige tú las demás' }).click({ timeout: 15_000 });
  const paletas = conversacion.getByRole('radiogroup', { name: 'Paletas para tu marca' });
  await expect(paletas.getByRole('radio')).toHaveCount(3, { timeout: 15_000 });
  await paletas.getByRole('radio').first().click();
  await conversacion.getByRole('button', { name: 'Usar esta paleta' }).click();
  await expect(conversacion.getByText(/Terminamos\. Dulce Nube ya tiene todo listo/)).toBeVisible({ timeout: 30_000 });

  // Tres fotos a la vez desde el 📷 de la conversación; una no es una foto y Catalia dice por qué.
  await conversacion.getByLabel('Agregar productos con sus fotos (puedes elegir varias)').setInputFiles([
    foto('pie.png'),
    foto('galletas.png'),
    { name: 'lista.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') },
  ]);
  await expect(conversacion.getByText('lista.txt: sube una foto JPG, PNG o WEBP.', { exact: false })).toBeVisible();
  await expect(conversacion.getByText('Recibí 2 fotos.', { exact: false })).toBeVisible();
  const lote = conversacion.getByRole('list', { name: 'Productos para agregar' });
  await expect(lote.getByRole('group')).toHaveCount(2);
  await expect(lote.getByRole('img', { name: 'Foto del producto 1' })).toBeVisible();

  // Sin decir qué es, no se agrega: Catalia lo pide.
  await conversacion.getByRole('button', { name: 'Agregar los 2 productos' }).click();
  await expect(conversacion.getByRole('alert')).toHaveText('Escribe qué es la foto 1.');

  // El primero va a una sección que ya existe y es propio; el segundo, a una sección nueva y con su marca.
  await lote.getByLabel('Nombre del producto 1').fill('Pie de limón');
  await lote.getByLabel('Precio del producto 1').fill('18');
  const seccion1 = lote.getByLabel('Sección del producto 1');
  const primera = await seccion1.locator('option:not([disabled])').first().textContent();
  await seccion1.selectOption({ label: primera! });
  await lote.getByRole('radiogroup', { name: '¿Sabes el nombre comercial del producto 1?' }).getByRole('radio', { name: /No/ }).click();
  await lote.getByLabel('Nombre del producto 2').fill('Galletas de chocolate');
  await lote.getByLabel('Precio del producto 2').fill('3.50');
  await lote.getByLabel('Sección del producto 2').selectOption({ label: 'Otra (escribo el nombre)' });
  await conversacion.getByRole('button', { name: 'Agregar los 2 productos' }).click();
  await expect(conversacion.getByRole('alert')).toHaveText('Escribe el nombre de la sección nueva para Galletas de chocolate.');
  await lote.getByLabel('Nombre de la sección nueva del producto 2').fill('Galletas');
  await lote.getByRole('radiogroup', { name: '¿Sabes el nombre comercial del producto 2?' }).getByRole('radio', { name: /Sí/ }).click();
  await lote.getByLabel('Marca y modelo del producto 2').fill('Oreo Original');
  await conversacion.getByRole('button', { name: 'Agregar los 2 productos' }).click();
  await expect(conversacion.getByText('Agregué Pie de limón y Galletas de chocolate.', { exact: false })).toBeVisible({ timeout: 15_000 });
  await expect(conversacion.getByText('Agregaste Pie de limón y Galletas de chocolate.')).toBeVisible();

  // Catalia ofrece darles un mismo estilo de foto; las dos nuevas vienen elegidas apenas tienen su imagen.
  await expect(conversacion.getByText('¿Quieres que todas se vean con un mismo estilo', { exact: false })).toBeVisible();
  const fotosDelEstilo = conversacion.getByRole('list', { name: 'Fotos para el mismo estilo' }).last();
  await expect(fotosDelEstilo.getByRole('checkbox', { name: 'Pie de limón' })).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
  await expect(fotosDelEstilo.getByRole('checkbox', { name: 'Galletas de chocolate' })).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
  // Se suma una que ya estaba.
  await fotosDelEstilo.getByRole('checkbox', { name: 'Alfajores' }).click();
  const estilos = conversacion.getByRole('radiogroup', { name: 'Estilo de foto de catálogo' }).last();
  await estilos.getByRole('radio').first().click();
  const nombreDelEstilo = (await estilos.getByRole('radio').first().locator('span').first().textContent())!;
  await conversacion.getByRole('button', { name: /^Dar este estilo a 3 fotos por US\$ 0\.20$/ }).click();
  await expect(conversacion.getByText(`Listas 3 fotos con ${nombreDelEstilo}.`, { exact: false })).toBeVisible({ timeout: 20_000 });
  await expect(conversacion.getByRole('button', { name: 'Verlas en Imágenes' })).toBeVisible();

  // Desde "ajustar algún producto" también se abre el mismo estilo para varias fotos.
  await conversacion.getByRole('button', { name: '🎨 Mismo estilo a varias fotos' }).click();
  await expect(conversacion.getByText('Elige las fotos y un estilo', { exact: false })).toBeVisible();
});

test('al pedir en palabras un producto nuevo, Catalia pregunta su sección antes de agregarlo', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Cuéntale a Catalia qué vendes').fill('Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50.');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await page.getByRole('button', { name: 'No tengo logo' }).click();
  const conversacion = page.getByRole('dialog', { name: 'Conversación con Catalia' });
  const botonFlotante = page.getByRole('button', { name: /Habla con Catalia/ });
  await expect(conversacion.or(botonFlotante)).toBeVisible({ timeout: 15_000 });
  if (!(await conversacion.isVisible())) await botonFlotante.click();
  await conversacion.getByRole('list', { name: 'Fotos para Torta de chocolate' }).getByRole('button').first().click({ timeout: 15_000 });
  await conversacion.getByRole('button', { name: 'Elige tú las demás' }).click({ timeout: 15_000 });
  const paletas = conversacion.getByRole('radiogroup', { name: 'Paletas para tu marca' });
  await expect(paletas.getByRole('radio')).toHaveCount(3, { timeout: 15_000 });
  await paletas.getByRole('radio').first().click();
  await conversacion.getByRole('button', { name: 'Usar esta paleta' }).click();
  await expect(conversacion.getByText(/Terminamos\. Dulce Nube ya tiene todo listo/)).toBeVisible({ timeout: 30_000 });

  await conversacion.getByLabel('Pide un cambio a Catalia').fill('agrega brownie a 6');
  await conversacion.getByRole('button', { name: 'Enviar' }).click();
  await expect(conversacion.getByText('Antes de agregarlo, dime en qué sección va', { exact: false })).toBeVisible({ timeout: 15_000 });
  const lote = conversacion.getByRole('list', { name: 'Productos para agregar' });
  await expect(lote.getByLabel('Nombre del producto 1')).toHaveValue(/brownie/i);
  await expect(lote.getByLabel('Precio del producto 1')).toHaveValue('6');
  await lote.getByLabel('Sección del producto 1').selectOption({ label: 'Sin sección por ahora' });
  await conversacion.getByRole('button', { name: 'Agregar el producto' }).click();
  await expect(conversacion.getByText(/Agregué brownie\. Escribo su ficha/i)).toBeVisible({ timeout: 15_000 });
});
