import { expect, test } from '@playwright/test';

function room(page, number) {
  return page.getByRole('button', { name: new RegExp(`^Habitación ${String(number).padStart(2, '0')} `) });
}

async function findGuest(dialog, dni, expected) {
  await dialog.getByLabel('DNI', { exact: true }).fill(dni);
  await dialog.getByRole('button', { name: 'Buscar DNI' }).click();
  await expect(dialog.getByRole('status')).toContainText(expected);
}

test('recepción desde el plano, historial y cierre masivo con confirmación', async ({ page, baseURL }) => {
  const external = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Hotel Karim' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Clientes' }).click();
  await page.getByRole('button', { name: 'Nuevo cliente' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('DNI').fill('99002001');
  await dialog.getByLabel('Nombre', { exact: true }).fill('Ángela');
  await dialog.getByLabel('Apellido').fill('Prueba');
  await dialog.getByLabel('Teléfono').fill('0000');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('row', { name: /Ángela Prueba/ })).toContainText('Sin estadía activa');

  await page.goto('/habitaciones');
  await page.reload();
  await expect(room(page, 1)).toContainText('Disponible');
  await expect(room(page, 2)).toContainText('Almacén');
  await room(page, 2).click();
  await expect(dialog.getByRole('button', { name: 'Check-in', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await room(page, 1).click();
  await findGuest(dialog, '99002001', 'Cliente encontrado');
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveValue('Ángela');
  await dialog.getByRole('button', { name: 'Check-in', exact: true }).click();
  await expect(room(page, 1)).toContainText('Ocupada');
  await room(page, 1).click();
  await dialog.getByRole('button', { name: 'Agregar huésped' }).click();
  await findGuest(dialog, '99002002', 'DNI sin registrar');
  await dialog.getByLabel('Nombre', { exact: true }).fill('Juan');
  await dialog.getByLabel('Apellido').fill('Ejemplo');
  await dialog.getByRole('button', { name: 'Check-in', exact: true }).click();
  await expect(room(page, 1)).toContainText('2/2 huéspedes');

  await room(page, 1).click();
  await expect(dialog.getByRole('button', { name: 'Agregar huésped' })).toHaveCount(0);
  await dialog.getByRole('listitem').filter({ hasText: 'Ángela Prueba' }).getByRole('button', { name: 'Check-out', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirmar check-out', exact: true }).click();
  await expect(room(page, 1)).toContainText('1/2 huéspedes');

  await page.getByRole('button', { name: 'Piso 2' }).click();
  await room(page, 11).click();
  await dialog.getByRole('button', { name: 'Poner en mantenimiento' }).click();
  await expect(room(page, 11)).toContainText('Mantenimiento');
  await room(page, 11).click();
  await expect(dialog.getByRole('button', { name: 'Check-in', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Quitar mantenimiento' }).click();
  await expect(room(page, 11)).toContainText('Disponible');

  await room(page, 11).click();
  await findGuest(dialog, '99002001', 'Cliente encontrado');
  await dialog.getByRole('button', { name: 'Check-in', exact: true }).click();
  await expect(room(page, 11)).toContainText('Ocupada');

  await page.getByRole('button', { name: 'Cierre masivo', exact: true }).click();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(room(page, 11)).toContainText('Ocupada');
  await page.getByRole('button', { name: 'Cierre masivo', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirmar cierre masivo' }).click();
  await expect(room(page, 11)).toContainText('Disponible');
  await page.getByRole('button', { name: 'Piso 1' }).click();
  await expect(room(page, 1)).toContainText('Disponible');

  await page.goto('/clientes');
  await page.reload();
  await page.getByLabel('DNI', { exact: true }).fill('99002001');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Historial' }).click();
  await expect(dialog).toContainText('2 estadías registradas');
  await expect(dialog.getByRole('cell', { name: '11', exact: true })).toBeVisible();
  await expect(dialog.getByRole('cell', { name: '1', exact: true })).toBeVisible();
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});
