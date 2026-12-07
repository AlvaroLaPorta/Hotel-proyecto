from flask import Blueprint, jsonify, request

from ..database import write_transaction
from ..services import clientes, estadias

bp = Blueprint('estadias', __name__)


@bp.post('/checkin')
def checkin():
    with write_transaction():
        result = clientes.checkin(request.get_json() or {}).to_dict()
    return jsonify(result), 201


@bp.post('/checkout/<int:room_id>')
def checkout_room(room_id):
    with write_transaction():
        result = estadias.checkout_room(room_id).to_dict()
    return jsonify(result)


@bp.post('/checkout-guest/<int:guest_id>')
def checkout_guest(guest_id):
    with write_transaction():
        room = estadias.checkout_guest(guest_id)
        result = room.to_dict() if room is not None else {'ok': True}
    return jsonify(result)


@bp.post('/reset-all')
def checkout_all():
    with write_transaction():
        released = estadias.checkout_all()
    return jsonify(ok=True, liberadas=released)
