import { expect, test } from '@playwright/test';

// La pantalla de ingreso en modo demo (?ingreso): las cuentas quedan en el navegador.
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
});

test('por ahora la pantalla ofrece solo correo y contraseña', async ({ page }) => {
  await page.goto('/?ingreso');
  await expect(page.getByLabel('Contraseña')).toBeVisible();
  await expect(page.getByRole('button', { name: '¿No tienes cuenta? Créala' })).toBeVisible();
  await expect(page.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continuar con Google' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Prefiero recibir un enlace por correo' })).toHaveCount(0);
});

test('crear cuenta con contraseña lleva al alta del negocio', async ({ page }) => {
  await page.goto('/?ingreso&velocidad=rapida');
  await page.getByRole('button', { name: '¿No tienes cuenta? Créala' }).click();
  await page.getByLabel('Tu correo').fill('ana@correo.pe');
  await page.getByLabel('Contraseña', { exact: true }).fill('corta');
  await page.getByLabel('Repite la contraseña').fill('corta');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('alert')).toHaveText('La contraseña debe tener al menos 8 caracteres.');
  await page.getByLabel('Contraseña', { exact: true }).fill('secreta123');
  await page.getByLabel('Repite la contraseña').fill('secreta123');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByLabel('Nombre del negocio')).toBeVisible();
});

test('entrar con una contraseña equivocada se explica en español', async ({ page }) => {
  await page.goto('/?ingreso');
  await page.getByLabel('Tu correo').fill('nadie@correo.pe');
  await page.getByLabel('Contraseña').fill('cualquiera1');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no son correctos.');
});

// Google y el enlace están apagados; ?ingreso=todo los enciende para seguir probando su código.
test('continuar con Google entra a la cuenta', async ({ page }) => {
  await page.goto('/?ingreso=todo');
  await page.getByRole('button', { name: 'Continuar con Google' }).click();
  await expect(page.getByLabel('Nombre del negocio')).toBeVisible();
});

test('recuperar la contraseña y, encendido, el enlace por correo', async ({ page }) => {
  await page.goto('/?ingreso=todo');
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
  await page.getByLabel('Tu correo').fill('ana@correo.pe');
  await page.getByRole('button', { name: 'Enviarme el enlace' }).click();
  await expect(page.getByRole('status')).toContainText('enlace para elegir una contraseña nueva');
  await page.getByRole('button', { name: 'Volver a entrar con contraseña' }).click();
  await page.getByRole('button', { name: 'Prefiero recibir un enlace por correo' }).click();
  await page.getByLabel('Tu correo').fill('ana@correo.pe');
  await page.getByRole('button', { name: 'Recibir enlace para entrar' }).click();
  await expect(page.getByRole('status')).toContainText('Te enviamos un enlace a ana@correo.pe');
});

test('con confirmación de correo, crear la cuenta pide abrir el correo', async ({ page }) => {
  await page.goto('/?ingreso=confirmar');
  await page.getByRole('button', { name: '¿No tienes cuenta? Créala' }).click();
  await page.getByLabel('Tu correo').fill('ana@correo.pe');
  await page.getByLabel('Contraseña', { exact: true }).fill('secreta123');
  await page.getByLabel('Repite la contraseña').fill('secreta123');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByRole('status')).toContainText('ábrelo para confirmarlo');
});

test('el enlace de recuperación pide la contraseña nueva y luego entra', async ({ page }) => {
  await page.goto('/?ingreso=nueva&velocidad=rapida');
  await page.getByLabel('Contraseña nueva').fill('nueva12345');
  await page.getByLabel('Repite la contraseña').fill('nueva12346');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByRole('alert')).toHaveText('Las dos contraseñas no coinciden.');
  await page.getByLabel('Repite la contraseña').fill('nueva12345');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByLabel('Nombre del negocio')).toBeVisible();
});
