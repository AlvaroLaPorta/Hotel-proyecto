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

test('Resumen del turno muestra ocupación, plazas, desglose por piso y alertas accionables', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 10) });
  await page.route('**/api/habitaciones', (route) => route.fulfill({ json: [
    { id: 1, numero: 1, piso: 1, tipo: 'normal', capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 2, clientes_activos: [] },
    { id: 2, numero: 2, piso: 1, tipo: 'normal', capacidad: 2, uso_interno: 'Almacén', en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0, clientes_activos: [] },
    { id: 3, numero: 3, piso: 1, tipo: 'grande', capacidad: 4, uso_interno: null, en_mantenimiento: true, limpieza_pendiente_id: null, cantidad_huespedes: 0, clientes_activos: [] },
    { id: 4, numero: 4, piso: 1, tipo: 'normal', capacidad: 2, uso_interno: 'Sala de Termotanque', en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0, clientes_activos: [] },
    { id: 5, numero: 5, piso: 1, tipo: 'normal', capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0, clientes_activos: [] },
    { id: 11, numero: 11, piso: 2, tipo: 'normal', capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 1, clientes_activos: [] },
    { id: 13, numero: 13, piso: 2, tipo: 'grande', capacidad: 4, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: 'clean-13', cantidad_huespedes: 0, clientes_activos: [] },
  ] }));
  await page.route('**/api/proximas-salidas', (route) => route.fulfill({ json: [
    { id: 10, habitacion_id: 1, habitacion_numero: 1, nombre: 'Ana', apellido: 'Luz', entrada: '2026-12-26', fecha: '2026-12-28', registrada: false, version: 1 },
    { id: 11, habitacion_id: 11, habitacion_numero: 11, nombre: 'Juan', apellido: 'Paz', entrada: '2026-12-27', fecha: '2026-12-29', registrada: false, version: 1 },
    { id: 12, habitacion_id: 13, habitacion_numero: 13, nombre: 'Eva', apellido: 'Sol', entrada: '2026-12-25', fecha: '2026-12-28', fecha_registro: '2026-12-28', registrada: true, salida_real: '2026-12-28T11:00:00.000Z' },
  ] }));

  await page.goto('/');
  const dashboard = page.getByRole('region', { name: 'Resumen del turno' });
  await expect(dashboard).toContainText('5 habitaciones asignables · 2 de uso interno · 1 salida registrada hoy');
  await expect(dashboard).toContainText('40%');
  await expect(dashboard).toContainText('2 de 5 asignables');
  await expect(dashboard).toContainText('3/14');
  await expect(dashboard).toContainText('21% de capacidad total');
  await expect(dashboard).toContainText('3 plazas disponibles · 8 retenidas por limpieza o mantenimiento.');

  const floors = dashboard.getByRole('list', { name: 'Desglose por piso' });
  await expect(floors.getByRole('link', { name: /Piso 1/ })).toContainText('1/3 ocupadas');
  await expect(floors.getByRole('link', { name: /Piso 1/ })).toContainText('1 libre · 1 en mantenimiento');
  await expect(floors.getByRole('link', { name: /Piso 2/ })).toContainText('1/2 ocupadas');
  await expect(floors.getByRole('link', { name: /Piso 2/ })).toContainText('0 libres · 1 limpieza');

  const alerts = dashboard.getByRole('list', { name: 'Alertas de hoy' });
  await expect(alerts).toContainText('1 salida pendiente hoy');
  await expect(alerts).toContainText('Habitación 01');
  await expect(alerts).toContainText('1 habitación pendiente de limpieza');
  await expect(alerts).toContainText('Habitación 13');

  await alerts.getByRole('button', { name: 'Ir a agenda' }).click();
  await expect(page.getByRole('heading', { name: 'Agenda de salidas' })).toBeFocused();

  await floors.getByRole('link', { name: /Piso 2/ }).click();
  await expect(page.getByRole('button', { name: 'Piso 2' })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/');
  await page.getByRole('region', { name: 'Resumen del turno' })
    .getByRole('link', { name: 'Marcar en plano' }).click();
  await expect(page.getByRole('button', { name: 'Piso 2' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Resaltar por estado' })
    .getByRole('button', { name: /^Pendiente de limpieza/ })).toHaveAttribute('aria-pressed', 'true');
});

test('Resumen del turno maneja carga parcial, errores de salidas, estado sin alertas y vista angosta sin desborde', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 10) });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(() => localStorage.setItem('hk-font-size', 'large'));
  let releaseDepartures;
  const firstDepartures = new Promise((resolve) => { releaseDepartures = resolve; });
  let departuresStatus = 503;
  let roomsStatus = 200;
  await page.route('**/api/habitaciones', (route) => (
    roomsStatus === 503
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: [
        { id: 1, numero: 1, piso: 1, tipo: 'normal', capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0 },
        { id: 11, numero: 11, piso: 2, tipo: 'normal', capacidad: 2, uso_interno: null, en_mantenimiento: false, limpieza_pendiente_id: null, cantidad_huespedes: 0 },
      ] })
  ));
  await page.route('**/api/proximas-salidas', async (route) => {
    await firstDepartures;
    return departuresStatus === 503 ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: [] });
  });

  await page.goto('/');
  const dashboard = page.getByRole('region', { name: 'Resumen del turno' });
  await expect(dashboard).toContainText('Comprobando…');
  await expect(dashboard).toContainText('Sin alertas de habitaciones. Comprobando salidas de hoy…');
  await expect(dashboard).not.toContainText('Todo en orden');
  releaseDepartures();

  await expect(dashboard).toContainText('Salidas de hoy sin confirmar');
  await expect(dashboard).not.toContainText('Todo en orden');
  expect(await dashboard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

  departuresStatus = 200;
  await page.getByRole('button', { name: 'Reintentar la consulta de las próximas salidas' }).click();
  await expect(dashboard).toContainText('Todo en orden');
  await expect(dashboard).toContainText('Sin alertas operativas pendientes para este turno.');
  expect(await dashboard.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

  roomsStatus = 503;
  departuresStatus = 503;
  await page.clock.fastForward(60_000);
  await expect(dashboard).toContainText('Datos anteriores');
  await expect(dashboard).toContainText('Salidas de hoy con datos anteriores');
});

