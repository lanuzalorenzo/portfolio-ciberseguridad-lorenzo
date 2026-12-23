# Comandos — caída intermitente del CLR por libunwind

Las rutas de la solución y de los volcados se sustituyen por `$SOLUCION` y `$DUMP`. No se publica el nombre del repositorio ni la ruta del equipo.

## 1. Entorno

`RUNTIME` es la raíz del runtime que muestra `dotnet --info`; en este equipo, la del paquete de Ubuntu.

```bash
RUNTIME="<raíz del runtime que muestra dotnet --info>"

uname -sr
. /etc/os-release && echo "$PRETTY_NAME"
getconf GNU_LIBC_VERSION
dotnet --version
dotnet --info
snap list dotnet-sdk-100
dpkg-query -W -f='${Package} ${Version}\n' 'libunwind*'
ldd "$RUNTIME/shared/Microsoft.NETCore.App/10.0.14/libcoreclr.so" | grep -i unwind
```

Salida saneada:

```text
Linux 7.0.0-38-generic
Ubuntu 26.04.1 LTS
glibc 2.43
10.0.114

Host:
  Version:      10.0.14
  Architecture: x64

.NET SDKs installed:
  10.0.114 [ruta del SDK empaquetado por Ubuntu]

.NET runtimes installed:
  Microsoft.AspNetCore.App 10.0.14 [ruta del runtime empaquetado por Ubuntu]
  Microsoft.NETCore.App 10.0.14 [ruta del runtime empaquetado por Ubuntu]

dotnet-sdk-100  10.0.114  40  latest/stable  canonical**

libunwind8 1.8.3-0ubuntu1

libunwind-x86_64.so.8 => /usr/lib/x86_64-linux-gnu/libunwind-x86_64.so.8
libunwind.so.8 => /usr/lib/x86_64-linux-gnu/libunwind.so.8
```

El detalle completo está en [`artefactos/entorno.txt`](artefactos/entorno.txt).

## 2. Verificación con paralelismo por defecto

Diez tandas secuenciales; en cada una, una build y un test. La variable `MSBUILDDISABLENODEREUSE=1` evita reutilizar nodos, no impide crearlos durante la tanda.

```bash
cd "$SOLUCION"
export MSBUILDDISABLENODEREUSE=1

for i in $(seq 1 10); do
  dotnet build "$SOLUCION" -c Release --no-restore
  dotnet test  "$SOLUCION" -c Release --no-build --no-restore
done
```

Resultado saneado:

```text
tanda 01 build=0   test=0   OK
tanda 02 build=0   test=0   OK
tanda 03 build=0   test=134 FALLO
tanda 04 build=0   test=0   OK
tanda 05 build=0   test=0   OK
tanda 06 build=0   test=0   OK
tanda 07 build=0   test=134 FALLO
tanda 08 build=0   test=0   OK
tanda 09 build=0   test=0   OK
tanda 10 build=0   test=0   OK

RESULTADO: 2 de 10 tandas con fallo del CLR
```

Salida de una tanda fallida:

```text
Fatal error.
Internal CLR error. (0x80131506)
```

## 3. Verificación con un solo nodo

```bash
cd "$SOLUCION"
export MSBUILDDISABLENODEREUSE=1

for i in $(seq 1 10); do
  dotnet build "$SOLUCION" -c Release --no-restore -m:1
  dotnet test  "$SOLUCION" -c Release --no-build --no-restore -m:1
done
```

Resultado saneado:

```text
tanda 01 build=0 test=0 OK
tanda 02 build=0 test=0 OK
tanda 03 build=0 test=0 OK
tanda 04 build=0 test=0 OK
tanda 05 build=0 test=0 OK
tanda 06 build=0 test=0 OK
tanda 07 build=0 test=0 OK
tanda 08 build=0 test=0 OK
tanda 09 build=0 test=0 OK
tanda 10 build=0 test=0 OK

RESULTADO: 0 de 10 tandas con fallo del CLR
```

## 4. Lectura del volcado

```bash
export DOTNET_ROOT="$RUNTIME"
dotnet-dump analyze "$DUMP" -c "setthread 8" -c "pe" -c "threads"
dotnet-dump analyze "$DUMP" -c "clrstack -all"
```

Salida saneada del volcado de las 10:55:

```text
> setthread 8
> pe
Exception object: 00007d064cc00178
Exception type:   System.ExecutionEngineException
Message:          <none>
InnerException:   <none>
StackTrace (generated):
<none>
StackTraceString: <none>
HResult: 80131506

*8 0xD0F5
```

En el volcado de las 10:30 se fijó el hilo 19 (`0x5AB6`) y la firma fue la misma. `clrstack -all` devolvió cuatro hilos en `StartNewNode` en el primero y cinco en el segundo.

## 5. Comprobación de `libunwind` y binarios de .NET (2026-12-23)

