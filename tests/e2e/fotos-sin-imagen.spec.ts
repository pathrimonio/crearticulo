import { expect, test, type Page } from '@playwright/test';
import { abrirHerramienta } from './ayudas.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

async function hastaLasImagenes(page: Page) {
  await page.goto('/?velocidad=rapida');
  await page.getByLabel('Nombre del negocio').fill('Moto Andes');
  await page.getByLabel('Frase que lo describe').fill('Todo para tu moto en Lima');
  await page.getByLabel('Rubro').fill('Motos y accesorios');
  await page.getByLabel('Producto 1', { exact: true }).fill('Casco Cair Bull negro');
  await page.getByLabel('Precio').first().fill('250');
  await page.getByRole('button', { name: 'Crear mi marca' }).click();
  await page.getByRole('button', { name: 'Aprobar esta marca' }).click();
  await page.getByRole('button', { name: 'Seguir con las imágenes' }).click();
  return page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: 'Casco Cair Bull negro' });
}

const NOMBRE = 'Casco Cair Bull negro';

test('un producto sin foto: Adjuntar imagen ofrece subir, buscar en la web y crear con IA; elige una foto de la web', async ({ page }) => {
  const casco = await hastaLasImagenes(page);
  const adjuntar = casco.getByRole('region', { name: `Adjuntar imagen de ${NOMBRE}` });
  await expect(adjuntar.getByRole('button', { name: 'Adjuntar imagen' })).toHaveAttribute('aria-expanded', 'false');

  // Sin foto, el editor abre primero la herramienta Foto. Escenas con IA lleva al mismo lugar en vez de solo avisar.
  await expect(casco.getByRole('tab', { name: 'Foto', exact: true })).toHaveAttribute('aria-selected', 'true');
  await abrirHerramienta(casco, 'Escenas con IA');
  const escenas = casco.getByRole('region', { name: `Escenas con IA de ${NOMBRE}` });
  await escenas.getByRole('button', { name: 'Adjuntar imagen' }).click();
  await expect(casco.getByRole('tab', { name: 'Foto', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(adjuntar.getByRole('button', { name: 'Adjuntar imagen' })).toHaveAttribute('aria-expanded', 'true');
  const opciones = adjuntar.getByRole('group', { name: `Cómo adjuntar la imagen de ${NOMBRE}` });
  await expect(opciones.getByRole('button')).toHaveText([/Subir mi foto/, /Buscar en la web/, /Crear con IA/]);

  await opciones.getByRole('button', { name: /Buscar en la web/ }).click();
  await expect(adjuntar.getByLabel('Qué buscar')).toHaveValue(`${NOMBRE} Motos y accesorios`);
  await expect(adjuntar).toContainText('Quedan 3 de 3');
  await adjuntar.getByLabel('Qué buscar').fill('casco cair bull negro');
  await adjuntar.getByRole('button', { name: 'Buscar fotos en internet' }).click();
  await expect(adjuntar.getByRole('img', { name: `Foto 1 encontrada de ${NOMBRE}` })).toBeVisible();
  await expect(adjuntar).toContainText('Quedan 2 de 3');
  await expect(adjuntar.getByRole('status')).toContainText('Encontramos 3 fotos.');

  await adjuntar.getByRole('button', { name: `Usar la foto 2 para ${NOMBRE}` }).click();
  // El Diseñador prepara otra imagen con la foto elegida: ya no queda como "Sin foto".
  await expect(adjuntar).toHaveCount(0);
  await expect(casco.getByRole('img', { name: NOMBRE, exact: true })).toBeVisible();
  await expect(casco).not.toContainText('Sin foto.');
});

test('un producto sin foto: crea una imagen con IA y la usa como foto del producto', async ({ page }) => {
  const casco = await hastaLasImagenes(page);
  const adjuntar = casco.getByRole('region', { name: `Adjuntar imagen de ${NOMBRE}` });
  await adjuntar.getByRole('button', { name: 'Adjuntar imagen' }).click();
  await adjuntar.getByRole('button', { name: /Crear con IA/ }).click();
  await adjuntar.getByLabel(/Cómo la imaginas/).fill('El casco de frente sobre una moto');
  await adjuntar.getByRole('button', { name: /^Crear imagen por US\$/ }).click();
  await expect(adjuntar.getByRole('img', { name: `Imagen 1 creada con IA de ${NOMBRE}` })).toBeVisible();
  await adjuntar.getByRole('button', { name: `Usar la imagen 1 creada con IA para ${NOMBRE}` }).click();
  await expect(adjuntar).toHaveCount(0);
  await expect(casco.getByRole('img', { name: NOMBRE, exact: true })).toBeVisible();
  await expect(casco).toContainText('Imagen ilustrativa');
});

test('un producto sin foto: sube la suya, y si no es una imagen válida se le avisa', async ({ page }) => {
  const casco = await hastaLasImagenes(page);
  const adjuntar = casco.getByRole('region', { name: `Adjuntar imagen de ${NOMBRE}` });
  const archivo = adjuntar.getByLabel(`Subir una foto de ${NOMBRE}`);
  await archivo.setInputFiles({ name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
  await expect(adjuntar.getByRole('alert')).toContainText('Sube una foto JPG, PNG o WEBP.');

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  await archivo.setInputFiles({ name: 'casco.png', mimeType: 'image/png', buffer: png });
  await expect(adjuntar).toHaveCount(0);
  await expect(casco.getByRole('img', { name: NOMBRE, exact: true })).toBeVisible();
});
