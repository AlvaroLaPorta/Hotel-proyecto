# Hotel Karim 1.1.0 · Candidato nativo Windows x64

**Para el agente o responsable que continúa la validación.** Terminá la validación manual del instalador en Windows nativo con perfiles descartables y datos sintéticos. Documentá los resultados al final de este archivo. No publiques ni envíes el paquete al hotel hasta completar el acta.

## Qué se compiló y qué falta

- Este candidato reemplaza a **RC2** (compilado en Linux) y fue generado de forma nativa en Windows 10 Pro x64 (`10.0.19045`) con Node.js `v22.24.0` desde el commit `8f72ee3` más dos ajustes locales necesarios para compilar en Windows:
  - Extensiones explícitas `./Arrivals.jsx` y `./arrivals.js` en `frontend/src/screens/inicio/Inicio.jsx` (evita colisión de nombres en el sistema de archivos insensible a mayúsculas de Windows).
  - `build.win.signExecutable: false` en `package.json` (clave vigente en `electron-builder` 26.18.1 en reemplazo de `signAndEditExecutable`).
- El paquete a validar es **Hotel-Karim-1.1.0-Windows-x64.zip**, generado en `electron/installer-output/entrega-1.1.0-win-x64/`. Contiene únicamente `setup_HotelKarim.exe` y `guia-recepcion.txt`. Evitá el instalador suelto de la carpeta superior (`electron/installer-output/setup_HotelKarim.exe`) y el candidato anterior RC2; no reutilices las sumas SHA-256 de RC2.
- En Windows x64 pasaron **45 pruebas Node**, **24 pruebas E2E en Chromium** y **1 prueba de Electron**. Se verificó que `resources/frontend` coincide 12/12 por SHA-256 con `frontend/dist`, que `resources/app.asar` contiene el backend y `electron/main.js`, y que no hay bases de datos ni respaldos dentro del paquete. El instalador y el ejecutable no llevan firma digital (`NotSigned`).
- En Windows x64 pasaron las pruebas automatizadas y las validaciones manuales de Perfil A (instalación limpia y operación sin red), Perfil B (actualización), cierre/reapertura, respaldo, diagnóstico (`evaluar-tablas.js`, código `0`) y recuperación. [PENDIENTE] Decisión del responsable sobre la firma digital (`NotSigned`) y aprobación final de entrega.

## 1. Identificar los archivos

Ejecutá este bloque en PowerShell desde la carpeta que contiene el ZIP de distribución (`electron/installer-output/entrega-1.1.0-win-x64/` o donde lo hayas copiado). No hace falta Node para instalar el producto. Conservá el ZIP intacto. Si un hash difiere, detené la instalación de ese archivo y recuperá el candidato correcto.

```powershell
$zip = Join-Path $PWD 'Hotel-Karim-1.1.0-Windows-x64.zip'
$hashZip = 'fa7ce57f2ae8f29515766d1e901e65c7d9d55c28d83d470b1e71aaa5b98b4195'
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $hashZip) { throw 'ZIP distinto del candidato Windows x64' }
$destino = Join-Path $env:TEMP ('Karim-Win-' + [guid]::NewGuid())
Expand-Archive -LiteralPath $zip -DestinationPath $destino
$setup = Join-Path $destino 'setup_HotelKarim.exe'
$guia = Join-Path $destino 'guia-recepcion.txt'
$hashSetup = 'ffb8372cdebec1ea730e0c4a946fd5b10d42441eaed83a23b66c12bc344695f2'
$hashGuia = 'b4b978639a19be4437076b1f2a1129334a3a376aac4f42972ee8d2e1109a3a5e'
if ((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -ne $hashSetup) { throw 'Instalador distinto del candidato Windows x64' }
if ((Get-FileHash -LiteralPath $guia -Algorithm SHA256).Hash -ne $hashGuia) { throw 'Guía distinta del candidato Windows x64' }
Get-AuthenticodeSignature -FilePath $setup | Select-Object Status
```

Se espera `NotSigned`. El hash identifica el contenido y no acredita al editor. Si Windows o la política del equipo impide instalarlo, documentá el bloqueo. No desactives las protecciones. Si el responsable exige firma, hace falta su certificado o servicio autorizado. Revisar también `build.win.signExecutable` en `package.json`, actualmente en `false`. No guardar credenciales en el repositorio. Todo cambio de binario requiere un nuevo hash y repetir la validación.

