from flask import Blueprint, jsonify, request

from ..database import write_transaction
from ..services import clientes, estadias
from ..services.common import ApiError

bp = Blueprint('clientes', __name__)


@bp.get('/clientes')
def list_guests():
    page = max(1, request.args.get('page', 1, type=int))
    per_page = request.args.get('per_page', 10, type=int)
    if per_page < 1:
        raise ApiError('La cantidad por página debe ser al menos 1')
    filters = {
        key: request.args.get(key, '').strip()
        for key in ('nombre', 'empresa', 'telefono', 'dni', 'dni_exacto')
    }
    guests, total = clientes.list_guests(filters, page, per_page)
    return jsonify(clientes=[guest.to_dict() for guest in guests], total=total,
                   page=page, pages=(total + per_page - 1) // per_page)


@bp.get('/clientes/buscar-dni/<dni>')
def find_guest(dni):
    guest = clientes.find_guest(dni)
    return jsonify(found=True, cliente=guest.to_dict()) if guest is not None else jsonify(found=False)


@bp.get('/clientes/dni-duplicados')
def duplicate_dnis():
    return jsonify(clientes=clientes.duplicate_dni_groups())


@bp.post('/clientes')
def create_guest():
    with write_transaction():
        guest, created = clientes.save_guest(
            request.get_json() or {}, require_new=request.args.get('solo_nuevo') == '1',
        )
        result = guest.to_dict()
    return jsonify(result), 201 if created else 200


@bp.put('/clientes/<int:guest_id>')
def update_guest(guest_id):
    with write_transaction():
        guest = clientes.update_guest(guest_id, request.get_json() or {})
        result = guest.to_dict()
    return jsonify(result)


@bp.delete('/clientes/<int:guest_id>')
def delete_guest(guest_id):
    with write_transaction():
        clientes.delete_guest(guest_id)
    return jsonify(ok=True)


@bp.get('/clientes/<int:guest_id>/historial')
def history(guest_id):
    guest, stays = estadias.history(guest_id)
    return jsonify(cliente=guest.to_dict(), estadias=[stay.to_dict() for stay in stays],
                   total_estadias=len(stays))
