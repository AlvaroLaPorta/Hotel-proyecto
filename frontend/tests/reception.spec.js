import { expect, test } from '@playwright/test';

function room(page, number) {
  return page.getByRole('button', { name: new RegExp(`^Habitación ${String(number).padStart(2, '0')} `) });
}

async function findGuest(dialog, dni, expected) {
  await dialog.getByLabel('DNI', { exact: true }).fill(dni);
  await dialog.getByRole('button', { name: 'Buscar DNI' }).click();
  await expect(dialog.getByRole('status')).toContainText(expected);
}

test('Inicio distingue carga, fallos, vacío confirmado y datos desactualizados', async ({ page }) => {
  let release;
  const firstRequests = new Promise((resolve) => { release = resolve; });
  let roomData;
  let departureData;
  await page.clock.install();
  await page.route('**/api/habitaciones', async (route) => {
    await firstRequests;
    return roomData === undefined ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: roomData });
  });
  await page.route('**/api/proximas-salidas', async (route) => {
    await firstRequests;
    return departureData === undefined ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: departureData });
  });

  await page.goto('/');
  const rooms = page.getByRole('region', { name: 'Habitaciones de ambos pisos' });
  const departures = page.getByRole('region', { name: 'Agenda de salidas' });
  await expect(rooms.getByRole('status')).toHaveText('Cargando las habitaciones…');
  await expect(departures.getByRole('status')).toHaveText('Cargando las próximas salidas…');
  await expect(rooms.getByRole('link')).toHaveCount(0);
  await expect(departures).not.toContainText('No hay salidas previstas');
  release();

  await expect(rooms.getByRole('alert')).toHaveText('No se pudieron cargar las habitaciones.');
  await expect(departures.getByRole('alert')).toHaveText('No se pudieron cargar las próximas salidas.');
  await expect(rooms.getByRole('link')).toHaveCount(0);
  await expect(departures).not.toContainText('No hay salidas previstas');

  roomData = [
    { numero: 1, cantidad_huespedes: 0, en_mantenimiento: null },
    { numero: 2, uso_interno: 'Almacén', cantidad_huespedes: 0, en_mantenimiento: false },
  ];
  await rooms.getByRole('button', { name: 'Reintentar la consulta de las habitaciones' }).press('Enter');
  await expect(rooms.getByRole('link', { name: 'Libres 1 habitación' })).toBeVisible();
  await expect(rooms.getByRole('heading')).toBeFocused();
  await expect(departures.getByRole('alert')).toBeVisible();

  departureData = [];
  await departures.getByRole('button', { name: 'Reintentar la consulta de las próximas salidas' }).click();
  await expect(departures).toContainText('No hay salidas previstas para hoy ni para los próximos 7 días.');

  departureData = undefined;
  roomData = [null];
  await page.clock.fastForward(60_000);
  await expect(rooms.getByRole('alert')).toHaveText('No se pudieron actualizar las habitaciones.');
  await expect(rooms.getByText('Última actualización el')).toBeVisible();
  await expect(rooms.getByRole('link', { name: 'Libres 1 habitación' })).toBeVisible();
  await expect(departures.getByRole('alert')).toHaveText('No se pudieron actualizar las próximas salidas.');
  await expect(departures).toContainText('La última consulta no encontró salidas previstas.');

  departureData = [
    { tipo: 'registrada', id: 1, habitacion_numero: 1, nombre: 'Inés', apellido: 'Prueba', fecha: '2026-12-15',
      registrada: true, cierre_automatico: true, salida_real: '2026-12-15T10:00:00.000Z' },
    { tipo: 'registrada', id: 2, habitacion_numero: 3, nombre: 'Ana', apellido: 'Prueba', fecha: '2026-12-16',
      registrada: true, cierre_automatico: null, salida_real: null },
    { tipo: 'registrada', id: 3, habitacion_numero: null, nombre: { valor: 'Dato inesperado' }, fecha: '2026-02-30',
      registrada: true, cierre_automatico: 'true', salida_real: 'fecha sin formato' },
  ];
  await page.clock.fastForward(60_000);
  const automatic = departures.getByRole('listitem').filter({ hasText: 'Inés Prueba' });
  await expect(departures.getByRole('list', { name: /15\/12\/2026/ })).toContainText('Inés Prueba');
  await expect(automatic).toContainText('Cierre automático el');
  await expect(automatic.locator('time').last()).toHaveAttribute('datetime', '2026-12-15T10:00:00.000Z');
  const legacy = departures.getByRole('listitem').filter({ hasText: 'Ana Prueba' });
  await expect(legacy).toContainText('Salida registrada');
  await expect(legacy.locator('time')).toHaveCount(0);
  const incomplete = departures.getByRole('list', { name: 'Fecha prevista no disponible' }).getByRole('listitem');
  await expect(incomplete).toContainText('Huésped sin nombre registrado');
  await expect(incomplete).toContainText('Sin habitación registrada');
  await expect(incomplete).toContainText('Salida registrada');
  await expect(incomplete).toContainText('Fecha de registro no disponible');
  await expect(incomplete.locator('time')).toHaveCount(0);
  await expect(departures.getByRole('alert')).toHaveCount(0);

  departureData = [null];
  await page.clock.fastForward(60_000);
  await expect(departures.getByRole('alert')).toHaveText('No se pudieron actualizar las próximas salidas.');
  await expect(automatic).toBeVisible();
});

test('Inicio deja terminar el reintento al llegar el momento de la actualización automática anterior', async ({ page }) => {
  let requests = 0;
  let finishRetry;
  const retryResponse = new Promise((resolve) => { finishRetry = resolve; });
  await page.clock.install();
  await page.route('**/api/habitaciones', async (route) => {
    requests += 1;
    if (requests === 1) return route.fulfill({ status: 503, json: {} });
    await retryResponse;
    return route.fulfill({ json: [{ numero: 1, cantidad_huespedes: 0, en_mantenimiento: false }] });
  });

  await page.goto('/');
  const rooms = page.getByRole('region', { name: 'Habitaciones de ambos pisos' });
  await expect(rooms.getByRole('alert')).toBeVisible();
  await page.clock.fastForward(55_000);
  await rooms.getByRole('button', { name: 'Reintentar la consulta de las habitaciones' }).click();
  await expect(rooms.getByRole('status')).toHaveText('Reintentando…');
  await expect.poll(() => requests).toBe(2);
  await page.clock.fastForward(5_000);
  finishRetry();
  await expect(rooms.getByRole('link', { name: 'Libres 1 habitación' })).toBeVisible();
  expect(requests).toBe(2);
});

