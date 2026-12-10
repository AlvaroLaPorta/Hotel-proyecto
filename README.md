# Hotel Karim

Aplicación de escritorio para recepción. Permite consultar los planos de los dos pisos, gestionar huéspedes y revisar su historial de estadías. Electron abre el frontend de React que sirve Flask en `http://127.0.0.1:5000`. El icono, la fuente Inter y demás recursos se incluyen en la compilación para uso sin internet.

## Estructura

```text
.
├── app.py                       # Entrada de Flask y ciclo de vida del servidor local
├── backend/
│   ├── application.py           # Aplicación Flask, rutas de pantalla y recursos de Vite
│   ├── database.py              # Resolución del archivo y transacciones SQLite
│   ├── models.py                # Modelos de SQLAlchemy
│   ├── routes/                  # API HTTP de clientes, habitaciones y estadías
│   └── services/                # Reglas de recepción y consultas
├── frontend/
│   ├── public/                   # Icono y licencia de la fuente
│   ├── src/
│   │   ├── api/                 # Cliente HTTP común
│   │   ├── components/          # Formularios, botones y diálogos reutilizables
│   │   ├── hooks/               # Lecturas y operaciones de la API
│   │   ├── screens/             # Inicio, Habitaciones, Clientes y Configuración
│   │   ├── styles/              # Tema, preferencias y variables CSS globales
│   │   └── utils/               # Utilidades compartidas (fechas)
│   ├── tests/                   # Recorrido de recepción y prueba de Electron
│   └── package-lock.json
├── electron/
│   ├── main.js                  # Arranque y cierre de Flask
│   └── package-lock.json
├── packaging/
│   └── hotel-karim.spec         # Receta de PyInstaller
├── scripts/
│   └── seed.py                  # Completa el segundo piso en una base compatible
├── tests/                       # Pruebas de API y de reapertura de SQLite
├── docs/                        # Planes funcionales
├── archive/                     # Prototipos independientes
├── requirements.txt
└── requirements-build.txt
```

La estructura toma de Encontrarte Infusiones la separación entre pantallas, componentes, API y estilos compartidos, y entre rutas y servicios. Los CSS Modules encapsulan los estilos de cada pantalla y componente. Flask sirve la misma entrada de Vite en las cuatro rutas y conserva las rutas y formatos de respuesta de `/api`.

Los números 2 y 4 corresponden a Almacén y Sala de Termotanque. La capacidad y el mantenimiento se validan también al asignar desde Clientes. El check-out automático vence en la fecha local «Hasta» inclusive y se ejecuta al consultar la aplicación. El plano se refresca cada minuto mientras está abierto. Volver a hacer check-in del mismo huésped en la misma habitación actualiza la estadía activa. Un traslado registra la estadía anterior y vuelve a evaluar la disponibilidad de ambas habitaciones. La disponibilidad mostrada se calcula según los huéspedes activos y el mantenimiento, incluso si una base anterior dejó el indicador guardado desactualizado. El historial conserva el rango de fechas registrado en la ficha de hospedaje.

## Desarrollo desde un clon limpio

Usá Python 3.12 y Node.js 22.12 o superior. Ejecutá estos comandos desde la raíz del repositorio en Linux.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci --prefix frontend
npm ci --prefix electron
```

En Windows, creá el entorno con `py -3.12 -m venv .venv` y activalo con `.\.venv\Scripts\Activate.ps1`. Después ejecutá los mismos comandos `python -m pip` y `npm ci`.

Para desarrollar en el navegador, iniciá Flask con una base descartable. Usá el entorno virtual activo en ambas terminales.

```bash
HOTEL_DB_PATH="$(mktemp -d)/hotel.db" python app.py
```

```bash
npm run dev --prefix frontend
```

En PowerShell, iniciá Flask con estos comandos.

```powershell
$dataDir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ("hotel-karim-" + [guid]::NewGuid()))
$env:HOTEL_DB_PATH = Join-Path $dataDir.FullName "hotel.db"
python app.py
```

Abrí `http://127.0.0.1:5173`. Vite redirige `/api` a Flask en el puerto 5000. Si ejecutás Flask y Vite con otro puerto de backend, definí el mismo `FLASK_PORT` para los dos procesos.

