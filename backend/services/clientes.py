from datetime import date

from sqlalchemy import func

from ..database import db
from ..models import Cliente, Habitacion, Ingreso
from .common import ApiError, get_or_missing, parse_date, validate_dates
from .estadias import assign_guest
from .habitaciones import sync_availability, verify_assignment

CONTACT_FIELDS = ('nombre', 'apellido', 'telefono', 'empresa')


def list_guests(filters, page, per_page):
    query = Cliente.query
    name = filters.get('nombre')
    if name:
        full_name = Cliente.nombre + ' ' + Cliente.apellido
        query = query.filter(full_name.ilike(f'%{name}%'))
    dni = filters.get('dni_exacto')
    if dni:
        query = query.filter(normalized_dni_expression() == normalize_dni(dni))
    for field in ('empresa', 'telefono', 'dni'):
        value = filters.get(field)
        if value:
            if field == 'dni':
                query = query.filter(normalized_dni_expression().ilike(f'%{normalize_dni(value)}%'))
            else:
                query = query.filter(getattr(Cliente, field).ilike(f'%{value}%'))

    total = query.count()
    guests = (query.order_by(Cliente.created_at.desc(), Cliente.id.desc())
              .offset((page - 1) * per_page).limit(per_page).all())
    return guests, total


def normalized_dni_expression():
    return func.replace(func.replace(Cliente.dni, '.', ''), ' ', '')


def normalize_dni(value):
    if not isinstance(value, str):
        raise ApiError('El DNI debe ser un texto')
    normalized = ''.join(value.split()).replace('.', '')
    return normalized or None


def find_guest(dni):
    normalized = normalize_dni(dni)
    if not normalized:
        return None
    matches = Cliente.query.filter(normalized_dni_expression() == normalized).all()
    if len(matches) > 1:
        raise ApiError('Hay varios clientes con este DNI. Revisá los registros antes de continuar.', 409)
    return matches[0] if matches else None


def duplicate_dni_groups():
    groups = {}
    for guest in Cliente.query.filter(Cliente.dni.is_not(None)).order_by(Cliente.id):
        normalized = normalize_dni(guest.dni)
        if normalized:
            groups.setdefault(normalized, []).append(guest)
    return [{
        'dni': dni,
        'clientes': [{
            'id': guest.id,
            'dni': guest.dni,
            'nombre': guest.nombre,
            'apellido': guest.apellido,
        } for guest in guests],
    } for dni, guests in groups.items() if len(guests) > 1]


def normalized_dni(data):
    return normalize_dni(data.get('dni') or '')


def set_contact(guest, data, *, replace=False):
    for field in CONTACT_FIELDS:
        if replace or field in data:
            setattr(guest, field, data.get(field, ''))


def create_guest(data, room, *, from_plan=False, require_new=False):
    dni = normalized_dni(data)
    existing = find_guest(dni) if dni else None
    if require_new and existing:
        raise ApiError('Ya existe un cliente con ese DNI', 409)
    if not (from_plan and existing) and not (data.get('nombre') and data.get('apellido')):
        raise ApiError('Nombre y apellido son obligatorios')

    start = parse_date(data.get('hospedaje_desde'))
    end = parse_date(data.get('hospedaje_hasta'))
    if room and not from_plan and not start:
        start = date.today()
    validate_dates(start, end)

    guest = existing or Cliente(dni=dni, activo=False)
    # Set required fields before inserting, with old dates intact until a prior stay is recorded.
    set_contact(guest, data, replace=not (from_plan and existing))
    assign_guest(guest, room)
    guest.hospedaje_desde = start
    guest.hospedaje_hasta = end
    return guest, existing is None


def save_guest(data, *, require_new=False):
    room_id = data.get('habitacion_id') or None
    room = db.session.get(Habitacion, room_id) if room_id else None
    if room_id and room is None:
        raise ApiError('Habitación no encontrada')
    return create_guest(data, room, require_new=require_new)


def checkin(data):
    room = get_or_missing(Habitacion, data.get('habitacion_id'))
    create_guest(data, room, from_plan=True)
    return room