test('Inicio deja una única navegación y despliega la agenda agrupada por fecha prevista', async ({ page }) => {
  const dates = ['2026-12-13', '2026-12-11', '2026-12-12', '2026-12-11', '2026-12-13', '2026-12-12', '2026-12-11', '2026-12-13', null];
  await page.clock.install({ time: new Date(2026, 11, 11, 12) });
  await page.setViewportSize({ width: 900, height: 550 });
  await page.addInitScript(() => localStorage.setItem('hk-font-size', 'large'));
  await page.route('**/api/proximas-salidas', (route) => route.fulfill({ json: dates.map((fecha, index) => ({
    id: index + 1, nombre: 'Huésped', apellido: String(index + 1), habitacion_numero: index + 11, fecha, registrada: false,
  })) }));

  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Accesos de recepción' })).toHaveCount(0);
  const navigation = page.getByRole('navigation', { name: 'Navegación principal' });
  await expect(navigation.getByRole('link', { name: 'Estadía' })).toBeInViewport({ ratio: 1 });
  const agenda = page.getByRole('region', { name: 'Agenda de salidas' });
  const groups = agenda.getByRole('list');
  await expect(groups).toHaveCount(1);
  await expect(groups.getByRole('listitem')).toHaveCount(3);
  const expand = agenda.getByRole('button', { name: 'Ver todas (9)', exact: true });
  await expand.focus();
  await page.keyboard.press('Enter');
  await expect(groups).toHaveCount(4);
  await expect(groups.nth(0)).toHaveAccessibleName('Hoy 11/12/2026');
  await expect(groups.nth(0).getByRole('listitem')).toHaveCount(3);
  await expect(groups.nth(1)).toHaveAccessibleName('Mañana 12/12/2026');
  await expect(groups.nth(2)).toHaveAccessibleName('13/12/2026');
  await expect(groups.nth(3)).toHaveAccessibleName('Fecha prevista no disponible');
});

test('Inicio permite cargar y consultar fechas pactadas por empresa', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2031, 3, 14, 12));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const calendar = page.getByRole('region', { name: 'Calendario de contratos' });
  const dialog = page.getByRole('dialog');
  await calendar.getByRole('button', { name: 'Empresas', exact: true }).click();
  const companyName = dialog.getByLabel('Nombre de la nueva empresa');
  await companyName.fill('Petrolera de prueba');
  await dialog.getByRole('button', { name: 'Registrar empresa' }).click();
  await expect(dialog.getByRole('list', { name: 'Empresas registradas' })).toContainText('PETROLERA DE PRUEBA');
  await companyName.fill('PETROLERA DE PRUEBA');
  await dialog.getByRole('button', { name: 'Registrar empresa' }).click();
  await expect(dialog.getByRole('alert')).toContainText('La empresa ya está registrada');
  await dialog.getByRole('button', { name: 'Cerrar diálogo' }).click();

  await calendar.getByRole('button', { name: 'Cargar período' }).click();
  await expect(dialog.getByLabel('Entrada pactada')).toHaveValue('2031-04-14');
  await expect(dialog.getByRole('checkbox', { name: 'Habitación 02' })).toHaveCount(0);
  await dialog.getByLabel('Empresa').selectOption({ label: 'PETROLERA DE PRUEBA' });
  await dialog.getByLabel('Salida pactada').fill('2031-04-16');
  await dialog.getByRole('checkbox', { name: 'Habitación 01' }).check();
  await dialog.getByRole('checkbox', { name: 'Habitación 11' }).check();
  await dialog.getByRole('button', { name: 'Guardar período' }).click();
  await expect(calendar.getByText('Entrada pactada')).toBeVisible();
  await expect(calendar.getByText('Habitaciones 01, 11')).toBeVisible();
  await expect(calendar.getByRole('button', { name: /14 de abril, 2 habitaciones pactadas/ })).toHaveAttribute('aria-pressed', 'true');

  await calendar.getByRole('button', { name: 'Semana siguiente' }).click();
  await expect(calendar.getByText('No hay períodos pactados para este día.')).toBeVisible();
  await page.reload();
  const period = calendar.getByRole('listitem').filter({ hasText: 'Habitaciones 01, 11' });
  await expect(period.getByText('PETROLERA DE PRUEBA')).toBeVisible();

  await calendar.getByRole('button', { name: /16 de abril, 0 habitaciones pactadas/ }).click();
  await expect(calendar.getByText('Salida pactada')).toBeVisible();
  await calendar.getByRole('button', { name: 'Editar período de PETROLERA DE PRUEBA' }).click();
  await dialog.getByLabel('Salida pactada').fill('2031-04-17');
  await dialog.getByRole('button', { name: 'Guardar período' }).click();
  await expect(calendar.getByText('Noche pactada', { exact: true })).toBeVisible();

  await calendar.getByRole('button', { name: 'Empresas', exact: true }).click();
  await dialog.getByRole('button', { name: 'Editar empresa PETROLERA DE PRUEBA' }).click();
  await dialog.getByLabel('Nuevo nombre de la empresa').fill('ypf');
  await dialog.getByRole('button', { name: 'Guardar nombre' }).click();
  await expect(dialog.getByRole('list', { name: 'Empresas registradas' })).toContainText('YPF');
  await dialog.getByRole('button', { name: 'Cerrar diálogo' }).click();
  await calendar.getByRole('button', { name: 'Quitar período de YPF' }).click();
  await dialog.getByRole('button', { name: 'Quitar período', exact: true }).click();
  await expect(calendar.getByText('No hay períodos pactados para este día.')).toBeVisible();

  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Clientes' }).click();
  await page.getByRole('button', { name: 'Nuevo cliente' }).click();
  await dialog.getByLabel('DNI', { exact: true }).fill('99002789');
  await dialog.getByLabel('Nombre', { exact: true }).fill('álvaro');
  await dialog.getByLabel('Apellido', { exact: true }).fill('rodríguez');
  await dialog.getByRole('combobox', { name: 'Empresa', exact: true }).selectOption({ label: 'YPF' });
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await dialog.getByRole('button', { name: 'Ahora no' }).click();
  const search = page.getByRole('search', { name: 'Buscar clientes' });
  await search.getByLabel('Nombre o apellido', { exact: true }).fill('alvaro');
  await search.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: 'Álvaro Rodríguez' }).click();
  await expect(page.getByRole('region', { name: 'Datos del cliente' })).toContainText('YPF');
});

