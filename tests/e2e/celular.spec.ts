import { expect, test, type Page } from '@playwright/test';
import { abrirFicha, abrirPestana, cerrarFicha, esperarPestana } from './ayudas.ts';

/**
 * En el celular, ninguna parte del panel se sale de la pantalla: nada obliga a
 * desplazarse de lado, y las pestañas se tocan sin errar.
 */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

/** Lo que sobra a lo ancho en la página, y en la hoja de la ficha si está abierta. */
async function sobranteALoAncho(page: Page) {
  return page.evaluate(() => {
    const pagina = document.documentElement.scrollWidth - window.innerWidth;
    const hoja = document.querySelector('dialog[open] .overflow-y-auto');
    return { pagina, hoja: hoja ? hoja.scrollWidth - hoja.clientWidth : 0 };
  });
}

async function cabeALoAncho(page: Page, donde: string) {
  await page.waitForTimeout(150);
  const sobra = await sobranteALoAncho(page);
  expect(sobra.pagina, `${donde}: la página se sale de la pantalla`).toBeLessThanOrEqual(0);
  expect(sobra.hoja, `${donde}: la ficha se sale de su hoja`).toBeLessThanOrEqual(0);
}

for (const ancho of [360, 390, 430]) {
  test(`a ${ancho} px, cada parte del panel cabe en la pantalla`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: ancho, height: 800 });
    await page.goto('/?velocidad=rapida');
    await page.getByLabel('Nombre del negocio').fill('Dulce Pacha');
    await page.getByLabel('Frase que lo describe').fill('Postres caseros de Arequipa');
    await page.getByLabel('Rubro').fill('Repostería');
    await page.getByLabel('Producto 1', { exact: true }).fill('Torta de chocolate con fudge');
    await page.getByLabel('Precio').first().fill('75');
    await page.getByLabel('Fotos del producto 1').setInputFiles({ name: 'torta.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'Agregar otro producto' }).click();
    await page.getByLabel('Producto 2', { exact: true }).fill('Pie de manzana');
    await page.getByRole('button', { name: 'Agregar un servicio' }).click();
    await page.getByLabel('Servicio 3', { exact: true }).fill('Mesa de postres para eventos');
    await cabeALoAncho(page, 'Alta del negocio');

    await page.getByRole('button', { name: 'Crear mi marca' }).click();
    await expect(page.getByRole('region', { name: 'Avance' })).toContainText('Tu marca espera tu visto bueno');
    // Al entrar se abre sola la parte de la fase en curso, bajo "Ajusta tu perfil".
    await esperarPestana(page, 'Marca');
    await cabeALoAncho(page, 'Marca');
    for (const pestana of await page.getByRole('tablist', { name: 'Ajusta tu perfil' }).getByRole('tab').all()) {
      expect((await pestana.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }

    await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
    await esperarPestana(page, 'Catálogo');
    await expect(page.getByRole('region', { name: 'Catálogo' })).toContainText('Las fichas están listas para que las revises');
    // Solo se ve la parte elegida.
    await expect(page.getByRole('region', { name: 'Tu marca' })).toBeHidden();
    await cabeALoAncho(page, 'Catálogo en mosaico');
    // Dos columnas: la primera tarjeta es alta, la segunda baja a su lado.
    const primera = (await page.getByRole('button', { name: 'Ver la ficha de Torta de chocolate con fudge' }).boundingBox())!;
    const segunda = (await page.getByRole('button', { name: 'Ver la ficha de Pie de manzana' }).boundingBox())!;
    expect(segunda.x).toBeGreaterThan(primera.x + primera.width / 2);

    await abrirFicha(page, 'Torta de chocolate con fudge');
    await cabeALoAncho(page, 'Ficha completa');
    await cerrarFicha(page);

    await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
    await esperarPestana(page, 'Imágenes');
    await expect(page.getByRole('region', { name: 'Imágenes' })).toContainText('Las imágenes están listas para que las revises');
    await cabeALoAncho(page, 'Imágenes');

    await page.getByRole('button', { name: /Aprobar las \d+ que faltan/ }).click();
    await page.getByRole('button', { name: 'Armar el catálogo' }).click();
    await esperarPestana(page, 'Descargas');
    await expect(page.getByRole('region', { name: 'Descargas' })).toContainText('Tu catálogo está listo');
    await cabeALoAncho(page, 'Descargas');

    for (const pestana of ['Costos', 'Marca', 'Catálogo', 'Imágenes']) {
      await abrirPestana(page, pestana);
      await cabeALoAncho(page, pestana);
    }
  });
}
