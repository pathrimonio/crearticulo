import { expect, testConJefe as test } from './ayudas.ts';

test('con una sola frase el equipo arma todo solo y después acepta cambios en palabras', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Cuéntale a Catalia qué vendes').fill('Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50.');
  await page.getByRole('button', { name: 'Enviar' }).click();
  // Antes de empezar, Catalia pregunta por el logo.
  await page.getByRole('button', { name: 'No tengo logo' }).click();

  // La conversación flota encima del panel: en pantalla ancha empieza abierta; si no, se abre con el botón de la esquina.
  const conversacion = page.getByRole('dialog', { name: 'Conversación con Catalia' });
  const botonFlotante = page.getByRole('button', { name: /Habla con Catalia/ });
  await expect(conversacion.or(botonFlotante)).toBeVisible({ timeout: 15_000 });
  if (!(await conversacion.isVisible())) await botonFlotante.click();
  await expect(conversacion).toBeVisible();
  await expect(conversacion.getByText('Dulce Nube · Pastelería')).toBeVisible();

  // Paso 1: fotos para cada producto. Elige la primera de la torta y deja que Catalia elija las demás.
  await conversacion.getByRole('list', { name: 'Fotos para Torta de chocolate' }).getByRole('button').first().click({ timeout: 15_000 });
  await conversacion.getByRole('button', { name: 'Elige tú las demás' }).click({ timeout: 15_000 });
  await expect(conversacion.getByText('Listo con las fotos.', { exact: false })).toBeVisible({ timeout: 15_000 });

  // Paso 2: tres paletas; tocar una la muestra en la página, y se confirma.
  const paletas = conversacion.getByRole('radiogroup', { name: 'Paletas para tu marca' });
  await expect(paletas.getByRole('radio')).toHaveCount(3, { timeout: 15_000 });
  await paletas.getByRole('radio').nth(1).click();
  await expect(paletas.getByText('Viéndola en tu página')).toBeVisible();
  await conversacion.getByRole('button', { name: 'Usar esta paleta' }).click();
  await expect(conversacion.getByText(/tu marca va con la paleta/)).toBeVisible({ timeout: 15_000 });
  await expect(conversacion.getByText(/Terminamos\. Dulce Nube ya tiene todo listo/)).toBeVisible({ timeout: 25_000 });
  await expect(conversacion.getByRole('button', { name: /Ver mi catálogo/ })).toBeVisible();
  // Al final, cómo se ve compartido y un atajo para editar cada producto.
  await expect(conversacion.getByText('Así se verá cuando lo compartas', { exact: false })).toBeVisible();
  await expect(conversacion.getByRole('list', { name: 'Productos para editar' }).getByRole('button')).toHaveCount(3);

  await conversacion.getByLabel('Pide un cambio a Catalia').fill('sube los alfajores a 3 y pon "Oferta" en la torta');
  await conversacion.getByRole('button', { name: 'Enviar' }).click();
  await expect(conversacion.getByText('Listo: Alfajores ahora cuesta 3.', { exact: false })).toBeVisible();
  await expect(conversacion.getByText('Puse "Oferta" en Torta de chocolate.')).toBeVisible();

  // Escape la cierra sin salir del panel, y el botón flotante la vuelve a abrir con lo conversado.
  await page.keyboard.press('Escape');
  await expect(conversacion).toBeHidden();
  await botonFlotante.click();
  await expect(conversacion.getByText('Puse "Oferta" en Torta de chocolate.')).toBeVisible();
});
