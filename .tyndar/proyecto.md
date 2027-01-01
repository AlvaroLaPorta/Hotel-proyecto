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

## Candidato de entrega para recepción

1. **CI-1**. Antes de confirmar el check-in, mostrar habitación, piso, fechas, titular y personas alojadas. Probar el ingreso con acompañantes nuevos y conocidos, y un titular que no se aloja. Mantener el envío y las reglas de estadía.
2. **CI-2**. Ejecutar las tres suites con datos temporales, compilar con `npm run dist -- --config.directories.output=electron/installer-output/entrega-1.1.0` y comprobar que el paquete contiene la interfaz actual y excluye bases y respaldos. Adjuntar una guía de recepción. La publicación queda fuera del alcance.

Verificación del candidato 1.1.0 en Linux. Pasaron 40 pruebas de Node, 24 de Chromium y 1 de Electron. El resumen se probó a 320 px y en escritorio. Se comparó la interfaz empaquetada con `frontend/dist` y se revisó el contenido de `app.asar`. [PENDIENTE] Instalación limpia y actualización en Windows x64 según el README.

## Cierre local y traspaso a Windows

- **CI-3**. Evitar que el titular figure como acompañante cuando recepción indica que no se aloja. Probar en la API un DNI con otro formato después de un alta nueva, sin cambios parciales. En Chromium comprobar el bloqueo, su explicación y la corrección. Volver a generar y verificar el paquete.
- **CI-4**. Entregar al otro agente el candidato exacto, la guía de validación en perfiles descartables y los cambios locales necesarios para reproducirlo. Dejar la aprobación de Windows y la firma [PENDIENTE].
- **BD-1**. Evaluar por separado las siete tablas, sus claves y las reglas de recepción. Consultar solo agregados en modo de lectura, sin iniciar la aplicación sobre la base a evaluar. Probar bases sintéticas válidas, con anomalías e incompatibles. No migrar ni reparar datos en esta tarea.

**Resultado local de RC2 (28/12/2026).** Este candidato sustituye al primero. Compilado con `npm run dist -- --config.directories.output=electron/installer-output/entrega-1.1.0-rc2` en Linux con Wine temporal. Pasaron 45 pruebas Node, 24 Chromium y 1 Electron. Se cotejaron los archivos extraídos del instalador con la compilación y se comprobó el ZIP. La versión de la aplicación sigue siendo 1.1.0. Ver [traspaso y hashes](../docs/continuar-windows.md).

**BD-1.** Ejecutar `node scripts/evaluar-tablas.js "ruta/a/copia.db"` sobre una copia cerrada y `node --test tests/test-evaluar-tablas.test.js` para las pruebas aisladas. Ver [evaluación y límites](../docs/evaluacion-tablas.md). La base local no tiene fichas de huéspedes. [PENDIENTE] Comparar en Windows la copia de ensayo migrada con la referencia previa.

## Plano 3D real interactivo (Habitaciones)

- **FP-1 / FP-2**. Geometría arquitectónica real compartida en `frontend/src/screens/habitaciones/floorGeometry.js` a partir de los planos reales de Planta Baja (293,62 m²) y Planta Alta (219,24 m²), manteniendo la numeración actual de la base (`01–10` con `02` Almacén y `04` Sala de Termotanque; `11–20`), baños apareados, puertas y ventanas reales, y áreas comunes no reservables (en 2D compactas y en 3D a escala).
- **FP-3 / FP-4 / FP-5**. Maqueta 3D interactiva offline con `three@0.188.0`, `@react-three/fiber@9.8.2` y `OrbitControls` nativo de `three/addons` (sin `@react-three/drei`), con presets `Isométrica`, `Cenital` y `Restablecer`, modo `Ver 2 pisos` explotado, foco suave automático al seleccionar habitación (respetando `prefers-reduced-motion`) y botones HTML proyectados accesibles por teclado.
- **FP-6**. Carga diferida (`React.lazy`) fuera del bundle principal, `frameloop="demand"` con sombras bajo demanda (`shadow.autoUpdate = false`), cero red externa y fallback automático a Planta 2D si WebGL no está disponible o pierde contexto.

Verificación del 01/01/2027 en Linux. Pasaron 45 pruebas de Node (`npm test`), compilación Vite (`npm run build`), 27 recorridos de Chromium (`npm run test:e2e --prefix frontend`) y la prueba de escritorio de Electron (`npm run test:electron --prefix frontend`). [PENDIENTE] Probar rendimiento real en GPU integrada de la PC Windows de recepción y regenerar instalador cuando se cierre la entrega.