def checkin_group(data):
    if not isinstance(data, dict):
        raise ApiError('Ingresá los datos del check-in')

    start = parse_date(data.get('hospedaje_desde'))
    end = parse_date(data.get('hospedaje_hasta'))
    today = date.today()
    if not start or not end:
        raise ApiError('Ingresá las fechas de entrada y salida')
    if start > today or end <= today:
        raise ApiError('La entrada debe ser hoy o anterior y la salida debe ser posterior a hoy')

    companions = data.get('huespedes')
    holder_stays = data.get('titular_se_hospeda')
    if not isinstance(companions, list) or type(holder_stays) is not bool:
        raise ApiError('Indicá quiénes se hospedan')
    people = len(companions) + holder_stays
    if not people:
        raise ApiError('Agregá por lo menos un huésped')

    room_id = data.get('habitacion_id')
    holder_id = data.get('titular_id')
    if type(room_id) is not int or type(holder_id) is not int:
        raise ApiError('Elegí el titular de la reserva y la habitación')
    holder = db.session.get(Cliente, holder_id)
    if holder is None:
        raise ApiError('El titular ya no está registrado. Volvé a buscarlo por DNI.', 409)
    room = db.session.get(Habitacion, room_id)
    if room is None:
        raise ApiError('La habitación ya no está disponible', 409)
    verify_assignment(room, people, vacant=True)

    guests = [holder] if holder_stays else []
    used_dnis = {holder.dni} if holder.dni else set()
    for companion in companions:
        if not isinstance(companion, dict):
            raise ApiError('Revisá los datos de los huéspedes')
        dni = normalized_dni(companion)
        if dni and dni in used_dnis:
            raise ApiError('El mismo DNI no puede figurar dos veces en el ingreso')
        if dni:
            used_dnis.add(dni)

        guest = find_guest(dni) if dni else None
        if guest is None:
            names = [companion.get(field) for field in ('nombre', 'apellido')]
            if not all(isinstance(name, str) and name.strip() for name in names):
                raise ApiError('Completá el nombre y el apellido de cada huésped nuevo')
            first_name, last_name = (name.strip() for name in names)
            guest = Cliente(dni=dni, nombre=first_name, apellido=last_name, activo=False)
        guests.append(guest)

    for guest in guests:
        if guest.activo and guest.habitacion_id:
            raise ApiError(f'{guest.nombre} {guest.apellido} ya tiene una estadía activa', 409)

    checkin = Ingreso(titular=f'{holder.nombre} {holder.apellido}', dni_titular=holder.dni)
    db.session.add(checkin)
    for guest in guests:
        assign_guest(guest, room)
        guest.ingreso = checkin
        guest.hospedaje_desde = start
        guest.hospedaje_hasta = end
    db.session.flush()
    return room


def update_guest(guest_id, data):
    guest = get_or_missing(Cliente, guest_id)
    start = parse_date(data['hospedaje_desde']) if 'hospedaje_desde' in data else guest.hospedaje_desde
    end = parse_date(data['hospedaje_hasta']) if 'hospedaje_hasta' in data else guest.hospedaje_hasta
    if 'habitacion_id' in data:
        room_id = data['habitacion_id'] or None
        room = db.session.get(Habitacion, room_id) if room_id else None
        if room_id and room is None:
            raise ApiError('Habitación no encontrada')
        if room and not start:
            start = date.today()
        assign_guest(guest, room)
    validate_dates(start, end)
    for field in ('nombre', 'apellido'):
        if field in data and not data[field]:
            raise ApiError('Nombre y apellido son obligatorios')
    set_contact(guest, data)
    if 'dni' in data:
        guest.dni = normalized_dni(data)
    guest.hospedaje_desde = start
    guest.hospedaje_hasta = end
    return guest


def delete_guest(guest_id):
    guest = get_or_missing(Cliente, guest_id)
    room = guest.habitacion if guest.activo else None
    db.session.delete(guest)
    db.session.flush()
    if room:
        sync_availability(room)
