# Hotel Karim 1.1.0 RC2 · Continuación en Windows x64

**Para el agente que recibe el proyecto.** Terminá la validación del instalador en Windows nativo con perfiles descartables y datos sintéticos. Documentá los resultados al final de este archivo. El dueño del proyecto hará esta etapa en su otra computadora. No publiques ni envíes el paquete al hotel.

## Qué se entrega y qué falta

- Usá el ZIP interno de traspaso. Extraelo en una carpeta nueva. Contiene este documento, el ZIP de distribución y `proyecto-hotel` con fuentes, pruebas y documentación. La copia de trabajo incluye cambios locales sobre `modernizacion-hotel-karim` en `958c14728c75d28564e48efaa6d68e3ea5a1ce1b`. Un clon de ese commit solo carece de los cambios de entrega. La copia incluida no tiene historial Git, bases, dependencias instaladas ni prototipos.
- El archivo a validar es **Hotel-Karim-1.1.0-Windows-x64-RC2.zip**. En el equipo de origen está en `electron/installer-output/entrega-1.1.0-rc2/`. Evitá el instalador suelto de la carpeta superior y el primer candidato. La versión interna sigue siendo 1.1.0. RC2 se identifica por su hash y por el bloqueo del DNI del titular como acompañante.
- En Linux pasaron 45 pruebas Node, 24 Chromium y 1 Electron. Se extrajeron los 87 archivos del instalador y se compararon con la compilación. Se comprobaron los recursos, el código del backend y la ausencia de bases y respaldos. El instalador y el ejecutable no llevan firma digital. No hay certificado configurado para esta compilación.
- [PENDIENTE] Instalación desde cero, actualización de una versión anterior identificada, operación sin red, recuperación y decisión del responsable sobre la firma. Si falta el instalador anterior, completá el resto y dejá la actualización pendiente. El primer candidato del mismo día no sustituye la versión usada en el hotel.

## 1. Identificar los archivos

Ejecutá este bloque en PowerShell desde la carpeta que contiene el ZIP de distribución. No hace falta Node para instalar el producto. Conservá el ZIP intacto. Si un hash difiere, detené la instalación de ese archivo y recuperá el candidato correcto.

```powershell
$zip = Join-Path $PWD 'Hotel-Karim-1.1.0-Windows-x64-RC2.zip'
$hashZip = '1736e41bc0d719712b167a65f7f06ae9871e7db32a3562125534493226c1f573'
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $hashZip) { throw 'ZIP distinto de RC2' }
$destino = Join-Path $env:TEMP ('Karim-RC2-' + [guid]::NewGuid())
Expand-Archive -LiteralPath $zip -DestinationPath $destino
$setup = Join-Path $destino 'setup_HotelKarim.exe'
$guia = Join-Path $destino 'guia-recepcion.txt'
$hashSetup = '9c66c27aa9cb3b8faf9fa37c18a9345a8f79975d2dfce0c8dfa5d4ee1a46dcaf'
$hashGuia = '75e5b25e63967107924657861dc68ea70f29556cf3f42264df751466295cb126'
if ((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -ne $hashSetup) { throw 'Instalador distinto de RC2' }
if ((Get-FileHash -LiteralPath $guia -Algorithm SHA256).Hash -ne $hashGuia) { throw 'Guía distinta de RC2' }
Get-AuthenticodeSignature -FilePath $setup | Select-Object Status
```

Se espera `NotSigned`. El hash identifica el contenido y no acredita al editor. Si Windows o la política del equipo impide instalarlo, documentá el bloqueo. No desactives las protecciones. Si el responsable exige firma, hace falta su certificado o servicio autorizado. Revisar también `build.win.signAndEditExecutable` en `package.json`, actualmente desactivado. No guardar credenciales en el repositorio. Todo cambio de binario requiere un nuevo hash y repetir la validación.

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
3. Instalá RC2 encima, con el mismo usuario. Verificá los accesos directos, el perfil y la apertura del historial y la ocupación anteriores. Si aparece una base vacía inesperada, cerrá y detené ese ensayo. No cargues datos para compensar pérdidas.
4. Creá un respaldo en RC2, cerrá, reabrí y verificá que no haya duplicados. Si la prueba falla, preservá la evidencia sin datos personales y volvé a la instantánea de prueba. No abras una base migrada con la versión vieja.

## 5. Verificar recuperación y corregir fallos

Con Node.js 22.16 o superior, desde `proyecto-hotel`, ejecutá el diagnóstico sobre una copia exportada y cerrada. Sustituí la ruta de ejemplo. El comando no necesita instalar dependencias.

```powershell
$copia = 'C:\Pruebas\copia.db'
node scripts/evaluar-tablas.js "$copia"
$LASTEXITCODE
```

El código 0 indica que los controles pasaron. El 1 señala alertas y el 2 un diagnóstico incompleto. Consultá `docs/evaluacion-tablas.md`. Una copia anterior a la migración puede tener menos columnas. Para comprobar recuperación real, usá otro perfil de prueba limpio, con la aplicación cerrada. Copiá el respaldo de RC2 a la ruta de base indicada en el paso 2 solo si está vacía y su carpeta no tiene archivos auxiliares. Iniciá el producto instalado y compará con el paso 3.5. Conservá la copia exportada intacta.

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

Solo si cambió el producto, generá otro candidato en una carpeta nueva con `npm.cmd run dist -- --config.directories.output=electron/installer-output/nuevo-candidato`. Actualizá identificador, guía, sumas SHA-256 y ZIP de distribución. Repetí las pruebas nativas sobre el instalador nuevo. No reutilices las sumas de RC2.

## Acta para completar

Anotá fecha, versión de Windows y arquitectura, SHA-256 del instalador y versión anterior usada. Registrá resultados sin nombres de huéspedes, documentos, rutas personales, bases ni capturas con datos reales.

| Comprobación | Estado | Evidencia o causa |
| --- | --- | --- |
| Identidad y firma del candidato | [PENDIENTE] | |
| Perfil A, instalación y accesos | [PENDIENTE] | |
| Operación sin conexión, ingresos, salidas y limpieza | [PENDIENTE] | |
| Cierre, puerto, preferencias y reapertura | [PENDIENTE] | |
| Perfil B, actualización e historial | [PENDIENTE] | |
| Exportación, diagnóstico y recuperación | [PENDIENTE] | |
| Decisión del responsable sobre firma y entrega | [PENDIENTE] | |

**Dictamen [PENDIENTE].** Informá qué aprobaste, qué falló y qué faltó probar. Reservá para el cliente únicamente el ZIP de distribución aprobado. El traspaso contiene fuentes internas.