```bash
date -I
dpkg-query -W -f='${Package} ${Version}\n' 'libunwind*'
apt-cache policy libunwind8
apt list --upgradable 2>/dev/null | grep -i unwind || echo "sin actualizaciones de libunwind"
zcat /usr/share/doc/libunwind8/changelog.Debian.gz | head -8
ls -l /usr/lib/x86_64-linux-gnu/libunwind.so.8*

command -v dotnet
readlink -f "$(command -v dotnet)"
dotnet --version
dotnet --list-runtimes
DOTNET_ROOT="$(dirname "$(readlink -f "$(command -v dotnet)")")"
ls -l "$DOTNET_ROOT/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so"
readelf -d "$DOTNET_ROOT/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so" | grep NEEDED
ldd "$DOTNET_ROOT/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so"
ldd "$DOTNET_ROOT/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so" | grep -i unwind; echo "grep_unwind_exit=$?"

ls -l /snap/dotnet-sdk-100/current/usr/lib/dotnet/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so
/snap/dotnet-sdk-100/current/usr/bin/dotnet --version
/snap/dotnet-sdk-100/current/usr/bin/dotnet --list-runtimes
readelf -d /snap/dotnet-sdk-100/current/usr/lib/dotnet/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so | grep NEEDED
ldd /snap/dotnet-sdk-100/current/usr/lib/dotnet/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so
```

Salida saneada:

```text
2026-12-23
libunwind8 1.8.3-0ubuntu1

libunwind8:
  Instalados: 1.8.3-0ubuntu1
  Candidato:  1.8.3-0ubuntu1

sin actualizaciones de libunwind

libunwind (1.8.3-0ubuntu1) resolute; urgency=medium

  * Non-maintainer upload.
  * New upstream bug fix release.
  * Apply upstream patch to fix ftbfs with GCC 15. Closes: #1097282.

-rw-r--r-- 1 root root 72008 nov 15  2025 /usr/lib/x86_64-linux-gnu/libunwind.so.8.2.0

<ruta del perfil del usuario>/dotnet
<ruta del perfil del usuario>/.dotnet/dotnet
10.0.404
Microsoft.AspNetCore.App 10.0.15 [<ruta del perfil del usuario>/.dotnet/shared/Microsoft.AspNetCore.App]
Microsoft.NETCore.App 10.0.15 [<ruta del perfil del usuario>/.dotnet/shared/Microsoft.NETCore.App]

-rwxr-xr-x 1 usuario usuario 7115176 nov 23 16:28 <ruta del perfil del usuario>/.dotnet/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so

NEEDED:
  libgcc_s.so.1
  libpthread.so.0
  librt.so.1
  libdl.so.2
  libstdc++.so.6
  libm.so.6
  libc.so.6
  ld-linux-x86-64.so.2

ldd (completo, 9 líneas):
	linux-vdso.so.1 (0x…)
	libgcc_s.so.1 => /usr/lib/x86_64-linux-gnu/libgcc_s.so.1 (0x…)
	libpthread.so.0 => /usr/lib/x86_64-linux-gnu/libpthread.so.0 (0x…)
	librt.so.1 => /usr/lib/x86_64-linux-gnu/librt.so.1 (0x…)
	libdl.so.2 => /usr/lib/x86_64-linux-gnu/libdl.so.2 (0x…)
	libstdc++.so.6 => /usr/lib/x86_64-linux-gnu/libstdc++.so.6 (0x…)
	libm.so.6 => /usr/lib/x86_64-linux-gnu/libm.so.6 (0x…)
	libc.so.6 => /usr/lib/x86_64-linux-gnu/libc.so.6 (0x…)
	/lib64/ld-linux-x86-64.so.2 (0x…)
grep_unwind_exit=1

-rw-r--r-- 1 root root 7038624 nov  8 19:04 /snap/dotnet-sdk-100/current/usr/lib/dotnet/shared/Microsoft.NETCore.App/10.0.15/libcoreclr.so
10.0.115
Microsoft.AspNetCore.App 10.0.15 [/snap/dotnet-sdk-100/42/usr/lib/dotnet/shared/Microsoft.AspNetCore.App]
Microsoft.NETCore.App 10.0.15 [/snap/dotnet-sdk-100/42/usr/lib/dotnet/shared/Microsoft.NETCore.App]

NEEDED (entre otras):
  libunwind-x86_64.so.8
  libunwind.so.8

ldd (completo, 9 líneas):
	linux-vdso.so.1 (0x…)
	libgcc_s.so.1 => /usr/lib/x86_64-linux-gnu/libgcc_s.so.1 (0x…)
	libunwind-x86_64.so.8 => /usr/lib/x86_64-linux-gnu/libunwind-x86_64.so.8 (0x…)
	libunwind.so.8 => /usr/lib/x86_64-linux-gnu/libunwind.so.8 (0x…)
	libstdc++.so.6 => /usr/lib/x86_64-linux-gnu/libstdc++.so.6 (0x…)
	libm.so.6 => /usr/lib/x86_64-linux-gnu/libm.so.6 (0x…)
	libc.so.6 => /usr/lib/x86_64-linux-gnu/libc.so.6 (0x…)
	/lib64/ld-linux-x86-64.so.2 (0x…)
	liblzma.so.5 => /usr/lib/x86_64-linux-gnu/liblzma.so.5 (0x…)
```

La primera comprobación es sobre el `dotnet` oficial que está en el PATH (SDK 10.0.404, runtime 10.0.15); la segunda, sobre el runtime del snap `dotnet-sdk-100` 10.0.115. En ambos casos se comprueba que el fichero existe, se listan sus `NEEDED` con `readelf -d` y se muestra el `ldd` completo. El detalle está en [`artefactos/entorno-2026-12-23.txt`](artefactos/entorno-2026-12-23.txt).

## 6. Limpieza

No se crearon recursos cloud ni contenedores. Los volcados y las transcripciones se guardaron fuera del repositorio; el repositorio solo conserva los extractos saneados.
