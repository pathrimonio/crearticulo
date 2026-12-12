import { expect, testConJefe as test } from './ayudas.ts';

test('con una sola frase el equipo arma todo solo y después acepta cambios en palabras', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Cuéntale a tu equipo qué vendes').fill('Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50.');
  await page.getByRole('button', { name: 'Enviar' }).click();

  // La conversación flota encima del panel: en pantalla ancha empieza abierta; si no, se abre con el botón de la esquina.
  const conversacion = page.getByRole('dialog', { name: 'Conversación con tu equipo' });
  const botonFlotante = page.getByRole('button', { name: /Habla con tu equipo/ });
  await expect(conversacion.or(botonFlotante)).toBeVisible({ timeout: 15_000 });
  if (!(await conversacion.isVisible())) await botonFlotante.click();
  await expect(conversacion).toBeVisible();
  await expect(conversacion.getByText('Dulce Nube · Pastelería')).toBeVisible();
  await expect(conversacion.getByText(/Terminamos\. Dulce Nube ya tiene todo listo/)).toBeVisible({ timeout: 25_000 });
  await expect(conversacion.getByRole('button', { name: /Ver mi catálogo/ })).toBeVisible();

  await conversacion.getByLabel('Pide un cambio a tu equipo').fill('sube los alfajores a 3 y pon "Oferta" en la torta');
  await conversacion.getByRole('button', { name: 'Enviar' }).click();
  await expect(conversacion.getByText('Listo: Alfajores ahora cuesta 3.', { exact: false })).toBeVisible();
  await expect(conversacion.getByText('Puse "Oferta" en Torta de chocolate.')).toBeVisible();

  // Escape la cierra sin salir del panel, y el botón flotante la vuelve a abrir con lo conversado.
  await page.keyboard.press('Escape');
  await expect(conversacion).toBeHidden();
  await botonFlotante.click();
  await expect(conversacion.getByText('Puse "Oferta" en Torta de chocolate.')).toBeVisible();
});