test('agenda compacta con 0, 3, 20 y 50 salidas y calendario independiente en escritorio', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.clock.install({ time: new Date(2026, 11, 28, 10) });
  let count = 0;
  await page.route('**/api/proximas-salidas', (route) => route.fulfill({ json: Array.from({ length: count }, (_, i) => ({
    id: i + 1, nombre: 'Huésped', apellido: String(i), habitacion_id: 1, habitacion_numero: 1,
    fecha: i === 0 ? '2026-12-29' : '2026-12-28', registrada: i === 1, version: 1,
  })) }));
  await page.goto('/');
  const agenda = page.getByRole('region', { name: 'Agenda de salidas' });
  const calendar = page.getByRole('region', { name: 'Calendario de contratos' });
  const rows = agenda.getByRole('listitem');
  await expect(agenda).toContainText('No hay salidas previstas');
  for (count of [3, 20, 50]) {
    const refresh = page.waitForResponse('**/api/proximas-salidas');
    await page.clock.fastForward(60_000);
    await refresh;
    await expect(rows).toHaveCount(3);
    await expect(rows.first()).toContainText('Huésped 2');
    if (count === 3) {
      await expect(agenda.getByRole('button', { name: /Ver todas/ })).toHaveCount(0);
      continue;
    }
    const toggle = agenda.getByRole('button', { name: 'Ver todas (' + count + ')' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const top = (region) => region.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    const origin = await top(calendar);
    expect(await top(agenda)).toBe(origin);
    await toggle.click();
    await expect(rows).toHaveCount(count);
    expect(await top(calendar)).toBe(origin);
    await agenda.getByRole('button', { name: 'Mostrar menos' }).click();
    await expect(rows).toHaveCount(3);
  }
  await page.getByRole('button', { name: 'Ir a agenda' }).click();
  await expect(rows).toHaveCount(50);
  await expect(agenda.getByRole('heading', { name: 'Agenda de salidas' })).toBeFocused();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole('link', { name: 'Ir al calendario' }).click();
  await expect(calendar.getByRole('heading', { name: 'Calendario de contratos' })).toBeFocused();
  await agenda.getByRole('button', { name: 'Mostrar menos' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('llegadas de hoy conserva la fecha al cambiar de semana y abre la ficha correcta', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 10) });
  const room = { id: 50, numero: 11, piso: 2, capacidad: 2, tipo: 'normal', disponible: false, asignable: true,
    cantidad_huespedes: 1, en_mantenimiento: false, limpieza_pendiente_id: null,
    clientes_activos: [{ id: 7, nombre: 'Ana', apellido: 'Sol', empresa_id: 12 }] };
  const period = { id: 1, empresa_id: 12, empresa: 'Prueba', desde: '2026-12-28', hasta: '2026-12-30', habitaciones: [{ id: 50, numero: 11 }] };
  await page.route('**/api/habitaciones', (route) => route.fulfill({ json: [room] }));
  await page.route('**/api/calendario-contratos?*', (route) => {
    const date = new URL(route.request().url()).searchParams.get('desde');
    return route.fulfill({ json: date === '2026-12-28' ? [period] : [] });
  });
  await page.goto('/');
  const calendar = page.getByRole('region', { name: 'Calendario de contratos' });
  await calendar.getByRole('button', { name: 'Semana siguiente' }).click();
  await expect(calendar).toContainText('No hay períodos pactados para este día.');
  await page.getByRole('button', { name: 'Ver llegadas' }).click();
  await expect(calendar).toContainText('Ocupada por la misma empresa');
  await calendar.getByRole('link', { name: /Habitación 11/ }).click();
  await expect(page.getByRole('button', { name: 'Piso 2' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Habitación 11' })).toBeFocused();
});

test('las llegadas esperan ambas consultas al cambiar de día y permiten reintentar sin ofrecer datos anteriores', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 27, 23, 59, 40) });
  const room = { id: 3, numero: 3, piso: 1, asignable: true, disponible: true, capacidad: 2, en_mantenimiento: false,
    limpieza_pendiente_id: null, cantidad_huespedes: 0, clientes_activos: [] };
  const period = { id: 1, empresa_id: 3, empresa: 'Empresa del lunes', desde: '2026-12-28', hasta: '2026-12-30',
    habitaciones: [{ id: 3, numero: 3 }] };
  let release;
  const slowResponse = new Promise((resolve) => { release = resolve; });
  let delay = false;
  let fail = false;
  await page.route('**/api/habitaciones', async (route) => {
    if (delay) await slowResponse;
    await route.fulfill({ json: [room] });
  });
  await page.route('**/api/calendario-contratos?*', (route) => {
    const monday = new URL(route.request().url()).searchParams.get('desde');
    return route.fulfill({ status: fail ? 503 : 200, json: monday === period.desde ? [period] : [] });
  });
  await page.goto('/');
  const calendar = page.getByRole('region', { name: 'Calendario de contratos' });
  const dashboard = page.getByRole('region', { name: 'Resumen del turno' });
  await expect(calendar).toContainText('Sin entradas pactadas para hoy');
  delay = true;
  await page.clock.fastForward(60_000);
  await expect(calendar).toContainText(period.empresa);
  await expect(calendar).toContainText('Comprobando llegadas');
  await expect(calendar).not.toContainText('habitación disponible');
  await expect(dashboard).not.toContainText('Todo en orden');
  room.disponible = false;
  room.limpieza_pendiente_id = 'pendiente';
  release();
  await dashboard.getByRole('button', { name: 'Ver llegadas' }).click();
  const arrivals = calendar.getByRole('list', { name: 'Habitaciones con entrada pactada hoy' });
  await expect(arrivals).toContainText('Pendiente de limpieza');
  fail = true;
  await page.clock.fastForward(60_000);
  await expect(dashboard).toContainText('Llegadas de hoy sin confirmar');
  await expect(calendar).toContainText('Datos anteriores');
  await expect(arrivals).not.toBeVisible();
  fail = false;
  room.disponible = true;
  room.limpieza_pendiente_id = null;
  await calendar.getByRole('button', { name: 'Reintentar llegadas' }).click();
  await expect(arrivals).toContainText('Disponible');
  await expect(dashboard.getByRole('button', { name: 'Ver llegadas' })).toHaveCount(0);
});
