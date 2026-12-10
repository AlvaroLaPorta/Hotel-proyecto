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
  const details = page.locator('#room-details');
  await expect(page.getByRole('region', { name: 'Plano del piso 1' }).getByRole('button')).toHaveCount(10);
  await expect(room(page, 1)).toContainText('Disponible');
  await expect(room(page, 2)).toContainText('Almacén');
  await room(page, 2).focus();
  await room(page, 2).press('Enter');
  await expect(room(page, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(details.getByRole('heading', { name: 'Habitación 02' })).toBeFocused();
  await expect(details).toContainText('Espacio de uso interno');
  await expect(details.getByRole('button', { name: 'Check-in', exact: true })).toHaveCount(0);
  await details.getByRole('button', { name: 'Cerrar ficha' }).click();
  await expect(room(page, 2)).toBeFocused();

  await room(page, 1).click();
  await details.getByRole('button', { name: 'Check-in', exact: true }).click();
  await findGuest(dialog, '99002001', 'Cliente encontrado');
  await expect(dialog.getByLabel('Nombre', { exact: true })).toHaveValue('Ángela');
  await dialog.getByRole('button', { name: 'Check-in', exact: true }).click();
  await expect(room(page, 1)).toContainText('Ocupada');
  await expect(details).toContainText('Ángela Prueba');
  await details.getByRole('button', { name: 'Agregar huésped' }).click();
  await findGuest(dialog, '99002002', 'DNI sin registrar');
  await dialog.getByLabel('Nombre', { exact: true }).fill('Juan');
  await dialog.getByLabel('Apellido').fill('Ejemplo');
  await dialog.getByRole('button', { name: 'Check-in', exact: true }).click();
  await expect(room(page, 1)).toContainText('2/2 huéspedes');

  await expect(details.getByRole('button', { name: 'Agregar huésped' })).toHaveCount(0);
  await details.getByRole('listitem').filter({ hasText: 'Ángela Prueba' }).getByRole('button', { name: 'Check-out', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirmar check-out', exact: true }).click();
  await expect(room(page, 1)).toContainText('1/2 huéspedes');

  await page.getByRole('button', { name: 'Piso 2' }).click();
  await expect(page.getByRole('region', { name: 'Plano del piso 2' }).getByRole('button')).toHaveCount(10);
  await expect(details.getByRole('heading', { name: 'Ficha de habitación' })).toBeVisible();
  await room(page, 11).click();
  await details.getByRole('button', { name: 'Poner en mantenimiento' }).click();
  await expect(room(page, 11)).toContainText('Mantenimiento');
  await expect(details.getByRole('button', { name: 'Check-in', exact: true })).toHaveCount(0);
  await details.getByRole('button', { name: 'Quitar mantenimiento' }).click();
  await expect(room(page, 11)).toContainText('Disponible');

  await details.getByRole('button', { name: 'Check-in', exact: true }).click();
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

test('el plano resalta estados, localiza habitaciones y permite editar la ficha seleccionada', async ({ page }) => {
  await page.goto('/habitaciones');
  const details = page.locator('#room-details');
  const states = page.getByRole('group', { name: 'Resaltar por estado' });
  const internal = states.getByRole('button', { name: /^Uso interno 2$/ });
  await internal.click();
  await expect(internal).toHaveAttribute('aria-pressed', 'true');
  await expect(room(page, 2)).toHaveAttribute('data-highlighted', 'true');
  await expect(room(page, 4)).toHaveAttribute('data-highlighted', 'true');
  await expect(room(page, 1)).not.toHaveAttribute('data-highlighted', 'true');
  await expect(page.getByRole('region', { name: 'Plano del piso 1' }).getByRole('button')).toHaveCount(10);
  await internal.click();
  await expect(room(page, 4)).not.toHaveAttribute('data-highlighted', 'true');

  const search = page.getByRole('searchbox', { name: 'Buscar habitación' });
  await search.fill('inexistente');
  await expect(page.getByText('No hay coincidencias para esa búsqueda.')).toBeVisible();
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await search.fill('termotanque');
  await page.getByRole('list', { name: 'Habitaciones encontradas' }).getByRole('button', { name: /Sala de Termotanque/ }).click();
  await expect(details.getByRole('heading', { name: 'Habitación 04' })).toBeFocused();
  await expect(details.getByRole('button', { name: 'Editar habitación' })).toHaveCount(0);

  await search.fill('11');
  await search.press('Enter');
  await expect(page.getByRole('button', { name: 'Piso 2' })).toHaveAttribute('aria-pressed', 'true');
  await expect(details.getByRole('heading', { name: 'Habitación 11' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Modificar habitaciones' })).toHaveCount(0);
  const editRoom = details.getByRole('button', { name: 'Editar habitación' });
  await editRoom.click();
  await expect(editRoom).toHaveAttribute('aria-expanded', 'true');
  await details.getByLabel('Número', { exact: true }).fill('12');
  await details.getByLabel('Capacidad', { exact: true }).fill('3');
  await details.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(details.getByRole('alert')).toContainText('Ya existe la habitación 12');
  await details.getByLabel('Número', { exact: true }).fill('11');
  await details.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(room(page, 11)).toContainText('0/3 huéspedes');
  await expect(details).toContainText('0 de 3 huéspedes');
  await expect(editRoom).toBeFocused();

  await details.getByRole('button', { name: 'Cerrar ficha' }).click();
  await expect(room(page, 11)).toBeFocused();
  await room(page, 11).press('ArrowRight');
  await expect(room(page, 12)).toBeFocused();
  await room(page, 12).press('ArrowDown');
  await expect(room(page, 17)).toBeFocused();
  await room(page, 17).press('Enter');
  await expect(details.getByRole('heading', { name: 'Habitación 17' })).toBeFocused();

  const view = page.getByRole('group', { name: 'Vista del plano' });
  await expect(view.getByRole('button', { name: 'Maqueta 3D' })).toHaveAttribute('aria-pressed', 'true');
  await view.getByRole('button', { name: 'Planta' }).click();
  const floor = page.getByRole('region', { name: 'Plano del piso 2' });
  await expect(floor.locator('[data-perspective]')).toHaveAttribute('data-perspective', 'false');
  await expect(room(page, 17)).toHaveAttribute('aria-pressed', 'true');
  await expect(details.getByRole('heading', { name: 'Habitación 17' })).toBeVisible();
  await view.getByRole('button', { name: 'Maqueta 3D' }).click();
  await expect(floor.locator('[data-perspective]')).toHaveAttribute('data-perspective', 'true');
  await expect(floor.getByRole('button')).toHaveCount(10);
});
