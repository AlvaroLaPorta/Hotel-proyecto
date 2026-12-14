const { timingSafeEqual } = require('node:crypto');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const express = require('express');
const { createBackup, projectRoot, writeTransaction } = require('./database');
const { serializeGuest, serializeRoom } = require('./models');
const clients = require('./services/clientes');
const { ApiError, integer } = require('./services/common');
const contracts = require('./services/contratos');
const companies = require('./services/empresas');
const stays = require('./services/estadias');
const rooms = require('./services/habitaciones');

const pageRoutes = ['/', '/habitaciones', '/recepcion', '/clientes', '/configuracion'];

function firstQuery(request, key) {
  const value = request.query[key];
  return Array.isArray(value) ? value[0] : value;
}

function routeId(request) {
  const raw = request.params.id;
  const id = /^\d+$/.test(raw) ? integer(raw) : null;
  if (id === null) throw new ApiError('Registro no encontrado', 404);
  return id;
}

function objectBody(request, message, { optional = false } = {}) {
  if (!request.is('application/json')) {
    if (optional) return {};
    throw new ApiError('La solicitud debe contener datos en formato JSON.', 415);
  }
  const body = request.body ?? (optional ? {} : null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(message);
  return body;
}

function verifyHealthToken(expected, provided) {
  if (!expected) return true;
  const token = Buffer.from(expected);
  const candidate = Buffer.from(provided ?? '');
  return token.length === candidate.length && timingSafeEqual(token, candidate);
}

function createApplication(db, { distPath = join(projectRoot, 'frontend', 'dist'), healthToken } = {}) {
  const app = express();
  const index = join(distPath, 'index.html');
  const missingFrontend = 'Compilá el frontend con npm run build --prefix frontend.';
  app.disable('x-powered-by');

  app.get('/api/health', (req, res) => {
    if (!verifyHealthToken(healthToken, req.get('X-Hotel-Karim'))) return res.sendStatus(404);
    if (!existsSync(index)) return res.status(503).json({ error: missingFrontend });
    res.json({ ok: true });
  });

  const api = express.Router();
  api.use((_req, _res, next) => {
    stays.expireStays(db);
    next();
  });
  api.use(express.json({ strict: false }));

  api.get('/clientes', (req, res) => {
    const page = Math.max(1, integer(firstQuery(req, 'page')) ?? 1);
    const perPage = integer(firstQuery(req, 'per_page')) ?? 10;
    if (perPage < 1) throw new ApiError('La cantidad por página debe ser al menos 1');
    const filters = Object.fromEntries(['nombre', 'empresa', 'empresa_id', 'telefono', 'dni', 'dni_exacto']
      .map((key) => [key, (firstQuery(req, key) ?? '').trim()]));
    res.json(clients.listGuests(db, filters, page, perPage));
  });
  api.get('/clientes/buscar-dni/:dni', (req, res) => {
    const guest = clients.findGuest(db, req.params.dni);
    res.json(guest ? { found: true, cliente: serializeGuest(guest) } : { found: false });
  });
  api.get('/clientes/dni-duplicados', (_req, res) => {
    res.json({ clientes: clients.duplicateDniGroups(db) });
  });
  api.post('/clientes', (req, res) => {
    const data = objectBody(req, 'Revisá los datos del cliente');
    const { created, guest } = writeTransaction(db, () => clients.saveGuest(db, data, firstQuery(req, 'solo_nuevo') === '1'));
    res.status(created ? 201 : 200).json(guest);
  });
  api.put('/clientes/:id', (req, res) => {
    const id = routeId(req);
    const data = objectBody(req, 'Revisá los datos del cliente');
    res.json(writeTransaction(db, () => clients.updateGuest(db, id, data)));
  });
  api.delete('/clientes/:id', (req, res) => {
    const id = routeId(req);
    writeTransaction(db, () => clients.deleteGuest(db, id));
    res.json({ ok: true });
  });
  api.get('/clientes/:id/historial', (req, res) => res.json(stays.history(db, routeId(req))));

  api.get('/habitaciones', (req, res) => {
    res.json(rooms.listRooms(db, integer(firstQuery(req, 'piso'))).map((room) => serializeRoom(db, room)));
  });
  api.get('/habitaciones/disponibles', (_req, res) => res.json(rooms.availableRooms(db)));
  api.put('/habitaciones/:id', (req, res) => {
    const id = routeId(req);
    const data = objectBody(req, 'Revisá los datos de la habitación');
    res.json(writeTransaction(db, () => serializeRoom(db, rooms.updateRoom(db, id, data))));
  });
  api.put('/habitaciones/:id/limpieza', (req, res) => {
    const id = routeId(req);
    const { limpieza_pendiente_id } = objectBody(req, 'Revisá la limpieza pendiente.');
    res.json(writeTransaction(db, () => serializeRoom(db, rooms.completeCleaning(db, id, limpieza_pendiente_id))));
  });

  api.post('/checkin', (req, res) => {
    const data = objectBody(req, 'Revisá los datos del check-in');
    res.status(201).json(writeTransaction(db, () => serializeRoom(db, clients.checkin(db, data))));
  });
  api.post('/checkin-grupal', (req, res) => {
    const data = objectBody(req, 'Ingresá los datos del check-in');
    res.status(201).json(writeTransaction(db, () => serializeRoom(db, clients.checkinGroup(db, data))));
  });
  api.post('/checkout/:id', (req, res) => {
    const id = routeId(req);
    const { huespedes_ids } = objectBody(req, 'Revisá los datos del check-out', { optional: true });
    res.json(writeTransaction(db, () => serializeRoom(db, stays.checkoutRoom(db, id, huespedes_ids))));
  });
  api.post('/checkout-guest/:id', (req, res) => {
    const id = routeId(req);
    const { habitacion_id, hasta_actual } = objectBody(req, 'Revisá los datos del check-out', { optional: true });
    res.json(writeTransaction(db, () => {
      const room = stays.checkoutGuest(db, id, habitacion_id, hasta_actual);
      return room ? serializeRoom(db, room) : { ok: true };
    }));
  });
  api.post('/reset-all', (_req, res) => {
    const released = writeTransaction(db, () => stays.checkoutAll(db));
    res.json({ ok: true, liberadas: released });
  });
  api.get('/proximas-salidas', (_req, res) => res.json(stays.upcomingDepartures(db)));
  api.get('/empresas', (_req, res) => res.json(companies.listCompanies(db)));
  api.post('/empresas', (req, res) => {
    const data = objectBody(req, 'Revisá los datos de la empresa.');
    res.status(201).json(writeTransaction(db, () => companies.saveCompany(db, null, data)));
  });
  api.put('/empresas/:id', (req, res) => {
    const data = objectBody(req, 'Revisá los datos de la empresa.');
    res.json(writeTransaction(db, () => companies.saveCompany(db, routeId(req), data)));
  });
  api.post('/estadias/:id/ampliar', (req, res) => {
    const data = objectBody(req, 'Revisá los datos de la extensión.');
    res.json(writeTransaction(db, () => stays.extendStay(db, routeId(req), data)));
  });
  api.get('/calendario-contratos', (req, res) => {
    res.json(contracts.contractPeriods(db, firstQuery(req, 'desde'), firstQuery(req, 'hasta')));
  });
  api.post('/calendario-contratos', (req, res) => {
    const data = objectBody(req, 'Revisá los datos del período.');
    res.status(201).json(writeTransaction(db, () => contracts.savePeriod(db, null, data)));
  });
  api.put('/calendario-contratos/:id', (req, res) => {
    const data = objectBody(req, 'Revisá los datos del período.');
    res.json(writeTransaction(db, () => contracts.savePeriod(db, routeId(req), data)));
  });
  api.delete('/calendario-contratos/:id', (req, res) => {
    res.json(writeTransaction(db, () => contracts.deletePeriod(db, routeId(req))));
  });
  api.post('/respaldo', async (_req, res) => res.json({ ruta: await createBackup(db) }));
  app.use('/api', api);

  app.use('/assets', express.static(join(distPath, 'assets'), { index: false }));
  app.get(['/icon.ico', '/static/icon.ico'], (_req, res) => res.sendFile(join(distPath, 'icon.ico')));
  app.get(pageRoutes, (_req, res) => {
    if (!existsSync(index)) return res.status(503).send(missingFrontend);
    stays.expireStays(db);
    res.sendFile(index, { maxAge: 0 });
  });
  app.use((_req, res) => res.sendStatus(404));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 404) return res.sendStatus(404);
    if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
    if (error.status === 413 || error.status === 415) return res.sendStatus(error.status);
    if (error.message.includes('UNIQUE constraint failed: clientes.dni')) {
      return res.status(409).json({ error: 'Ya existe un cliente con ese DNI' });
    }
    console.error(error);
    res.status(500).json({ error: 'Ocurrió un error en el servidor.' });
  });
  return app;
}

module.exports = { createApplication };
