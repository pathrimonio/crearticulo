import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };
export type { Download, Locator, Page } from '@playwright/test';

/**
 * Por omisión el equipo sigue solo. Las pruebas de cada paso (aprobar la marca,
 * revisar fichas e imágenes) eligen revisar cada paso, como lo haría el dueño
 * desde "Ver o cambiar el detalle". El flujo automático se prueba con `testAutomatico`.
 */
export const test = base.extend({
  page: async ({ page }, usar) => {
    await page.addInitScript(() => {
      localStorage.setItem('crearticulo:revisar-cada-paso', '1');
      localStorage.setItem('crearticulo:entrada', 'formulario');
    });
    await usar(page);
  },
});

/**
 * Las pruebas de antes empiezan con el formulario; la entrada por defecto es
 * la conversación con el Jefe de equipo, que se prueba con `testConJefe`.
 */
export const testAutomatico = base.extend({
  page: async ({ page }, usar) => {
    await page.addInitScript(() => localStorage.setItem('crearticulo:entrada', 'formulario'));
    await usar(page);
  },
});

export const testConJefe = base;

/** Abre una parte del panel con su pestaña ("Marca", "Catálogo", "Imágenes", "Descargas" o "Costos"). */
export async function abrirPestana(page: Page, nombre: string) {
  const pestana = page.getByRole('tablist', { name: 'Cambiar algo' }).getByRole('tab', { name: new RegExp(`^${nombre}`) });
  await pestana.click();
  await expect(pestana).toHaveAttribute('aria-selected', 'true');
}

/** La ficha completa de un producto, en la hoja que se abre al tocar su tarjeta del mosaico. */
export function fichaAbierta(page: Page, nombre: string) {
  return page.getByRole('dialog', { name: `Ficha completa de ${nombre}` }).getByRole('article', { name: `Ficha de ${nombre}` });
}

/** Toca la tarjeta del producto en el mosaico del catálogo y devuelve su ficha completa. */
export async function abrirFicha(page: Page, nombre: string) {
  const abierta = fichaAbierta(page, nombre);
  if (!(await abierta.isVisible())) {
    await cerrarFicha(page);
    await page.getByRole('button', { name: `Ver la ficha de ${nombre}` }).click();
  }
  await expect(abierta).toBeVisible();
  return abierta;
}

/** Cierra la hoja de la ficha, si hay una abierta. */
export async function cerrarFicha(page: Page) {
  const hoja = page.getByRole('dialog');
  if ((await hoja.count()) === 0) return;
  await hoja.getByRole('button', { name: 'Cerrar' }).click();
  await expect(hoja).toHaveCount(0);
}

/** Espera a que el panel abra solo la parte de la fase en curso. */
export async function esperarPestana(page: Page, nombre: string) {
  await expect(page.getByRole('tablist', { name: 'Cambiar algo' }).getByRole('tab', { name: new RegExp(`^${nombre}`) })).toHaveAttribute('aria-selected', 'true');
}

const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Abre un producto en el editor de Imágenes, desde la tira de productos, y devuelve su imagen abierta. */
export async function abrirEnEditor(page: Page, nombre: string) {
  const boton = page.getByRole('navigation', { name: 'Tus productos' }).getByRole('button', { name: new RegExp(`^${escapar(nombre)}`) });
  await boton.click();
  await expect(boton).toHaveAttribute('aria-current', 'true');
  return page.getByRole('region', { name: 'Imágenes' }).getByRole('article', { name: nombre });
}

/** Elige una herramienta del panel de la imagen abierta: "Fondo", "Foto" o "Escenas con IA". */
export async function abrirHerramienta(imagen: Locator, nombre: 'Fondo' | 'Foto' | 'Escenas con IA') {
  const pestana = imagen.getByRole('tab', { name: nombre, exact: true });
  await pestana.click();
  await expect(pestana).toHaveAttribute('aria-selected', 'true');
}
