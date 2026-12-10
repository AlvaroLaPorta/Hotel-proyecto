"""Complete the second floor of a compatible single-floor database."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import create_app
from backend.database import write_transaction, seed_rooms
from backend.models import Habitacion


def main():
    app = create_app()
    with app.app_context(), write_transaction():
        existing = {room.numero for room in Habitacion.query}
        missing = (set(range(11, 21)) - existing) if len(existing) < 20 else set()
        seed_rooms(sorted(missing))
    print(f'Habitaciones del segundo piso añadidas: {len(missing)}')


if __name__ == '__main__':
    main()
