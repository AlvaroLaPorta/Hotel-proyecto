import { expect, test } from '@playwright/test';

test('Inicio cuenta la ocupación física aunque la habitación tenga mantenimiento', async ({ page }) => {
  await page.route('**/api/habitaciones', (route) => route.fulfill({ json: [
    { numero: 5, cantidad_huespedes: 2, en_mantenimiento: true },
  ] }));
  await page.goto('/');
  const rooms = page.getByRole('region', { name: 'Habitaciones de ambos pisos' });
  await expect(rooms.getByRole('link', { name: 'Ocupadas 1 habitación' })).toBeVisible();
  await expect(rooms.getByRole('link', { name: 'En mantenimiento 1 habitación' })).toBeVisible();
  await expect(rooms.getByRole('link', { name: 'Libres 0 habitaciones' })).toBeVisible();
  await expect(rooms).toContainText('Con huéspedes y en mantenimiento: Habitación 05.');
});

test('la confirmación de Inicio conserva la versión original y exige revisar una estadía nueva', async ({ page }) => {
  const departure = {
    id: 5, habitacion_id: 12, habitacion_numero: 5, nombre: 'Ana', apellido: 'Luz',
    entrada: '2026-12-22', fecha: '2026-12-28', registrada: false, version: 12,
  };
  await page.clock.install({ time: new Date(2026, 11, 23, 12) });
  await page.route('**/api/proximas-salidas', (route) => route.fulfill({ json: [departure] }));
  await page.route('**/api/checkout-guest/5', (route) => route.fulfill({
    status: 409, json: { error: 'La estadía cambió.' },
  }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Registrar salida de Ana Luz' }).click();
  departure.version = 13;
  const refresh = page.waitForResponse('**/api/proximas-salidas');
  await page.clock.fastForward(60_000);
  await refresh;
  const checkout = page.waitForRequest('**/api/checkout-guest/5');
  await page.getByRole('button', { name: 'Confirmar salida' }).click();
  expect((await checkout).postDataJSON()).toMatchObject({ habitacion_id: 12, hasta_actual: departure.fecha, version: 12 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('La estadía cambió.');
  await page.getByRole('button', { name: 'Ampliar estadía de Ana Luz' }).click();
  await page.getByLabel('Nueva fecha de salida').fill('2026-12-29');
  await page.route('**/api/estadias/5/ampliar', (route) => route.fulfill({
    status: 409, json: { error: 'Volvé a revisar la estadía.' },
  }));
  const extend = page.waitForRequest('**/api/estadias/5/ampliar');
  await page.getByRole('button', { name: 'Guardar ampliación' }).click();
  expect((await extend).postDataJSON()).toMatchObject({ hasta: '2026-12-29', version: 13 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Volvé a revisar la estadía.');
});
