from datetime import date

from ..database import db, write_transaction
from ..models import Cliente, Estadia, Habitacion
from .common import get_or_missing
from .habitaciones import active_guests, sync_availability, verify_assignment


def history(guest_id):
    guest = get_or_missing(Cliente, guest_id)
    stays = Estadia.query.filter_by(cliente_id=guest_id).order_by(Estadia.desde.desc(), Estadia.id.desc()).all()
    return guest, stays


def record_stay(guest):
    if guest.habitacion_id:
        room = db.session.get(Habitacion, guest.habitacion_id)
        db.session.add(Estadia(
            cliente_id=guest.id,
            habitacion_id=guest.habitacion_id,
            habitacion_numero=room.numero if room else None,
            desde=guest.hospedaje_desde,
            hasta=guest.hospedaje_hasta,
        ))


def assign_guest(guest, room):
    previous_id = guest.habitacion_id
    next_id = room.id if room else None
    if room and (previous_id != next_id or not guest.activo):
        verify_assignment(room)
    if guest.activo and previous_id != next_id:
        record_stay(guest)

    guest.habitacion = room
    guest.activo = room is not None
    db.session.add(guest)
    db.session.flush()
    if previous_id and previous_id != next_id:
        previous = db.session.get(Habitacion, previous_id)
        if previous:
            sync_availability(previous)
    if room:
        room.disponible = False


def close_stays(guests):
    room_ids = {guest.habitacion_id for guest in guests if guest.habitacion_id}
    for guest in guests:
        record_stay(guest)
        guest.activo = False
        guest.habitacion = None
    db.session.flush()
    for room in Habitacion.query.filter(Habitacion.id.in_(room_ids)):
        sync_availability(room)


def expired_guests():
    return Cliente.query.filter(Cliente.activo.is_(True), Cliente.hospedaje_hasta <= date.today())


def expire_stays():
    expired = expired_guests().first() is not None
    db.session.rollback()
    if not expired:
        return
    with write_transaction():
        close_stays(expired_guests().all())


def checkout_guest(guest_id):
    guest = get_or_missing(Cliente, guest_id)
    room = db.session.get(Habitacion, guest.habitacion_id) if guest.habitacion_id else None
    close_stays([guest])
    return room


def checkout_room(room_id):
    room = get_or_missing(Habitacion, room_id)
    close_stays(active_guests(room.id).all())
    sync_availability(room)
    return room


def checkout_all():
    close_stays(Cliente.query.filter_by(activo=True).all())
    rooms = Habitacion.query.filter_by(en_mantenimiento=False).all()
    for room in rooms:
        room.disponible = True
    return len(rooms)