test('Inicio permite ampliar una salida de hoy con aviso de contrato y registrar el check-out', async ({ page, request }) => {
  const localDate = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return new Intl.DateTimeFormat('sv-SE').format(date);
  };
  const rooms = await (await request.get('/api/habitaciones')).json();
  const { id } = rooms.find(({ numero }) => numero === 13);
  const arrival = await request.post('/api/checkin', { data: {
    nombre: 'Ana', apellido: 'Extensión', dni: '99002819', habitacion_id: id, empresa: 'Petrolera de recambio',
    hospedaje_desde: localDate(-1), hospedaje_hasta: localDate(0),
  } });
  expect(arrival.status()).toBe(201);
  const reservation = await request.post('/api/calendario-contratos', { data: {
    empresa: 'Petrolera de recambio', desde: localDate(1), hasta: localDate(4), habitaciones_ids: [id],
  } });
  expect(reservation.status()).toBe(201);

  await page.goto('/');
  const agenda = page.getByRole('region', { name: 'Agenda de salidas' });
  const today = agenda.getByRole('list', { name: /^Hoy / });
  await expect(today).toContainText('Ana Extensión');
  await today.getByRole('button', { name: 'Ampliar estadía de Ana Extensión' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ampliar estadía' });
  await expect(dialog).toContainText('Habitación 13');
  await dialog.getByLabel('Nueva fecha de salida').fill(localDate(3));
  await dialog.getByRole('button', { name: 'Guardar ampliación' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Petrolera de recambio');
  await expect(today).toContainText('Pendiente de registro');
  await dialog.getByRole('button', { name: 'Ampliar con cruce' }).click();
  await expect(agenda.getByRole('status')).toContainText('Salida de Ana Extensión ampliada');
  await expect(today).toHaveCount(0);

  await agenda.getByRole('button', { name: 'Registrar salida de Ana Extensión' }).click();
  await page.getByRole('dialog', { name: 'Registrar salida' }).getByRole('button', { name: 'Confirmar salida' }).click();
  await expect(today).toContainText('Salida registrada el');
  await expect(today.getByRole('button')).toHaveCount(0);
  const { id: periodId } = await reservation.json();
  expect((await request.delete(`/api/calendario-contratos/${periodId}`)).ok()).toBeTruthy();

  await page.getByRole('link', { name: /Pendientes de limpieza 1 habitación/ }).click();
  await page.getByRole('button', { name: 'Piso 2' }).click();
  await expect(room(page, 13)).toHaveAttribute('data-highlighted', 'true');
  await room(page, 13).click();
  const details = page.getByRole('region', { name: 'Habitación 13', exact: true });
  await expect(details).toContainText('Pendiente de limpieza');
  await expect(details.getByRole('button', { name: 'Check-in', exact: true })).toHaveCount(0);
  await details.getByRole('button', { name: 'Marcar limpieza completada' }).click();
  await expect(room(page, 13)).toHaveAccessibleName(/Habitación 13 Disponible/);
  await expect(details.getByRole('button', { name: 'Check-in', exact: true })).toBeVisible();
});

test('Estadía ofrece una habitación reservada solo si coincide la empresa de los huéspedes', async ({ page, request }) => {
  const company = await request.post('/api/empresas', { data: { nombre: 'contratista de prueba' } });
  const { id: companyId } = await company.json();
  for (const [dni, empresa_id] of [['99002910', null], ['99002911', companyId]]) {
    await expect(await request.post('/api/clientes', { data: { nombre: 'Rosa', apellido: 'Prueba', dni, empresa_id } })).toBeOK();
  }
  const rooms = await (await request.get('/api/habitaciones')).json();
  const { id: roomId } = rooms.find(({ numero }) => numero === 12);
  const date = new Date();
  const dateFormat = new Intl.DateTimeFormat('sv-SE');
  const today = dateFormat.format(date);
  date.setDate(date.getDate() + 3);
  const reservation = await request.post('/api/calendario-contratos', { data: {
    empresa_id: companyId, desde: today, hasta: dateFormat.format(date), habitaciones_ids: [roomId],
  } });
  await expect(reservation).toBeOK();

  await page.goto('/recepcion');
  const holder = page.getByRole('region', { name: 'Titular de la reserva' });
  const roomSelect = page.getByRole('combobox', { name: 'Habitación', exact: true });
  const reservedOption = roomSelect.getByRole('option', { name: /^Habitación 12 ·/ });
  await holder.getByLabel('DNI del titular').fill('99002910');
  await holder.getByRole('button', { name: 'Buscar DNI exacto' }).click();
  await expect(holder).toContainText('Rosa Prueba');
  await expect(roomSelect.getByRole('option', { name: /^Habitación 11 ·/ })).toHaveCount(1);
  await expect(reservedOption).toHaveCount(0);

  await holder.getByRole('button', { name: 'Cambiar titular' }).click();
  await holder.getByLabel('DNI del titular').fill('99002911');
  await holder.getByRole('button', { name: 'Buscar DNI exacto' }).click();
  await expect(reservedOption).toHaveText('Habitación 12 · Piso 2 · CONTRATISTA DE PRUEBA');
  await page.getByLabel('Personas alojadas').fill('2');
  const companion = page.getByRole('group', { name: 'Huésped 2', exact: true });
  const companySelect = companion.getByRole('combobox', { name: 'Empresa', exact: true });
  await expect(reservedOption).toHaveCount(0);
  await companySelect.selectOption({ label: 'CONTRATISTA DE PRUEBA' });
  await expect(reservedOption).toHaveCount(1);
  await companySelect.selectOption({ label: 'Sin empresa' });
  await expect(reservedOption).toHaveCount(0);

  const { id: periodId } = await reservation.json();
  await expect(await request.delete(`/api/calendario-contratos/${periodId}`)).toBeOK();
});

test('recepción desde el plano, historial y cierre masivo con confirmación', async ({ page, baseURL, request }) => {
  const external = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Habitaciones de ambos pisos' })).toContainText('18 habitaciones');
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Estadía' }).click();
  await expect(page.getByRole('button', { name: 'Check-in', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Check-out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check-out', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Inicio' }).click();
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Clientes' }).click();
  await page.getByRole('button', { name: 'Nuevo cliente' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('DNI').fill('99002001');
  await dialog.getByLabel('Nombre', { exact: true }).fill('Ángela');
  await dialog.getByLabel('Apellido').fill('Prueba');
  await dialog.getByLabel('Teléfono').fill('0000');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await dialog.getByRole('button', { name: 'Ahora no' }).click();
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
  const departure = new Date();
  departure.setDate(departure.getDate() + 2);
  const departureISO = `${departure.getFullYear()}-${String(departure.getMonth() + 1).padStart(2, '0')}-${String(departure.getDate()).padStart(2, '0')}`;
  await dialog.getByLabel('Hasta').fill(departureISO);
  await dialog.getByRole('button', { name: 'Check-in', exact: true }).click();
  await expect(room(page, 1)).toContainText('Ocupada');
  await expect(details).toContainText('Ángela Prueba');
  await expect(details.getByRole('button', { name: 'Poner en mantenimiento' })).toBeDisabled();
  await expect(details).toContainText('La habitación tiene huéspedes alojados.');
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Inicio' }).click();
  const departures = page.getByRole('region', { name: 'Agenda de salidas' });
  await expect(departures).toContainText('Ángela Prueba');
  await expect(departures).toContainText('Habitación 01');
  await expect(departures.locator(`h3 time[datetime="${departureISO}"]`)).toBeVisible();
  await expect(departures).toContainText('Pendiente de registro');
  await page.getByRole('link', { name: /Ocupadas/ }).click();
  await expect(room(page, 1)).toHaveAttribute('data-highlighted', 'true');
  await room(page, 1).click();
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
  await expect(details.getByRole('button', { name: 'Marcar limpieza completada' })).toHaveCount(0);

  const rooms = await (await request.get('/api/habitaciones')).json();
  const reservation = await request.post('/api/calendario-contratos', { data: {
    empresa: 'Petrolera de mantenimiento', desde: '2099-02-01', hasta: '2099-02-05',
    habitaciones_ids: [rooms.find(({ numero }) => numero === 11).id],
  } });
  await expect(reservation).toBeOK();
  await page.reload();
  await page.getByRole('button', { name: 'Piso 2' }).click();
  await expect(page.getByRole('region', { name: 'Plano del piso 2' }).getByRole('button')).toHaveCount(10);
  await expect(details.getByRole('heading', { name: 'Ficha de habitación' })).toBeVisible();
  await room(page, 11).click();
  await expect(details.getByRole('button', { name: 'Poner en mantenimiento' })).toBeDisabled();
  await expect(details).toContainText('Petrolera de mantenimiento del 01/02/2099 al 05/02/2099');
  const { id: contractId } = await reservation.json();
  await expect(await request.delete(`/api/calendario-contratos/${contractId}`)).toBeOK();
  await page.reload();
  await page.getByRole('button', { name: 'Piso 2' }).click();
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
  await expect(dialog).toContainText('Personas: 2. Habitaciones: 2.');
  await dialog.getByRole('button', { name: 'Confirmar cierre masivo' }).click();
  await expect(room(page, 11)).toContainText('Pendiente de limpieza');
  await details.getByRole('button', { name: 'Marcar limpieza completada' }).click();
  await expect(room(page, 11)).toContainText('Disponible');
  await page.getByRole('button', { name: 'Piso 1' }).click();
  await expect(room(page, 1)).toContainText('Pendiente de limpieza');

  await page.goto('/clientes');
  await page.reload();
  await page.getByLabel('DNI', { exact: true }).fill('99002001');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Ángela Prueba' }).click();
  const history = page.getByRole('region', { name: 'Historial de estadías' });
  await expect(history).toContainText('2 tramos cerrados');
  await expect(history.getByRole('rowheader', { name: '11', exact: true })).toBeVisible();
  await expect(history.getByRole('rowheader', { name: '1', exact: true })).toBeVisible();
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('Clientes conserva los filtros, la página y el foco al volver de una ficha', async ({ page, request, baseURL }) => {
  await page.route('**/*', (route) => new URL(route.request().url()).origin === baseURL
    ? route.continue()
    : route.abort());
  const person = { nombre: 'Eva', apellido: 'Coincidencia', empresa: 'Turno local', telefono: '555-0198' };
  const dni = '99002101';
  for (const number of [dni, `1${dni}`, ...Array.from({ length: 8 }, (_, index) => `9900220${index}`), '']) {
    await expect(await request.post('/api/clientes', { data: { ...person, dni: number } })).toBeOK();
  }
  await expect(await request.post('/api/empresas', { data: { nombre: 'Sin coincidencias' } })).toBeOK();

  const rooms = await (await request.get('/api/habitaciones')).json();
  const departure = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const dateLabel = (date) => date.split('-').reverse().join('/');
  for (const [number, start] of [[3, '2020-01-02'], [7, '2022-03-10'], [6, '2022-03-14']]) {
    const roomId = rooms.find((room) => room.numero === number).id;
    const { cliente } = await (await request.get('/api/clientes/buscar-dni/' + dni)).json();
    const response = await request.post('/api/checkin', {
      data: { dni, version: cliente.version, habitacion_id: roomId, hospedaje_desde: start, hospedaje_hasta: departure },
    });
    await expect(response).toBeOK();
    if (number !== 6) {
      const [current] = (await response.json()).clientes_activos;
      await expect(await request.post('/api/checkout-guest/' + current.id, { data: current })).toBeOK();
    }
  }

  await page.goto('/clientes');
  const search = page.getByRole('search', { name: 'Buscar clientes' });
  const results = page.getByRole('table', { name: 'Resultados de clientes' });
  const name = search.getByRole('textbox', { name: 'Nombre o apellido', exact: true });
  const exactDni = search.getByLabel('DNI', { exact: true });
  await exactDni.fill(dni.slice(0, 7));
  await expect(results.getByRole('rowheader')).toHaveCount(2);
  await expect(results).toContainText(`DNI 1${dni}`);
  await exactDni.press('Enter');
  await expect(results.getByRole('rowheader')).toHaveCount(2);
  await exactDni.fill(dni);
  await exactDni.press('Enter');
  const active = results.getByRole('row').filter({ hasText: 'Habitación 6' });
  await expect(results.getByRole('rowheader')).toHaveCount(1);
  await expect(active).toContainText('Hospedado');
  await expect(active).toContainText(dateLabel(departure));

  const newClient = page.getByRole('button', { name: 'Nuevo cliente' });
  await newClient.click();
  const dialog = page.getByRole('dialog');
  const dialogDni = dialog.getByLabel('DNI', { exact: true });
  const givenName = dialog.getByLabel('Nombre', { exact: true });
  const lastName = dialog.getByLabel('Apellido');
  await dialogDni.fill(dni);
  await expect(givenName).toHaveValue(person.nombre);
  await expect(lastName).toHaveValue(person.apellido);
  await expect(dialog.getByRole('button', { name: 'Guardar' })).toHaveCount(0);
  await expect(dialog.getByLabel('Habitación')).toHaveCount(0);
  await dialogDni.fill('99002775');
  await expect(givenName).toHaveValue('');
  await expect(lastName).toHaveValue('');
  await expect(dialog.getByRole('status')).toContainText('DNI sin registrar');
  await dialogDni.fill(dni);
  await dialog.getByRole('button', { name: 'Abrir ficha' }).click();
  await expect(page.getByRole('region', { name: 'Estadía actual' })).toContainText('Hospedado');
  await page.keyboard.press('Escape');
  await expect(newClient).toBeFocused();

  await active.getByText('Habitación 6').click();
  await expect(page.getByRole('region', { name: 'Estadía actual' })).toContainText(dateLabel(departure));
  const history = page.getByRole('table', { name: 'Historial de estadías' });
  await expect(history.getByRole('rowheader')).toHaveText(['7', '3']);
  await expect(history.getByRole('row').nth(1)).toContainText('10/03/2022');
  await expect(history.getByRole('row').nth(1)).toContainText(dateLabel(departure));
  await expect(history.getByRole('row').nth(2)).toContainText('02/01/2020');
  await expect(history.getByRole('row').nth(2)).toContainText('Salida manual');
  await page.getByRole('button', { name: 'Volver a clientes' }).click();

  await search.getByRole('button', { name: 'Limpiar' }).click();
  await name.fill('Eva Coincidencia');
  const additional = search.getByRole('button', { name: 'Filtros adicionales' });
  await additional.click();
  await search.getByRole('textbox', { name: 'Teléfono', exact: true }).fill(person.telefono);
  const company = search.getByRole('combobox', { name: 'Empresa', exact: true });
  await company.selectOption({ label: 'SIN COINCIDENCIAS' });
  await search.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No hay clientes que coincidan' })).toBeVisible();
  await company.selectOption({ label: person.empresa });
  await search.getByRole('button', { name: 'Buscar', exact: true }).click();
  await additional.click();
  const filters = search.getByRole('list', { name: 'Filtros activos' });
  await expect(filters.getByRole('listitem')).toHaveText([
    'Nombre o apellido Eva Coincidencia', 'Teléfono 555-0198', 'Empresa Turno local',
  ]);

  const withoutDni = results.getByRole('row').filter({ hasText: 'Sin DNI registrado' });
  await withoutDni.getByRole('button', { name: 'Eva Coincidencia' }).click();
  await expect(page.getByRole('region', { name: 'Datos del cliente' })).toContainText('Sin registrar');
  await expect(page.getByRole('region', { name: 'Historial de estadías' })).toContainText('Todavía no hay estadías anteriores registradas.');
  await page.getByRole('button', { name: 'Volver a clientes' }).click();

  const pagination = page.getByRole('navigation', { name: 'Páginas de clientes' });
  await pagination.getByRole('button', { name: 'Siguiente' }).click();
  await expect(pagination).toContainText('Página 2 de 2');
  const guest = results.getByRole('button', { name: 'Eva Coincidencia' });
  await guest.focus();
  await guest.press('Enter');
  await expect(page.getByRole('heading', { name: 'Eva Coincidencia' })).toBeFocused();
  await page.getByRole('button', { name: 'Volver a clientes' }).click();
  await expect(pagination).toContainText('Página 2 de 2');
  await expect(name).toHaveValue('Eva Coincidencia');
  await expect(additional).toHaveAttribute('aria-expanded', 'false');
  await expect(filters).toContainText(person.empresa);
  await expect(guest).toBeFocused();

  const { cliente } = await (await request.get('/api/clientes/buscar-dni/' + dni)).json();
  await expect(await request.post('/api/checkout-guest/' + cliente.id, { data: cliente })).toBeOK();
  await guest.press('Enter');
  await page.getByRole('button', { name: 'Editar cliente' }).click();
  await expect(dialog.getByLabel('Dirección')).toHaveCount(0);
  await dialog.getByLabel('Teléfono').fill('555-0198 / 555-0200');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('region', { name: 'Datos del cliente' })).toContainText('555-0198 / 555-0200');
  await page.getByRole('button', { name: 'Archivar cliente' }).click();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(history.getByRole('rowheader')).toHaveText(['6', '7', '3']);
  await page.getByRole('button', { name: 'Archivar cliente' }).click();
  await dialog.getByRole('button', { name: 'Archivar cliente' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Cliente archivado.' })).toBeVisible();
  await expect(pagination).toHaveText('10 clientes');
  await expect(exactDni).toBeFocused();

  await filters.getByRole('button', { name: 'Quitar filtro Empresa Turno local' }).click();
  await expect(filters).not.toContainText(person.empresa);
  await expect(additional).toBeFocused();
  await search.getByRole('button', { name: 'Limpiar' }).click();
  await page.getByRole('button', { name: 'Ver archivados' }).click();
  await results.getByRole('button', { name: 'Eva Coincidencia' }).click();
  await expect(history.getByRole('rowheader')).toHaveText(['6', '7', '3']);
  await page.getByRole('button', { name: 'Restaurar cliente' }).click();
  await dialog.getByRole('button', { name: 'Restaurar cliente' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Cliente restaurado.' })).toBeVisible();
  await page.getByRole('button', { name: 'Volver al listado' }).click();
  await exactDni.fill('99002775');
  await page.getByRole('button', { name: 'Registrar este DNI' }).click();
  await expect(dialogDni).toHaveValue('99002775');
  await expect(dialog.getByRole('status')).toContainText('DNI sin registrar');
});

test('Recepción enlaza el alta con un check-in grupal y registra las salidas', async ({ page, request, baseURL }) => {
  await page.route('**/*', (route) => new URL(route.request().url()).origin === baseURL
    ? route.continue()
    : route.abort());
  const holderDni = '99002801';
  const returningDni = '99002802';
  await expect(await request.post('/api/clientes', {
    data: { dni: returningDni, nombre: 'Clara', apellido: 'Paz' },
  })).toBeOK();

  await page.goto('/recepcion');
  await page.getByRole('textbox', { name: 'DNI del titular' }).fill(holderDni);
  await page.getByRole('button', { name: 'Registrar cliente' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('DNI', { exact: true })).toHaveValue(holderDni);
  await expect(dialog.getByLabel('Habitación')).toHaveCount(0);
  await expect(dialog.getByLabel('Desde')).toHaveCount(0);
  await dialog.getByLabel('Nombre', { exact: true }).fill('Nora');
  await dialog.getByLabel('Apellido').fill('Sosa');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(dialog.getByRole('heading', { name: '¿Querés asignarle una habitación?' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Asignar habitación' }).click();

  const reservation = page.getByRole('region', { name: 'Titular de la reserva' });
  await expect(reservation).toContainText('Nora Sosa');
  await reservation.getByRole('button', { name: 'Cambiar titular' }).click();
  await reservation.getByRole('textbox', { name: 'DNI del titular' }).fill('990.0280');
  const matches = reservation.getByRole('list', { name: 'Coincidencias de DNI' });
  await expect(matches.getByRole('button')).toHaveCount(2);
  await matches.getByRole('button', { name: `Nora Sosa DNI ${holderDni}` }).press('Enter');
  await expect(reservation).toContainText('Nora Sosa');
  await expect(reservation.getByRole('button', { name: 'Cambiar titular' })).toBeVisible();
  await page.getByRole('checkbox', { name: 'El titular se hospeda' }).uncheck();
  const people = page.getByRole('spinbutton', { name: 'Personas alojadas' });
  const roomSelect = page.getByRole('combobox', { name: 'Habitación' });
  await people.fill('3');
  await expect(roomSelect.getByRole('option', { name: /^Habitación 5 ·/ })).toHaveCount(0);
  await people.fill('2');
  await roomSelect.selectOption({ label: 'Habitación 5 · Piso 1' });
  const departure = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Salida prevista').fill(departure);
  const first = page.getByRole('group', { name: 'Huésped 1', exact: true });
  await first.getByLabel('DNI').fill('00280');
  await first.getByRole('button', { name: `Clara Paz DNI ${returningDni}` }).click();
  await expect(first).toContainText('Clara Paz');
  const second = page.getByRole('group', { name: 'Huésped 2', exact: true });
  await second.getByLabel('DNI').fill('99002803');
  await second.getByLabel('Nombre').fill('Rita');
  await second.getByLabel('Apellido').fill('Suárez');
  const summary = page.getByRole('region', { name: 'Resumen del ingreso' });
  await expect(summary).toContainText('Habitación 5 · Piso 1');
  await expect(summary).toContainText(departure.split('-').reverse().join('/'));
  await expect(summary).toContainText('Clara Paz');
  await expect(summary).toContainText('Rita Suárez');
  await page.getByRole('button', { name: 'Confirmar check-in' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Check-in registrado' })).toContainText('habitación 5 para 2 personas');

  await page.reload();
  const mode = page.getByRole('group', { name: 'Operación de recepción' });
  await mode.getByRole('button', { name: 'Check-out', exact: true }).click();
  await page.getByRole('searchbox', { name: 'DNI, nombre o número de habitación' }).fill('002.801');
  const occupied = page.getByRole('region', { name: 'Habitación 5', exact: true });
  await expect(occupied).toContainText('2 personas alojadas');
  await expect(occupied).toContainText('Titular de la reserva: Nora Sosa');
  await expect(occupied.getByRole('button', { name: 'Check-out de Nora Sosa' })).toHaveCount(0);
  await occupied.getByRole('button', { name: 'Check-out de Clara Paz' }).click();
  await dialog.getByRole('button', { name: 'Confirmar check-out' }).click();
  await expect(occupied).toContainText('1 persona alojada');
  await expect(occupied).toContainText('Rita Suárez');
  await occupied.getByRole('button', { name: 'Check-out de toda la habitación' }).click();
  await dialog.getByRole('button', { name: 'Confirmar check-out' }).click();
  await expect(occupied).toHaveCount(0);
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
  const roomAppearance = await room(page, 11).getAttribute('class');
  await editRoom.click();
  await expect(editRoom).toHaveAttribute('aria-expanded', 'true');
  await expect(details.getByLabel('Tipo', { exact: true })).toHaveCount(0);
  await details.getByLabel('Número', { exact: true }).fill('12');
  await details.getByLabel('Capacidad máxima', { exact: true }).fill('3');
  await details.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(details.getByRole('alert')).toContainText('Ya existe la habitación 12');
  await details.getByLabel('Número', { exact: true }).fill('11');
  await details.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(room(page, 11)).toContainText('0/3 huéspedes');
  await expect(room(page, 11)).toHaveClass(roomAppearance);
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

test('Maqueta 3D controla cámara, modo Ver 2 pisos y conserva Isométrica al volver de Planta', async ({ page }) => {
  await page.goto('/habitaciones');
  const details = page.locator('#room-details');
  const view = page.getByRole('group', { name: 'Vista del plano' });
  const camera = page.getByRole('group', { name: 'Cámara de la maqueta 3D' });

  await expect(camera.getByRole('button', { name: 'Isométrica' })).toHaveAttribute('aria-pressed', 'true');
  await camera.getByRole('button', { name: 'Cenital' }).click();
  await expect(camera.getByRole('button', { name: 'Cenital' })).toHaveAttribute('aria-pressed', 'true');

  // Regresión: volver de Planta 2D después de usar Cenital mantiene Isométrica (sin replay obsoleto)
  await view.getByRole('button', { name: 'Planta' }).click();
  await view.getByRole('button', { name: 'Maqueta 3D' }).click();
  await expect(camera.getByRole('button', { name: 'Isométrica' })).toHaveAttribute('aria-pressed', 'true');

  // Modo Ver 2 pisos (vista explotada con 20 unidades interactivas, PA arriba y PB abajo)
  await page.getByRole('button', { name: 'Ver 2 pisos' }).click();
  const bothFloors = page.getByRole('region', { name: 'Plano de ambos pisos' });
  await expect(bothFloors.getByRole('button')).toHaveCount(20);
  await room(page, 11).click();
  await expect(details.getByRole('heading', { name: 'Habitación 11' })).toBeFocused();
  await room(page, 1).click();
  await expect(details.getByRole('heading', { name: 'Habitación 01' })).toBeFocused();
  await camera.getByRole('button', { name: 'Restablecer' }).click();
  await page.getByRole('button', { name: 'Piso 2' }).click();
  await expect(page.getByRole('region', { name: 'Plano del piso 2' }).getByRole('button')).toHaveCount(10);
});

test('Habitaciones muestra señales operativas de hoy, filtros rápidos y tooltip por foco', async ({ page, request }) => {
  const today = new Date();
  const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const todayIso = iso(today);
  const nextWeek = new Date(today);
  nextWeek.setDate(nextWeek.getDate() + 3);
  const rooms = await (await request.get('/api/habitaciones')).json();
  // Preferir una habitación normal de fila inferior (06, 08, 09) para probar el recambio mismo día en placa estrecha
  const floor1Available = rooms.filter((item) => item.piso === 1 && item.disponible);
  const roomTurnover = floor1Available.find((item) => item.tipo === 'normal' && item.numero >= 6) || floor1Available[0];
  const roomArr = floor1Available.find((item) => item.id !== roomTurnover.id);
  expect(roomTurnover && roomArr).toBeTruthy();

  let guest;
  let contract;
  try {
    const checkedIn = await request.post('/api/checkin', {
      data: {
        dni: '99110001',
        nombre: 'Laura',
        apellido: 'Méndez',
        empresa: 'PETROSUR ENERGÍA',
        hospedaje_desde: todayIso,
        hospedaje_hasta: todayIso,
        habitacion_id: roomTurnover.id,
      },
    });
    await expect(checkedIn).toBeOK();
    [guest] = (await checkedIn.json()).clientes_activos;

    const contractRes = await request.post('/api/calendario-contratos', {
      data: {
        empresa: 'Tecpetrol',
        desde: todayIso,
        hasta: iso(nextWeek),
        habitaciones_ids: [roomTurnover.id, roomArr.id],
      },
    });
    await expect(contractRes).toBeOK();
    contract = await contractRes.json();

    await page.goto('/habitaciones');
    const floor = page.getByRole('region', { name: 'Plano del piso 1' });
    await expect(floor.locator('[data-perspective]')).toHaveAttribute('data-perspective', 'true');
    // Accesibilidad: label del buscador oculto visualmente y canvas 3D acompañado por botones HTML nativos
    const searchLabelBox = await page.locator('label[for="room-search"]').boundingBox();
    expect(searchLabelBox && searchLabelBox.width <= 1).toBe(true);
    await expect(floor.locator('canvas')).toBeVisible();

    // En Maqueta 3D se ven estado textual y empresa al mismo tiempo, sin colisión con píldoras de recambio
    const turnoverRoom = room(page, roomTurnover.numero);
    await expect(turnoverRoom.locator('[data-room-status="true"]')).toHaveText('Ocup.');
    await expect(turnoverRoom.locator('[data-room-subtitle="true"]')).toContainText('PETRO');
    const checkNoOverlap = async () => {
      const subBox = await turnoverRoom.locator('[data-room-subtitle="true"]').boundingBox();
      const pillBoxes = await turnoverRoom.locator('[data-room-pill]').evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().left));
      expect(subBox && pillBoxes.length === 2).toBe(true);
      expect(subBox.x + subBox.width).toBeLessThanOrEqual(Math.min(...pillBoxes) + 1);
    };
    await checkNoOverlap();

    const states = page.getByRole('group', { name: 'Resaltar por estado' });
    const departing = states.getByRole('button', { name: /^Salen hoy 1$/ });
    const arriving = states.getByRole('button', { name: /^Llegan hoy 2$/ });
    await departing.click();
    await expect(turnoverRoom).toHaveAttribute('data-highlighted', 'true');
    await expect(room(page, roomArr.numero)).not.toHaveAttribute('data-highlighted', 'true');

    await arriving.click();
    await expect(room(page, roomArr.numero)).toHaveAttribute('data-highlighted', 'true');
    await expect(turnoverRoom).toHaveAttribute('data-highlighted', 'true');
    await arriving.click();

    const depName = `Habitación ${String(roomTurnover.numero).padStart(2, '0')}`;
    const arrName = `Habitación ${String(roomArr.numero).padStart(2, '0')}`;
    await turnoverRoom.focus();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toContainText(depName);
    await expect(tooltip).toContainText('Empresa: PETROSUR ENERGÍA');
    await expect(tooltip).toContainText('Sale hoy');
    await expect(tooltip).toContainText('Llega hoy por contrato: Tecpetrol');

    await page.keyboard.press('Escape');
    await expect(tooltip).toHaveCount(0);

    await room(page, roomArr.numero).focus();
    await expect(tooltip).toContainText(arrName);
    await expect(tooltip).toContainText('Llega hoy por contrato: Tecpetrol');

    // Sin scroll horizontal en escritorio en Maqueta 3D y Planta, y sin colisión en Planta 2D
    expect(await floor.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await page.getByRole('group', { name: 'Vista del plano' }).getByRole('button', { name: 'Planta' }).click();
    await expect(floor.locator('svg')).not.toHaveAttribute('role', 'img');
    await checkNoOverlap();
    expect(await floor.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  } finally {
    if (guest) {
      const out = await request.post(`/api/checkout-guest/${guest.id}`, { data: guest });
      if (out.ok()) {
        const updated = await out.json();
        if (updated.limpieza_pendiente_id) {
          await request.put(`/api/habitaciones/${roomTurnover.id}/limpieza`, { data: updated });
        }
      }
    }
    if (contract?.id) await request.delete(`/api/calendario-contratos/${contract.id}`);
  }
});

test('Habitaciones degrada sin bloquearse si falla la consulta de contratos de hoy', async ({ page }) => {
  await page.route('**/api/calendario-contratos*', (route) => route.fulfill({ status: 503, json: { error: 'Sin servicio' } }));
  await page.goto('/habitaciones');
  const floor = page.getByRole('region', { name: 'Plano del piso 1' });
  await expect(floor.getByRole('button')).toHaveCount(10);
  await expect(page.getByRole('group', { name: 'Resaltar por estado' }).getByRole('button', { name: /Llegan hoy 0/ })).toBeVisible();
  await room(page, 1).click();
  await expect(page.locator('#room-details').getByRole('heading', { name: 'Habitación 01' })).toBeFocused();
});

test('Habitaciones muestra el piso completo en una pantalla angosta', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => localStorage.setItem('hk-font-size', 'large'));
  await page.goto('/habitaciones');

  const view = page.getByRole('group', { name: 'Vista del plano' });
  const plant = view.getByRole('button', { name: 'Planta' });
  const floor = page.getByRole('region', { name: 'Plano del piso 1' });
  await expect(plant).toHaveAttribute('aria-pressed', 'true');
  await expect(floor.getByRole('button')).toHaveCount(10);
  await floor.scrollIntoViewIfNeeded();
  await expect(room(page, 10)).toBeInViewport({ ratio: 1 });
  expect(await floor.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

  await room(page, 4).click();
  const details = page.getByRole('region', { name: 'Habitación 04' });
  await expect(details.getByRole('heading')).toBeFocused();
  await expect(details).toContainText('Sala de Termotanque');

  await view.getByRole('button', { name: 'Maqueta 3D' }).click();
  await expect(floor.locator('[data-perspective]')).toHaveAttribute('data-perspective', 'true');
  await plant.click();
  await expect(room(page, 4)).toHaveAttribute('aria-pressed', 'true');
});

test('Habitaciones hace fallback automático a Planta 2D cuando WebGL no está disponible', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return orig.call(this, type, ...args);
    };
  });

  await page.goto('/habitaciones');
  const floor = page.getByRole('region', { name: 'Plano del piso 1' });
  await expect(floor.locator('[data-perspective]')).toHaveAttribute('data-perspective', 'false');
  await expect(floor.getByRole('button')).toHaveCount(10);
  await expect(page.getByRole('group', { name: 'Vista del plano' }).getByRole('button', { name: 'Maqueta 3D' })).toBeDisabled();
  await room(page, 1).click();
  await expect(page.locator('#room-details').getByRole('heading', { name: 'Habitación 01' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('Habitaciones respeta prefers-reduced-motion, arrastre manual y recupera ante pérdida de contexto WebGL', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/habitaciones');

  const floor = page.getByRole('region', { name: 'Plano del piso 1' });
  const canvas = floor.locator('canvas');
  await expect(canvas).toBeVisible();

  // Arrastrar sobre el canvas para orbitar y pulsar Cenital bajo reduced-motion
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.28, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Cenital' }).click();
  await expect(floor.getByRole('button')).toHaveCount(10);

  // Simular pérdida inesperada de contexto WebGL en ejecución → fallback limpio a Planta 2D con aviso
  await canvas.evaluate((el) => {
    el.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  });
  await expect(floor.locator('[data-perspective]')).toHaveAttribute('data-perspective', 'false');
  await expect(page.getByRole('status').filter({ hasText: 'WebGL no está disponible' })).toBeVisible();
  await expect(floor.getByRole('button')).toHaveCount(10);
  expect(errors).toEqual([]);
});

test('Configuración conserva el tamaño de texto', async ({ page }) => {
  await page.goto('/configuracion');
  const size = page.getByRole('combobox', { name: 'Tamaño de texto', exact: true });
  await size.selectOption('large');
  await expect(page.locator('html')).toHaveCSS('font-size', '16px');
  await page.reload();
  await expect(size).toHaveValue('large');
  await expect(page.locator('html')).toHaveCSS('font-size', '16px');
  await page.getByRole('button', { name: 'Crear copia de seguridad' }).click();
  await expect(page.getByRole('status')).toContainText('Copia creada en:');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Descargar copia' }).click();
  expect((await download).suggestedFilename()).toMatch(/^hotel-.*\.db$/);
});

test('el plano rechaza un cierre viejo, refresca ocupantes y confirma el traslado antes de cambiar de habitación', async ({ page, request }) => {
  const rooms = await (await request.get('/api/habitaciones')).json();
  const origin = rooms.find(({ numero }) => numero === 8);
  const arrival = await request.post('/api/checkin', { data: {
    dni: '99009980', nombre: 'Ana', apellido: 'Anterior', habitacion_id: origin.id,
  } });
  await expect(arrival).toBeOK();
  const [first] = (await arrival.json()).clientes_activos;
  await page.goto('/habitaciones');
  await room(page, 8).click();
  const details = page.locator('#room-details');
  const dialog = page.getByRole('dialog');
  await expect(details.getByRole('button', { name: 'Eliminar' })).toHaveCount(0);
  await details.getByRole('button', { name: 'Check-out total' }).click();
  await expect(dialog).toContainText('Ana Anterior');
  const closed = await request.post('/api/checkout-guest/' + first.id, { data: first });
  await expect(closed).toBeOK();
  await expect(await request.put('/api/habitaciones/' + origin.id + '/limpieza', { data: await closed.json() })).toBeOK();
  const dni = '99009981';
  await expect(await request.post('/api/checkin', { data: {
    dni, nombre: 'Beatriz', apellido: 'Nueva', habitacion_id: origin.id,
  } })).toBeOK();
  await dialog.getByRole('button', { name: 'Confirmar check-out total' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(details.getByRole('alert')).toContainText('Cambió la ocupación');
  await expect(details).toContainText('Beatriz Nueva');
  await room(page, 9).click();
  await details.getByRole('button', { name: 'Check-in', exact: true }).click();
  await findGuest(dialog, dni, 'Cliente encontrado');
  await dialog.getByRole('button', { name: 'Revisar traslado' }).click();
  await expect(dialog).toContainText('de la habitación 8 a la 9');
  await expect(dialog).toContainText('Titular: Sin titular registrado');
  await expect(room(page, 8)).toContainText('Ocupada');
  await dialog.getByRole('button', { name: 'Confirmar traslado' }).click();
  await expect(details).toContainText('Beatriz Nueva');
  await expect(room(page, 8)).toContainText('Pendiente de limpieza');
});
