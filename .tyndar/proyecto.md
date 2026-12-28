# Requisitos técnicos

- Recepción: impedir confirmaciones obsoletas incluso tras un reingreso, archivar sin borrar historial, validar fechas e identidad, distinguir traslado de salida. Ver [informe](../docs/analisis-aplicacion.md).
- Electron, Node.js 22.16+, Express local, SQLite y React con Vite. Windows x64.
- Desde la raíz: `npm.cmd ci`, `npm.cmd ci --prefix frontend`, `npm.cmd run build`, `npm.cmd start`. Desarrollo web: `npm.cmd run server` y `npm.cmd run dev --prefix frontend`. No hay un script de lint declarado.
- Validación: `npm.cmd test`, `npm.cmd exec --prefix frontend -- playwright install chromium`, `npm.cmd run test:e2e --prefix frontend` y `npm.cmd run test:electron --prefix frontend`.
- Usar bases temporales para ensayos mediante `HOTEL_DB_PATH`. No publicar respaldos ni datos de huéspedes. Recuperación y empaquetado en el [README](../README.md).
- Rendimiento, compatibilidad y accesibilidad [PENDIENTE]
- Entrega: `npm.cmd run dist`. [PENDIENTE] Validación del instalador en un perfil Windows descartable.

## Recepción · Inicio y Clientes

Objetivo para el personal de recepción de Hotel Karim. Consultar salidas, contratos y disponibilidad en el mismo turno, sin modificar el esquema de datos ni requerir conexión externa.

- **IN-1**. Conservar la navegación principal y entrar a Check-in y Check-out por Estadía. Mostrar las primeras tres salidas por fecha, con las pendientes de hoy primero. Permitir desplegar y contraer sin desplazar el calendario en escritorio. Probar con 0, 3, 20 y 50 salidas y texto grande.
- **IN-2**. Comparar por ID las habitaciones de contratos que empiezan hoy con su estado actual. Revisar toda ocupación, aun de la misma empresa, limpieza, mantenimiento y datos faltantes. Probar cambios de semana y de día, actualización por minuto, reintento y enlace a la ficha del piso correcto. El aviso es informativo y nunca registra ingresos.
- **CL-1**. Listar nombre y DNI, empresa, habitación, estado y salida prevista. Probar la búsqueda, los filtros, la paginación, el regreso a la fila y la lectura en pantalla angosta.
- **PR-1**. Validar con las pruebas de unidad, navegador y Electron indicadas arriba. Para la vista previa local en Linux, compilar con `npm run build`, iniciar con `HOTEL_DB_PATH="$(mktemp -d)/hotel.db" npm run server` sobre una base de demostración aislada y comprobar `http://127.0.0.1:5000/api/health`.

Verificación del 28/12/2026 en Linux. Pasaron las 33 pruebas de Node, 22 recorridos de Chromium y la prueba de Electron. Se verificaron Inicio y Clientes en anchos de 320 a 1400 px con texto grande.
