from flask import Blueprint, jsonify, request

from ..database import write_transaction
from ..services import habitaciones

bp = Blueprint('habitaciones', __name__)


@bp.get('/habitaciones')
def list_rooms():
    floor = request.args.get('piso', type=int)
    return jsonify([room.to_dict() for room in habitaciones.list_rooms(floor)])


@bp.get('/habitaciones/disponibles')
def available_rooms():
    return jsonify([
        {'id': room.id, 'numero': room.numero, 'piso': room.piso, 'tipo': room.tipo}
        for room in habitaciones.available_rooms()
    ])


@bp.put('/habitaciones/<int:room_id>')
def update_room(room_id):
    with write_transaction():
        result = habitaciones.update_room(room_id, request.get_json() or {}).to_dict()
    return jsonify(result)
