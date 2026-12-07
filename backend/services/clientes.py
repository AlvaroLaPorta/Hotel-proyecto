from datetime import date

from ..database import db
from ..models import Cliente, Habitacion
from .common import ApiError, get_or_missing, parse_date, validate_dates
from .estadias import assign_guest
from .habitaciones import sync_availability

CONTACT_FIELDS = ('nombre', 'apellido', 'telefono', 'empresa', 'direccion')


def list_guests(filters, page, per_page):
    query = Cliente.query
    name = filters.get('nombre')
    if name:
        query = query.filter(Cliente.nombre.ilike(f'%{name}%') | Cliente.apellido.ilike(f'%{name}%'))
    for field in ('empresa', 'telefono', 'dni'):
        value = filters.get(field)
        if value:
            query = query.filter(getattr(Cliente, field).ilike(f'%{value}%'))

    total = query.count()
    guests = (query.order_by(Cliente.created_at.desc(), Cliente.id.desc())
              .offset((page - 1) * per_page).limit(per_page).all())
    return guests, total


def find_guest(dni):
    return Cliente.query.filter_by(dni=dni.strip()).first()


def normalized_dni(data):
    value = data.get('dni') or ''
    if not isinstance(value, str):
        raise ApiError('El DNI debe ser un texto')
    return value.strip() or None


def set_contact(guest, data, *, replace=False):
    for field in CONTACT_FIELDS:
        if replace or field in data:
            setattr(guest, field, data.get(field, ''))


def create_guest(data, room, *, from_plan=False):
    dni = normalized_dni(data)
    existing = find_guest(dni) if dni else None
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


def save_guest(data):
    room_id = data.get('habitacion_id') or None
    room = db.session.get(Habitacion, room_id) if room_id else None
    if room_id and room is None:
        raise ApiError('Habitación no encontrada')
    return create_guest(data, room)


def checkin(data):
    room = get_or_missing(Habitacion, data.get('habitacion_id'))
    create_guest(data, room, from_plan=True)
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