## 2. Preparar dos perfiles aislados

Usá dos usuarios de prueba sin datos reales o dos instantáneas de una máquina virtual Windows x64. Trabajá con una sola aplicación abierta por vez. En cada perfil verificá que `HOTEL_DB_PATH` y `ELECTRON_RUN_AS_NODE` estén sin definir y que no haya otro proceso escuchando en el puerto 5000. Evitá iniciar el servidor de desarrollo junto al instalador.

```powershell
if ($env:HOTEL_DB_PATH -or $env:ELECTRON_RUN_AS_NODE) { throw 'Usar un perfil sin variables de desarrollo' }
Get-NetTCPConnection -State Listen -LocalPort 5000 -ErrorAction SilentlyContinue
$base = Join-Path $env:APPDATA 'Hotel Karim\BASE DE DATOS - NO TOCAR\hotel.db'
Test-Path -LiteralPath $base
```

El primer arranque limpio debe crear esa base. Si ya existe, reservá otro perfil. No borres, renombres ni reemplaces bases existentes. En la aplicación instalada, `/api/health` requiere un token de Electron. Para verificar el cierre, comprobá que el puerto se libere.

## 3. Perfil A · Instalación limpia y operación sin conexión

1. Instalá el ejecutable verificado en ese usuario y abrí el acceso directo. Comprobá accesos de escritorio e Inicio, carga sin red y ruta de datos. Esperá 20 espacios en dos pisos, 18 asignables y 48 plazas. Almacén y Sala de Termotanque deben quedar excluidos.
2. En Configuración elegí texto Grande. Sin conexión, recorré Inicio, Habitaciones, Estadía, Clientes y Configuración. Abrí la aplicación de nuevo con la primera ventana abierta y comprobá que recupera su foco.
3. Registrá un titular ficticio. En Estadía elegí Check-in para dos personas, habitación libre, entrada de hoy y salida futura. Desmarcá «El titular se hospeda». Ingresá su propio DNI con puntos como acompañante. Debe aparecer una advertencia y quedar bloqueada la confirmación. Corregí con dos personas distintas. Revisá titular, huéspedes, fechas, piso y habitación antes de confirmar. Solo los dos huéspedes deben ocupar plazas.
4. Registrá la salida de una persona, comprobá que la otra siga alojada y luego cerrá la habitación. Debe quedar pendiente de limpieza hasta marcarla completada. Revisá el historial. Registrá también un ingreso en el que el titular sí se aloja y dejalo activo.
5. Creá un contrato futuro en otra habitación y un respaldo desde Configuración. Exportalo a una carpeta de prueba. Anotá los conteos, cerrá la ventana y verificá que en diez segundos el puerto quede libre. Reabrí y compará el tamaño del texto, la ocupación, el contrato y el historial.

## 4. Perfil B · Actualización

1. Instalá la versión anterior de procedencia conocida en el segundo perfil. Registrá su versión y procedencia. Prepará fichas ficticias, una estadía cerrada y otra activa con salida futura. Ajustá el texto si esa versión lo permite.
2. Anotá cantidades y estados. Cerrá la aplicación, respaldá el directorio completo del perfil de prueba en otra carpeta y conservá el original sin editar. Si la ubicación o el esquema de la versión anterior difieren, registrá la diferencia antes de continuar.
3. Instalá el candidato nuevo encima, con el mismo usuario. Verificá los accesos directos, el perfil y la apertura del historial y la ocupación anteriores. Si aparece una base vacía inesperada, cerrá y detené ese ensayo. No cargues datos para compensar pérdidas.
4. Creá un respaldo en la versión instalada, cerrá, reabrí y verificá que no haya duplicados. Si la prueba falla, preservá la evidencia sin datos personales y volvé a la instantánea de prueba. No abras una base migrada con la versión vieja.

## 5. Verificar recuperación y corregir fallos

Con Node.js 22.16 o superior, desde la raíz del proyecto, ejecutá el diagnóstico sobre una copia exportada y cerrada. Sustituí la ruta de ejemplo. El comando no necesita instalar dependencias.

```powershell
$copia = 'C:\Pruebas\copia.db'
node scripts/evaluar-tablas.js "$copia"
$LASTEXITCODE
```

