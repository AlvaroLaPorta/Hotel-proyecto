from flask import Blueprint, jsonify, request

from ..database import write_transaction
from ..services import clientes, estadias
from ..services.common import ApiError

bp = Blueprint('estadias', __name__)


@bp.post('/checkin')
def checkin():
    with write_transaction():
        result = clientes.checkin(request.get_json() or {}).to_dict()
    return jsonify(result), 201


@bp.post('/checkin-grupal')
def checkin_group():
    with write_transaction():
        result = clientes.checkin_group(request.get_json()).to_dict()
    return jsonify(result), 201


@bp.post('/checkout/<int:room_id>')
def checkout_room(room_id):
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        raise ApiError('Revisá los datos del check-out')
    with write_transaction():
        result = estadias.checkout_room(room_id, expected_guest_ids=data.get('huespedes_ids')).to_dict()
    return jsonify(result)


@bp.post('/checkout-guest/<int:guest_id>')
def checkout_guest(guest_id):
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        raise ApiError('Revisá los datos del check-out')
    with write_transaction():
        room = estadias.checkout_guest(guest_id, expected_room_id=data.get('habitacion_id'))
        result = room.to_dict() if room is not None else {'ok': True}
    return jsonify(result)


@bp.post('/reset-all')
def checkout_all():
    with write_transaction():
        released = estadias.checkout_all()
    return jsonify(ok=True, liberadas=released)


@bp.get('/proximas-salidas')
def upcoming_departures():
    return jsonify(estadias.upcoming_departures())
