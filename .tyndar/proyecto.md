# Requisitos técnicos

- Recepción: impedir confirmaciones obsoletas incluso tras un reingreso, archivar sin borrar historial, validar fechas e identidad, distinguir traslado de salida. Ver [informe](../docs/analisis-aplicacion.md).
- Electron, Node.js 22.16+, Express local, SQLite y React con Vite. Windows x64.
- Desde la raíz: `npm.cmd ci`, `npm.cmd ci --prefix frontend`, `npm.cmd run build`, `npm.cmd start`. Desarrollo web: `npm.cmd run server` y `npm.cmd run dev --prefix frontend`. No hay un script de lint declarado.
- Validación: `npm.cmd test`, `npm.cmd exec --prefix frontend -- playwright install chromium`, `npm.cmd run test:e2e --prefix frontend` y `npm.cmd run test:electron --prefix frontend`.
- Usar bases temporales para ensayos mediante `HOTEL_DB_PATH`. No publicar respaldos ni datos de huéspedes. Recuperación y empaquetado en el [README](../README.md).
- Rendimiento, compatibilidad y accesibilidad [PENDIENTE]
- Entrega: `npm.cmd run dist`. [PENDIENTE] Validación del instalador en un perfil Windows descartable.
