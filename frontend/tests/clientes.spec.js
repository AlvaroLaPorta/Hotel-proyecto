import { expect, test } from '@playwright/test';

test('Clientes separa empresa, habitación y estado, y destaca las salidas según el día local', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 23, 59, 50) });
  await page.addInitScript(() => localStorage.setItem('hk-font-size', 'large'));
  const guest = {
    id: 1, nombre: 'Ana', apellido: 'Ríos', dni: '00990001', empresa: 'Patagonia',
    activo: true, habitacion_id: 6, habitacion_numero: 6, hospedaje_hasta: '2026-12-31',
  };
  const clientes = [
    guest,
    { ...guest, id: 2, nombre: 'María', dni: '00990002', empresa: 'CooperativaDeServiciosPatagónicos', hospedaje_hasta: '2027-01-01' },
    { id: 3, nombre: 'Sofía', apellido: 'Pérez', activo: false },
  ];
  await page.route('**/api/clientes?*', (route) => route.fulfill({ json: { clientes, total: clientes.length, pages: 1 } }));
  await page.route('**/api/empresas', (route) => route.fulfill({ json: [] }));
  await page.goto('/clientes');
  const table = page.getByRole('table', { name: 'Resultados de clientes' });
  await expect(table.getByRole('columnheader')).toHaveText(['Cliente', 'Empresa', 'Habitación', 'Estado', 'Salida prevista']);
  const first = table.getByRole('row', { name: /Ana Ríos/ });
  const second = table.getByRole('row', { name: /María Ríos/ });
  await expect(first.getByRole('rowheader')).toContainText('DNI 00990001');
  await expect(first.getByRole('cell', { name: 'Patagonia' })).toBeVisible();
  await expect(first.getByText('Habitación 6')).toBeVisible();
  await expect(first.getByText('Hospedado')).toBeVisible();
  await expect(first.locator('time')).toContainText('Hoy');
  await expect(first.locator('time')).toContainText('31/12/2026');
  await expect(second.locator('time')).toContainText('Mañana');
  await expect(second.locator('time')).toHaveAttribute('datetime', '2027-01-01');
  await expect(table.getByRole('row', { name: /Sofía Pérez/ })).toContainText('Sin estadía activa');

  await page.setViewportSize({ width: 360, height: 780 });
  await page.getByRole('button', { name: 'Filtros adicionales' }).click();
  await expect(second.getByText(clientes[1].empresa)).toBeVisible();
  for (const element of [page.locator('html'), table, table.locator('..')]) {
    expect(await element.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
  }
  await page.clock.fastForward(11_000);
  await expect(second.locator('time')).toContainText('Hoy');
});
