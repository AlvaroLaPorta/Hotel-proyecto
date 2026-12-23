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
  await page.getByLabel('El titular se hospeda').uncheck();
  await page.getByLabel('Salida prevista').fill(await page.getByLabel('Entrada').inputValue());
  await page.getByRole('combobox', { name: 'Habitación' }).selectOption({ index: 1 });
  const companion = page.getByRole('group', { name: 'Huésped 1', exact: true });
  await companion.getByLabel('Nombre').fill('Lucía');
  await companion.getByLabel('Apellido').fill('Paz');
  const confirm = page.getByRole('button', { name: 'Confirmar check-in' });
  await expect(confirm).toBeEnabled();
  const pending = page.waitForRequest('**/api/clientes?dni=99111002&*');
  await companion.getByLabel('DNI (opcional)').fill(guest.dni);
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
  // No ocupar una habitación utilizada por otros recorridos de recepción.
  await page.route('**/api/checkin-grupal', (route) => route.fulfill({ json: { numero: 1, cantidad_huespedes: 1 } }));
  const arrival = page.waitForRequest('**/api/checkin-grupal');
  await confirm.click();
  expect((await arrival).postDataJSON()).toMatchObject({
    titular_id: holder.id, titular_version: holder.version, huespedes: [{ ...guest, cliente_id: id }],
  });
});
