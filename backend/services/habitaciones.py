from ..database import db
from ..models import Cliente, Habitacion
from .common import ApiError, get_or_missing

SPECIAL_ROOMS = {2, 4}


def list_rooms(floor):
    query = Habitacion.query
    if floor:
        query = query.filter_by(piso=floor)
    return query.order_by(Habitacion.piso, Habitacion.numero).all()


def available_rooms():
    return (
        Habitacion.query.filter(
            Habitacion.en_mantenimiento.is_not(True),
            ~Habitacion.clientes.any(Cliente.activo.is_(True)),
            Habitacion.numero.not_in(SPECIAL_ROOMS),
        )
        .order_by(Habitacion.piso, Habitacion.numero)
        .all()
    )


def active_guests(room_id):
    return Cliente.query.filter_by(habitacion_id=room_id, activo=True)


def sync_availability(room):
    room.disponible = not room.en_mantenimiento and not active_guests(room.id).count()


def verify_assignment(room, people=1, *, vacant=False):
    if room.en_mantenimiento:
        raise ApiError('Habitación en mantenimiento')
    if room.numero in SPECIAL_ROOMS:
        raise ApiError('Habitación especial, no disponible')
    occupied = active_guests(room.id).count()
    if vacant and occupied:
        raise ApiError('La habitación ya está ocupada. Elegí otra habitación.', 409)
    if occupied + people > room.capacidad:
        raise ApiError(f'Habitación llena (máx {room.capacidad} huéspedes)')


def update_room(room_id, data):
    room = get_or_missing(Habitacion, room_id)
    if 'capacidad' in data:
        try:
            capacity = int(data['capacidad'])
        except (ValueError, TypeError):
            raise ApiError('La capacidad debe ser un número entero') from None
        if capacity < 1:
            raise ApiError('La capacidad debe ser al menos 1')
        if capacity < active_guests(room.id).count():
            raise ApiError('La capacidad es menor a la cantidad de huéspedes activos')
        room.capacidad = capacity
    if 'numero' in data:
        try:
            number = int(data['numero'])
        except (ValueError, TypeError):
            raise ApiError('El número de habitación debe ser un entero') from None
        if Habitacion.query.filter(Habitacion.numero == number, Habitacion.id != room.id).first():
            raise ApiError(f'Ya existe la habitación {number}')
        room.numero = number
    if 'tipo' in data:
        room.tipo = data['tipo']
    if 'en_mantenimiento' in data:
        room.en_mantenimiento = data['en_mantenimiento']
        sync_availability(room)
    return room
