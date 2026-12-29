# Hotel Karim

Aplicación de escritorio para recepción. Permite consultar la ocupación, las próximas salidas y los planos de los dos pisos, gestionar huéspedes y revisar su historial de estadías. Electron ejecuta la API local de Node.js con Express y abre el frontend de React en `http://127.0.0.1:5000`. El instalador incluye el runtime, el frontend y sus recursos para trabajar sin conexión.

## Estructura

```text
.
├── backend/
│   ├── server.js                # Arranque y cierre del servidor local
│   ├── application.js           # Rutas de la API y recursos de Vite
│   ├── database.js              # Ruta, esquema y transacciones de SQLite
│   ├── models.js                # Consultas compartidas y formato de respuestas
│   └── services/               # Reglas de recepción
├── frontend/
│   ├── public/                  # Icono y licencia de la fuente
│   ├── src/                     # Pantallas y componentes de React
│   ├── tests/                   # Recorridos de recepción y de Electron
│   └── package-lock.json
├── electron/
│   └── main.js                 # Ventana y proceso del servidor
├── scripts/
│   └── seed.js                  # Completa el segundo piso en una base compatible
├── tests/                       # Pruebas de API y de reapertura de SQLite
├── docs/                        # Planes funcionales
├── archive/                     # Prototipos independientes
├── package.json                 # API, Electron y configuración del instalador
└── package-lock.json
```

Express sirve la entrada compilada de React en las rutas de la aplicación. Los CSS Modules encapsulan los estilos de cada pantalla y componente.

Las habitaciones 2 y 4 corresponden a Almacén y Sala de Termotanque. El cupo, el mantenimiento y la limpieza se validan al asignar una habitación. La estadía sigue activa durante la fecha local «Hasta». Si recepción no registra la salida ni amplía la estadía, el cierre automático se ejecuta en la primera consulta a partir del día siguiente. Cuando sale el último huésped, la habitación queda pendiente de limpieza. Desde la ficha del plano, **Marcar limpieza completada** permite volver a asignarla si está fuera de mantenimiento. El plano se refresca cada minuto mientras está abierto.

La entrada no puede ser futura ni la salida anterior a hoy. El ingreso grupal requiere ambas fechas y una habitación libre; el plano permite sumar huéspedes con cupo y dejar la salida sin fecha. Volver a hacer check-in en la misma habitación actualiza la estadía activa. Para trasladar a alguien, buscá su DNI en el destino y revisá el origen, el titular y las fechas. El nuevo tramo empieza hoy y conserva el ingreso. El historial distingue traslados, salidas manuales y cierres automáticos. La hora de un cierre automático indica cuándo se procesó, no cuándo se retiró el huésped. Los cierres antiguos sin motivo conocido no se clasifican como salidas.

Cada ficha tiene una versión. Si cambia desde que se abrió una confirmación, la API rechaza la operación con 409. En el cierre por habitación y el masivo se verifica el conjunto completo de huéspedes, habitaciones y versiones antes de escribir. Actualizá juntos la API y el frontend: los clientes anteriores no envían esos datos.

En Clientes, **Archivar cliente** oculta la ficha sin borrar su historial. Requiere registrar la salida primero. Usá **Ver archivados** para consultar o restaurar una ficha. Un nuevo ingreso por DNI recupera la misma ficha.

La búsqueda por DNI acepta puntos y espacios y conserva los ceros iniciales. Si varios clientes tienen el mismo DNI normalizado, la búsqueda informa el conflicto para que recepción pueda revisar los registros.

## Desarrollo desde un clon limpio

Usá Node.js 22.16 o superior. Ejecutá estos comandos desde la raíz.

```bash
npm ci
npm ci --prefix frontend
```

Para desarrollar en el navegador, iniciá la API con una base descartable.

```bash
HOTEL_DB_PATH="$(mktemp -d)/hotel.db" npm run server
```

En PowerShell, usá el mismo comando con la ruta temporal configurada en el entorno.

```powershell
$dataDir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ("hotel-karim-" + [guid]::NewGuid()))
$env:HOTEL_DB_PATH = Join-Path $dataDir.FullName "hotel.db"
npm.cmd run server
```

En otra terminal, ejecutá `npm run dev --prefix frontend` y abrí `http://127.0.0.1:5173`. Vite redirige `/api` al puerto 5000. Para usar otro puerto, definí el mismo `HOTEL_PORT` en ambas terminales.

Para probar la aplicación de escritorio, frená el servidor de desarrollo para liberar el puerto 5000. Electron inicia y detiene su propio servidor.

```bash
npm run build
env -u ELECTRON_RUN_AS_NODE HOTEL_DB_PATH="$(mktemp -d)/hotel.db" npm start
```

En PowerShell, conservá la ruta temporal en `HOTEL_DB_PATH` y ejecutá `npm.cmd run build` y `npm.cmd start`.

