import { expect, test } from '@playwright/test';

test('la demo estática carga sin backend, valida plano 2D/2.5D, conflicto de superposición y reinicio de datos', async ({ page }) => {
  const consoleErrors = [];
  const pageErrors = [];
  const apiRequests = [];

  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api')) {
      apiRequests.push(`${request.method()} ${request.url()}`);
    }
  });

  // 1. Entrada directa sin login ni fricción, con banner discreto y estado vivo
  await page.goto('/');
  const banner = page.getByRole('complementary', { name: 'Barra de demostración' });
  await expect(banner).toContainText('Demo interactiva con datos ficticios');
  await expect(banner.getByRole('button', { name: 'Reiniciar datos' })).toBeVisible();
  await expect(banner.getByRole('button', { name: 'Probar conflicto de extensión' })).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Inicio', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Resumen del turno' })).toBeVisible();
  await expect(page.getByText('Martín Salgado')).toBeVisible();
  await expect(page.getByText('Llegadas de hoy')).toBeVisible();

  // 2. Plano interactivo 2.5D y 2D en ambos pisos + mutación persistida en localStorage
  await page.getByRole('link', { name: 'Habitaciones', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Habitaciones', exact: true })).toBeVisible();

  const plan = page.locator('#floor-plan');
  await expect(plan).toBeVisible();
  await expect(plan.locator('[data-room-button="true"]')).toHaveCount(10);

  // Cambiar entre Maqueta 2.5D y Planta 2D
  await page.getByRole('button', { name: 'Planta', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Planta', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Maqueta 2.5D', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Maqueta 2.5D', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Revisar Piso 2 y volver a Piso 1
  await page.getByRole('button', { name: 'Piso 2', exact: true }).click();
  await expect(plan.locator('[data-room-button="true"]')).toHaveCount(10);
  await page.getByRole('button', { name: 'Piso 1', exact: true }).click();

  // Verificar check-in grupal sembrado (Habitación 07 con 3 huéspedes)
  await plan.locator('[data-room-button="true"]', { hasText: '07' }).click();
  const details = page.locator('#room-details');
  await expect(details).toContainText('Habitación 07');
  await expect(details).toContainText('3 de 4 huéspedes');
  await expect(details).toContainText('Federico Peralta');

  // Completar limpieza en Habitación 05 y comprobar persistencia tras recarga
  await plan.locator('[data-room-button="true"]', { hasText: '05' }).click();
  await expect(details).toContainText('Habitación 05');
  await details.getByRole('button', { name: 'Marcar limpieza completada' }).click();
  await expect(page.getByText('Habitación 05 lista para check-in.')).toBeVisible();

  // Deep link directo a /habitaciones tras recarga conserva el estado en localStorage
  await page.reload();
  await plan.locator('[data-room-button="true"]', { hasText: '05' }).click();
  await expect(details.getByRole('button', { name: 'Marcar limpieza completada' })).toHaveCount(0);
  await expect(details.getByRole('button', { name: 'Check-in' })).toBeVisible();

  // 3. Escenario estrella guiado: detección de conflicto de superposición + confirmación humana
  await banner.getByRole('button', { name: 'Probar conflicto de extensión' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ampliar estadía' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Martín Salgado');
  await expect(dialog).toContainText('Escenario guiado');

  await dialog.getByRole('button', { name: 'Guardar ampliación' }).click();
  const alert = dialog.getByRole('alert');
  await expect(alert).toContainText('La ampliación se cruza con un contrato de esta habitación.');
  await expect(alert).toContainText('ENERGIA AUSTRAL S.A.');

  await dialog.getByRole('button', { name: 'Ampliar con cruce' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Salida de Martín Salgado ampliada/)).toBeVisible();

  // 4. Clientes (búsqueda por DNI, historial y archivados) y Configuración (respaldo demo JSON)
  await page.getByRole('link', { name: 'Clientes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Clientes', exact: true })).toBeVisible();
  await page.getByLabel('DNI').fill('27654321');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('button', { name: 'Hernán Villalba' }).click();
  await expect(page.getByRole('heading', { name: 'Historial de estadías' })).toBeVisible();
  await expect(page.getByText('Traslado')).toBeVisible();
  await page.getByRole('button', { name: 'Volver a clientes' }).click();
  await page.getByRole('button', { name: 'Limpiar' }).click();

  await page.getByRole('button', { name: 'Ver archivados' }).click();
  await expect(page.getByRole('button', { name: 'Gustavo Pereyra' })).toBeVisible();

  await page.getByRole('link', { name: 'Configuración', exact: true }).click();
  await page.getByRole('button', { name: 'Crear copia de seguridad' }).click();
  await expect(page.getByText(/hotel-demo-.*\.json/)).toBeVisible();

  // 5. Reiniciar datos desde el banner restaura la semilla inicial (Habitación 05 vuelve a limpieza)
  await page.getByRole('link', { name: 'Habitaciones', exact: true }).click();
  await banner.getByRole('button', { name: 'Reiniciar datos' }).click();
  await expect(banner).toContainText('Datos ficticios restaurados.');
  await plan.locator('[data-room-button="true"]', { hasText: '05' }).click();
  await expect(details.getByRole('button', { name: 'Marcar limpieza completada' })).toBeVisible();

  // 6. Cero errores de consola, cero excepciones y cero llamadas de red a /api
  expect(apiRequests, 'no debe haber llamadas HTTP a /api en modo demo').toEqual([]);
  expect(consoleErrors, 'no debe haber errores en consola').toEqual([]);
  expect(pageErrors, 'no debe haber excepciones no capturadas').toEqual([]);
});
