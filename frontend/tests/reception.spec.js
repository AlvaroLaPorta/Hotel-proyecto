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
  await expect(page.getByRole('region', { name: 'Estado de habitaciones' })).toContainText('18 habitaciones');
  await page.getByRole('link', { name: /Registrar ingreso/ }).click();
  await expect(page.getByRole('button', { name: 'Check-in', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Inicio' }).click();
  await page.getByRole('link', { name: /Gestionar salida/ }).click();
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
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Inicio' }).click();
  const departures = page.getByRole('region', { name: 'Próximas salidas' });
  await expect(departures).toContainText('Ángela Prueba');
  await expect(departures).toContainText('Habitación 01');
  await expect(departures).toContainText('Salida prevista');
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
  await page.getByRole('button', { name: 'Ángela Prueba' }).click();
  const history = page.getByRole('region', { name: 'Historial de estadías' });
  await expect(history).toContainText('2 estadías cerradas');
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

  const rooms = await (await request.get('/api/habitaciones')).json();
  const departure = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const dateLabel = (date) => date.split('-').reverse().join('/');
  for (const [number, start, end] of [
    [3, '2020-01-02', '2020-01-04'],
    [5, '2022-03-10', '2022-03-13'],
    [6, departure, departure],
  ]) {
    const roomId = rooms.find((room) => room.numero === number).id;
    await expect(await request.post('/api/checkin', {
      data: { dni, habitacion_id: roomId, hospedaje_desde: start, hospedaje_hasta: end },
    })).toBeOK();
  }

  await page.goto('/clientes');
  const search = page.getByRole('search', { name: 'Buscar clientes' });
  const results = page.getByRole('table', { name: 'Resultados de clientes' });
  const name = search.getByRole('textbox', { name: 'Nombre o apellido', exact: true });
  const exactDni = search.getByLabel('DNI', { exact: true });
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
  await expect(history.getByRole('rowheader')).toHaveText(['5', '3']);
  await expect(history.getByRole('row').nth(1)).toContainText('10/03/2022');
  await expect(history.getByRole('row').nth(1)).toContainText('13/03/2022');
  await expect(history.getByRole('row').nth(2)).toContainText('02/01/2020');
  await expect(history.getByRole('row').nth(2)).toContainText('04/01/2020');
  await page.getByRole('button', { name: 'Volver a clientes' }).click();

  await search.getByRole('button', { name: 'Limpiar' }).click();
  await name.fill('Eva Coincidencia');
  const additional = search.getByRole('button', { name: 'Filtros adicionales' });
  await additional.click();
  await search.getByRole('textbox', { name: 'Teléfono', exact: true }).fill(person.telefono);
  const company = search.getByRole('textbox', { name: 'Empresa', exact: true });
  await company.fill('Sin coincidencias');
  await search.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No hay clientes que coincidan' })).toBeVisible();
  await company.fill(person.empresa);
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

  await guest.press('Enter');
  await page.getByRole('button', { name: 'Editar cliente' }).click();
  await expect(dialog.getByLabel('Dirección')).toHaveCount(0);
  await dialog.getByLabel('Teléfono').fill('555-0198 / 555-0200');
  await dialog.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('region', { name: 'Datos del cliente' })).toContainText('555-0198 / 555-0200');
  await page.getByRole('button', { name: 'Eliminar cliente' }).click();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(history.getByRole('rowheader')).toHaveText(['5', '3']);
  await page.getByRole('button', { name: 'Eliminar cliente' }).click();
  await dialog.getByRole('button', { name: 'Eliminar cliente' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Cliente eliminado.' })).toBeVisible();
  await expect(pagination).toHaveText('10 clientes');
  await expect(exactDni).toBeFocused();

  await filters.getByRole('button', { name: 'Quitar filtro Empresa Turno local' }).click();
  await expect(filters).not.toContainText(person.empresa);
  await expect(additional).toBeFocused();
  await search.getByRole('button', { name: 'Limpiar' }).click();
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
  await reservation.getByRole('textbox', { name: 'DNI del titular' }).fill(holderDni);
  await expect(reservation).toContainText('Nora Sosa');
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
  await first.getByLabel('DNI (opcional)').fill(returningDni);
  await expect(first).toContainText('Clara Paz');
  const second = page.getByRole('group', { name: 'Huésped 2', exact: true });
  await second.getByLabel('Nombre').fill('Rita');
  await second.getByLabel('Apellido').fill('Suárez');
  await page.getByRole('button', { name: 'Confirmar check-in' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Check-in registrado' })).toContainText('habitación 5 para 2 personas');

  await page.reload();
  const mode = page.getByRole('group', { name: 'Operación de recepción' });
  await mode.getByRole('button', { name: 'Check-out', exact: true }).click();
  await page.getByRole('searchbox', { name: 'DNI, nombre o número de habitación' }).fill(holderDni);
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
});