## Bases de datos y preferencias

| Ubicación | Uso y esquema |
| --- | --- |
| `hotel.db` en la raíz | Desarrollo. El primer arranque crea la base y carga las 20 habitaciones. |
| `%APPDATA%\Hotel Karim\BASE DE DATOS - NO TOCAR\hotel.db` | Ubicación de la base de la aplicación instalada. Node.js abre el archivo que usaba la versión anterior y agrega los enlaces a ingresos grupales y la columna de salida real si faltan. |
| `instance/hotel.db` | Copia de un esquema anterior sin `clientes.dni`, `habitaciones.capacidad` ni la tabla `estadias`. Si se selecciona, el arranque informa la incompatibilidad antes de escribir. |
| `hotel.db` junto al ejecutable | Ubicación de algunas revisiones antiguas. Verificá una copia por separado antes de usarla en un ensayo de actualización. |

`HOTEL_DB_PATH` permite seleccionar un archivo de prueba. Si una base compatible tiene un solo piso, `npm run seed` completa el segundo.

Desde Configuración podés crear una copia completa de SQLite en `RESPALDOS`, junto a la base en uso. Crear o descargar una copia no dispara vencimientos. Usá **Guardar copia como…** (si está disponible) o **Descargar copia** y guardala en otra unidad segura: contiene datos personales.

Antes de actualizar, conservá una copia. Al abrir una base compatible se agregan la versión y el estado de archivo de cada cliente, y se identifican los espacios internos por su número inicial (2 y 4) una sola vez. Renumerarlos después no altera su uso. Para ensayar una recuperación, copiá el respaldo a una carpeta vacía, apuntá `HOTEL_DB_PATH` a ese duplicado y ejecutá la aplicación desde el proyecto. Verificá ocupación e historial antes de sustituir una base. No sobrescribas una base abierta ni mezcles archivos auxiliares de distintas copias.

Para evaluar una copia cerrada sin iniciar la aplicación, ejecutá `node scripts/evaluar-tablas.js "ruta/a/copia.db"`. La [evaluación de tablas](docs/evaluacion-tablas.md) describe los controles, los códigos de salida y los límites del diagnóstico.

Electron conserva el perfil correspondiente al nombre Hotel Karim y al origen `http://127.0.0.1:5000`. El tamaño de texto elegido en Configuración se aplica a toda la aplicación y se guarda en ese perfil. [Rutas de perfil de Electron](https://www.electronjs.org/docs/latest/api/app#getpathname)

Los archivos `archive/index.html` y `archive/hotel_plano.py` contienen prototipos independientes con datos de demostración.

## Pruebas

Ejecutá los comandos desde la raíz.

```bash
npm test
npm run build
npm exec --prefix frontend -- playwright install chromium
npm run test:e2e --prefix frontend
npm run test:electron --prefix frontend
```

La suite de API cubre asignaciones simultáneas, grupos, mantenimiento, check-out automático, traslados, historial y apertura de una base anterior. El recorrido web usa el puerto 5101 y una base temporal. La prueba de Electron requiere una sesión gráfica y el puerto 5000 libre. Usa un perfil y una base temporales, verifica las pantallas y el cierre de la API, y bloquea las solicitudes del frontend a otros orígenes.

## Empaquetado para Windows x64

Junto con el instalador, entregá la [guía de recepción](docs/guia-recepcion.txt) para instalación, check-in, salidas, limpieza y respaldos.

Desde PowerShell, instalá las dependencias con `npm.cmd ci` y `npm.cmd ci --prefix frontend`. Después ejecutá:

```powershell
npm.cmd run dist
```

El comando compila el frontend y genera el instalador en `electron/installer-output/setup_HotelKarim.exe`. El identificador `com.hotelkarim.app` y el modo de instalación por usuario coinciden con la versión anterior.

### Validación en Windows nativo

Para continuar la entrega de 1.1.0 RC2, usá el [traspaso a Windows](docs/continuar-windows.md). Identifica el instalador exacto por SHA-256 y contiene los casos de prueba y el acta de aceptación.

1. En un usuario descartable, instalá la versión anterior y registrá huéspedes de prueba con estadías activas y cerradas. Cerrá la aplicación y respaldá el directorio de datos.
2. Instalá la versión nueva en ese mismo usuario. Abrí Hotel Karim desde el acceso directo y verificá que se recuperen el historial, la ocupación y el perfil.
3. Con la red desconectada, recorré Inicio, Habitaciones, Estadía, Clientes y Configuración. Registrá un ingreso y una salida.
4. Cerrá la ventana y comprobá que el puerto 5000 queda libre. Volvé a abrir Hotel Karim y verificá el arranque.
5. Repetí la instalación en un perfil limpio y comprobá que se crea la base en AppData con las veinte habitaciones.
