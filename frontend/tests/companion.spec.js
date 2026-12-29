import { expect, test } from '@playwright/test';

test('el ingreso espera la búsqueda del acompañante y exige revisar un nombre distinto', async ({ page }) => {
  const holder = { id: 301, version: 1, dni: '99111001', nombre: 'Laura', apellido: 'Sol' };
  const guest = { version: 4, dni: '99111002', nombre: 'María', apellido: 'Paz' };
  const id = 302;
  for (const person of [holder, { id, ...guest }]) {
    await page.route(`**/api/clientes?dni=${person.dni}&*`, (route) =>
      route.fulfill({ json: { clientes: [person], total: 1, page: 1, pages: 1 } }));
  }
  const slow = Promise.withResolvers();
  await page.route('**/api/clientes?dni=99111002&*', async (route) => {
    await slow.promise;
    await route.fulfill({ status: 503, json: { error: 'Búsqueda no disponible' } });
  }, { times: 1 });
  await page.goto('/recepcion');
  await page.getByLabel('DNI del titular').fill(holder.dni);
  await page.getByLabel('Salida prevista').fill(await page.getByLabel('Entrada').inputValue());
  await page.getByRole('combobox', { name: 'Habitación' }).selectOption({ index: 1 });
  const summary = page.getByRole('region', { name: 'Resumen del ingreso' });
  await expect(summary).toContainText('Huéspedes (1) · Laura Sol');
  await page.getByLabel('Entrada').fill('2025-03-02');
  await expect(summary).toContainText('Entrada 02/03/2025');
  await page.getByLabel('El titular se hospeda').uncheck();
  await expect(summary).toBeHidden();
  const companion = page.getByRole('group', { name: 'Huésped 1', exact: true });
  const confirm = page.getByRole('button', { name: 'Confirmar check-in' });
  await companion.getByLabel('DNI').fill('99.111.001');
  await expect(companion.getByRole('alert')).toContainText('titular');
  await expect(confirm).toBeDisabled();
  await expect(summary).toBeHidden();
  await companion.getByLabel('DNI').clear();
  await companion.getByLabel('Nombre').fill('Lucía');
  await companion.getByLabel('Apellido').fill('Paz');
  await expect(confirm).toBeDisabled();
  const pending = page.waitForRequest('**/api/clientes?dni=99111002&*');
  await companion.getByLabel('DNI').fill(guest.dni);
  await pending;
  try {
    await expect(confirm).toBeDisabled();
  } finally {
    slow.resolve();
  }
  await expect(companion.getByRole('alert')).toContainText('Búsqueda no disponible');
  await expect(confirm).toBeDisabled();
  await companion.getByRole('button', { name: 'Reintentar' }).click();
  await expect(companion).toContainText('María Paz');
  await expect(companion).toContainText('Lucía Paz');
  await expect(confirm).toBeDisabled();
  await companion.getByRole('checkbox', { name: /María Paz/ }).check();
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(summary).toContainText('Laura Sol (no se hospeda)');
  await expect(summary).toContainText('Huéspedes (1) · María Paz');
  expect(await summary.evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
  await expect(summary).not.toContainText('Lucía Paz');
  // No ocupar una habitación utilizada por otros recorridos de recepción.
  await page.route('**/api/checkin-grupal', (route) => route.fulfill({ json: { numero: 1, cantidad_huespedes: 1 } }));
  const arrival = page.waitForRequest('**/api/checkin-grupal');
  await confirm.click();
  expect((await arrival).postDataJSON()).toMatchObject({
    titular_id: holder.id, titular_version: holder.version, huespedes: [{ ...guest, cliente_id: id }],
  });
});
