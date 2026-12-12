import { expect, testConJefe as test } from '../e2e/ayudas.ts';

/**
 * Capturas del camino principal según las bases del concurso: una frase a
 * Catalia, el equipo trabajando y el catálogo listo para el primer cliente.
 * Salida: capturas/ENTREGA-<nn>-<nombre>.png
 */

for (const [dispositivo, ancho, alto] of [['escritorio', 1440, 900], ['celular', 390, 844]] as const) {
  test(`Entrega en ${dispositivo}: de una frase al catálogo listo`, async ({ page }) => {
    const n = dispositivo === 'escritorio' ? 1 : 2;
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/?velocidad=rapida');
    await page.screenshot({ path: `capturas/ENTREGA-${n}1-frase-en-${dispositivo}.png`, fullPage: true });
    await page.getByLabel('Cuéntale a Catalia qué vendes').fill('Tengo una pastelería en Arequipa que se llama Dulce Nube. Vendo torta de chocolate a 45 soles, cheesecake de maracuyá a 50 y alfajores a 2.50.');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await page.getByRole('button', { name: 'No tengo logo' }).click();

    const conversacion = page.getByRole('dialog', { name: 'Conversación con Catalia' });
    const botonFlotante = page.getByRole('button', { name: /Habla con Catalia/ });
    await expect(conversacion.or(botonFlotante)).toBeVisible({ timeout: 15_000 });
    if (!(await conversacion.isVisible())) await botonFlotante.click();
    await conversacion.getByRole('button', { name: 'Elige tú las demás' }).click({ timeout: 15_000 });
    const paletas = conversacion.getByRole('radiogroup', { name: 'Paletas para tu marca' });
    await expect(paletas.getByRole('radio')).toHaveCount(3, { timeout: 15_000 });
    await paletas.getByRole('radio').first().click();
    await conversacion.getByRole('button', { name: 'Usar esta paleta' }).click();
    await expect(conversacion.getByText(/Terminamos\./)).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: 'Cerrar Catalia' }).click();

    const whatsapp = page.getByRole('region', { name: '¿A qué WhatsApp te escriben tus clientes?' });
    await expect(whatsapp).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `capturas/ENTREGA-${n}2-catalogo-listo-en-${dispositivo}.png`, fullPage: true });
    await whatsapp.getByLabel('Tu número de WhatsApp').fill('987 654 321');
    await whatsapp.getByRole('button', { name: 'Ponerlo en mi catálogo' }).click();
    await expect(page.getByText('ya sale en tu catálogo y en tus imágenes')).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `capturas/ENTREGA-${n}3-con-whatsapp-en-${dispositivo}.png` });
  });
}