Para probar la compilación en escritorio, frená el Flask de desarrollo para liberar el puerto 5000. Electron inicia y detiene su propio servidor. Usá una base temporal también para esta prueba.

```bash
npm run build --prefix frontend
env -u ELECTRON_RUN_AS_NODE HOTEL_DB_PATH="$(mktemp -d)/hotel.db" npm start --prefix electron
```

En PowerShell, conservá el `HOTEL_DB_PATH` temporal definido en esa terminal y ejecutá `npm start --prefix electron`. Electron usa el Python del entorno activo. Podés indicar el ejecutable con `HOTEL_PYTHON`.

## Bases de datos y preferencias

| Ubicación | Uso y esquema |
| --- | --- |
| `hotel.db` en la raíz | Desarrollo Flask y Electron desde el código fuente. Tiene DNI, capacidad e historial. Un clon limpio crea el archivo y carga las 20 habitaciones cuando se inicia por primera vez. |
| `instance/hotel.db` | Copia de esquema anterior. Le faltan `clientes.dni`, `habitaciones.capacidad` y la tabla `estadias`. No se encontró un consumidor en el código ni una revisión versionada de Flask que apunte a este archivo. Si se selecciona explícitamente, el arranque informa la incompatibilidad antes de modificarlo. |
| `%APPDATA%\Hotel Karim\BASE DE DATOS - NO TOCAR\hotel.db` | Ejecutable de Flask de la versión instalada. La actualización abre la base de ese usuario en el mismo lugar. |
| `hotel.db` junto al ejecutable | Una revisión anterior a la ubicación de AppData lo resolvía junto al ejecutable congelado. Si encontrás una instalación de esa revisión, verificá el archivo por separado antes de usarlo en un ensayo de actualización. |

`HOTEL_DB_PATH` permite seleccionar explícitamente un archivo de prueba. Las copias locales y los archivos auxiliares de SQLite están excluidos del seguimiento de Git. Si actualizás desde un checkout anterior, copiá las bases que quieras conservar antes de actualizar Git. Para respaldar la base instalada, cerrá la aplicación y copiá el directorio de datos.

La búsqueda por DNI acepta puntos y espacios, conserva los ceros iniciales y compara variantes equivalentes. Si la base contiene varios clientes con el mismo DNI normalizado, la búsqueda informa el conflicto para revisarlo antes de modificar registros existentes.

Desde Configuración podés crear una copia SQLite completa. Se guarda en `RESPALDOS`, junto al archivo de base actual, y la aplicación muestra la ruta de la copia creada. La opción de restauración se incorpora por separado después de probar la recuperación.

