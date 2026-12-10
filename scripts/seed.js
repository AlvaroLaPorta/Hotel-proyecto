const { openDatabase, seedRooms, writeTransaction } = require('../backend/database');

const db = openDatabase();
try {
  const count = writeTransaction(db, () => {
    const rooms = db.prepare('SELECT numero FROM habitaciones').all();
    if (rooms.length >= 20) return 0;
    const existing = new Set(rooms.map(({ numero }) => numero));
    const missing = Array.from({ length: 10 }, (_, index) => index + 11).filter((number) => !existing.has(number));
    seedRooms(db, missing);
    return missing.length;
  });
  console.log(`Habitaciones del segundo piso añadidas: ${count}`);
} finally {
  db.close();
}