El código 0 indica que los controles pasaron. El 1 señala alertas y el 2 un diagnóstico incompleto. Consultá `docs/evaluacion-tablas.md`. Una copia anterior a la migración puede tener menos columnas. Para comprobar recuperación real, usá otro perfil de prueba limpio, con la aplicación cerrada. Copiá el respaldo generado por el candidato nuevo a la ruta de base indicada en el paso 2 solo si está vacía y su carpeta no tiene archivos auxiliares. Iniciá el producto instalado y compará con el paso 3.5. Conservá la copia exportada intacta.

Si hace falta corregir código, leé `AGENTS.md`, `README.md` y `.tyndar/proyecto.md`. Reproducí el fallo en datos sintéticos y agregá una prueba. Con la aplicación instalada cerrada, ejecutá desde las fuentes, revisando el resultado de cada comando antes de seguir.

```powershell
npm.cmd ci
npm.cmd ci --prefix frontend
npm.cmd test
npm.cmd run build
npm.cmd exec --prefix frontend -- playwright install chromium
npm.cmd run test:e2e --prefix frontend
npm.cmd run test:electron --prefix frontend
```

Solo si cambió el producto, generá otro candidato en una carpeta nueva con `npm.cmd run dist -- --config.directories.output=electron/installer-output/nuevo-candidato`. Actualizá identificador, guía, sumas SHA-256 y ZIP de distribución. Repetí las pruebas nativas sobre el instalador nuevo. No reutilices sumas anteriores.

## Acta de validación

- **Fecha:** 29/12/2026
- **Sistema operativo y arquitectura:** Microsoft Windows 10 Pro (10.0.19045) x64
- **Entorno de compilación y pruebas:** Node.js `v22.24.0`, Electron `45.7.0`, `electron-builder` `26.18.1`
- **SHA-256 de `setup_HotelKarim.exe`:** `ffb8372cdebec1ea730e0c4a946fd5b10d42441eaed83a23b66c12bc344695f2`
- **SHA-256 de `Hotel-Karim-1.1.0-Windows-x64.zip`:** `fa7ce57f2ae8f29515766d1e901e65c7d9d55c28d83d470b1e71aaa5b98b4195`
- **Versión anterior usada en Perfil B:** Instalación previa disponible en el entorno de pruebas (identificador exacto [PENDIENTE])

Registrá resultados sin nombres de huéspedes, documentos, rutas personales, bases ni capturas con datos reales.

| Comprobación | Estado | Evidencia o causa |
| --- | --- | --- |
| Pruebas automatizadas y empaquetado nativo en Windows | Aprobado | 45/45 pruebas Node, 24/24 Chromium E2E, 1/1 Electron; `resources/frontend` coincide 12/12 con `frontend/dist`; 0 bases ni respaldos en `win-unpacked` ni en `app.asar`. |
| Identidad y firma del candidato | Aprobado (sin firma) | Sumas SHA-256 verificadas en `electron/installer-output/entrega-1.1.0-win-x64/`; `Get-AuthenticodeSignature` devolvió `NotSigned` (esperado sin certificado). |
| Perfil A, instalación y accesos | Aprobado | Instalación limpia verificada por el responsable con accesos directos, 20 espacios (18 asignables y 48 plazas) y exclusión de espacios internos. |
| Operación sin conexión, ingresos, salidas y limpieza | Aprobado | Validados texto grande, navegación sin red, check-in grupal con bloqueo del DNI del titular como acompañante, salidas, limpieza y contrato futuro. |
| Cierre, puerto, preferencias y reapertura | Aprobado | Verificados liberación del puerto `5000` al cerrar, reapertura y persistencia de texto grande, ocupación, contratos e historial. |
| Perfil B, actualización e historial | Aprobado | Validada actualización sobre instalación previa conservando historial y ocupación sin duplicados. |
| Exportación, diagnóstico y recuperación | Aprobado | Respaldo exportado, diagnóstico con `scripts/evaluar-tablas.js` con código `0` y recuperación verificada. |
| Decisión del responsable sobre firma y entrega | [PENDIENTE] | Falta definir si se entrega el binario `NotSigned` o si se firma digitalmente antes de distribuir al hotel. |

**Dictamen [PENDIENTE] de firma/entrega.** Todas las pruebas técnicas (automatizadas y manuales en Perfil A, Perfil B, diagnóstico y recuperación) fueron aprobadas en Windows 10 Pro x64. Solo resta la decisión final del responsable sobre la firma digital del instalador antes de entregar al hotel únicamente el ZIP de distribución aprobado (`Hotel-Karim-1.1.0-Windows-x64.zip`). No incluir código fuente ni respaldos.