Electron conserva el perfil predeterminado que corresponde al nombre de la aplicación y al origen `http://127.0.0.1:5000`. La interfaz usa el modo claro y la paleta del hotel. Conserva las claves `hk-*` guardadas por versiones previas en el perfil aunque por ahora el aspecto se define en CSS y Configuración queda reservada para un uso futuro. [Referencia de perfiles de Electron](https://www.electronjs.org/docs/latest/api/app#getpathname)

Los archivos `archive/index.html` y `archive/hotel_plano.py` son planos de demostración con datos definidos en el propio código. En el historial revisado, Flask usaba `templates/index.html` para Inicio y Electron cargaba la URL de Flask. El prototipo PySide6 puede ejecutarse por separado con `python archive/hotel_plano.py` en un entorno con PySide6.

## Pruebas

Ejecutá los comandos desde la raíz con el entorno virtual activo.

```bash
python -m unittest discover -s tests -v
npm run build --prefix frontend
npm exec --prefix frontend -- playwright install chromium
npm run test:e2e --prefix frontend
npm run test:electron --prefix frontend
```

El recorrido web usa Flask en el puerto 5101 y una base temporal. Si ya tenés Chrome instalado, podés ejecutar `HOTEL_TEST_BROWSER=chrome npm run test:e2e --prefix frontend` en Linux. La prueba de Electron necesita una sesión gráfica y el puerto 5000 libre. Usa un perfil y una base temporales. Las pruebas bloquean las solicitudes del frontend a otros orígenes.

La API cubre capacidad simultánea, mantenimiento, check-out automático, movimientos entre habitaciones, historial y reapertura de una base compatible en la ruta de AppData. El recorrido web prueba el alta por DNI, la búsqueda desde el plano, el registro de un huésped adicional, el check-out individual y el cierre masivo con cancelación y confirmación. Electron comprueba el modo claro con un perfil anterior, la conservación de sus claves, los accesos directos y la recarga de pantallas, las llamadas a la API y la liberación del puerto al salir.

## Empaquetado para Windows x64

Ejecutá en Windows x64 con Python de 64 bits. El ejecutable de PyInstaller se genera para la plataforma de compilación. [Guía de PyInstaller](https://pyinstaller.org/en/stable/usage.html)

Ejecutá estos comandos desde PowerShell en la raíz.

```powershell
py -3.12 -m venv .venv
$python = ".\.venv\Scripts\python.exe"
& $python -m pip install -r requirements-build.txt
npm.cmd ci --prefix frontend
npm.cmd ci --prefix electron
npm.cmd run build --prefix frontend
& $python -m PyInstaller --noconfirm --clean --distpath electron/dist/flask-server --workpath electron/build-temp packaging/hotel-karim.spec
npm.cmd run dist --prefix electron
```

- PyInstaller genera `hotel-karim.exe` y sus dependencias en `electron/dist/flask-server/hotel-karim/`.
- electron-builder genera el instalador NSIS x64 en `electron/installer-output/setup_HotelKarim.exe`. La configuración usa `com.hotelkarim.app`, el nombre Hotel Karim y el instalador por usuario.
- Conservá la carpeta completa de PyInstaller si ejecutás `hotel-karim.exe` por separado. El instalador la copia a los recursos de Electron. [Recursos empaquetados de electron-builder](https://www.electron.build/v26/docs/api/electron-builder.interface.configuration/#extraresources)

### Verificación pendiente en Windows

En un usuario descartable o una VM, ejecutá los comandos de empaquetado de Windows y después comprobá los siguientes escenarios.

1. Instalá la versión anterior, registrá un huésped sintético, cerrá una estadía, dejá otra activa sin fecha de salida vencida y cambiá el tema y un color. Cerrá la app y confirmá el respaldo de `%APPDATA%\Hotel Karim\BASE DE DATOS - NO TOCAR\hotel.db`.
2. Ejecutá `Start-Process -Wait .\electron\installer-output\setup_HotelKarim.exe` en el mismo usuario. Abrí Hotel Karim desde el acceso directo y verificá que la instalación se actualice, que el historial y la ocupación se recuperen y que la interfaz abra en modo claro.
3. Desconectá la red y recorré Inicio, Habitaciones, Clientes y Configuración. Recargá cada pantalla y repetí un check-in y un check-out en la base sintética.
4. Mientras la app esté abierta, comprobá el servidor con `Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -LocalPort 5000` y el ejecutable con `Get-CimInstance Win32_Process -Filter "Name='hotel-karim.exe'"`. Cerrá la ventana y repetí ambos comandos. Verificá que desaparezcan el proceso y el puerto de escucha, y que el siguiente arranque funcione.
5. Instalá también el nuevo instalador en un perfil de Windows limpio y verificá la creación del archivo de AppData y las veinte habitaciones.

En Linux se verificaron la compilación de Vite, el flujo web, Electron y el arranque del ejecutable publicado por PyInstaller para Linux. La generación del `.exe`, la creación del instalador NSIS y la actualización sobre una instalación real requieren el ensayo anterior en Windows.
