import { expect, testConJefe as test } from './ayudas.ts';

test('con una sola frase el equipo arma todo solo y después acepta cambios en palabras', async ({ page }) => {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Cuéntale a tu equipo qué vendes').fill('Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50.');
  await page.getByRole('button', { name: 'Enviar' }).click();

  const conversacion = page.getByRole('region', { name: 'Conversación con tu equipo' });
  await expect(conversacion).toBeVisible({ timeout: 15_000 });
  await expect(conversacion.getByText('Dulce Nube · Pastelería')).toBeVisible();
  await expect(conversacion.getByText(/Terminamos\. Dulce Nube ya tiene todo listo/)).toBeVisible({ timeout: 25_000 });
  await expect(conversacion.getByRole('button', { name: /Ver mi catálogo/ })).toBeVisible();

  await conversacion.getByLabel('Pide un cambio a tu equipo').fill('sube los alfajores a 3 y pon "Oferta" en la torta');
  await conversacion.getByRole('button', { name: 'Enviar' }).click();
  await expect(conversacion.getByText('Listo: Alfajores ahora cuesta 3.', { exact: false })).toBeVisible();
  await expect(conversacion.getByText('Puse "Oferta" en Torta de chocolate.')).toBeVisible();
});
