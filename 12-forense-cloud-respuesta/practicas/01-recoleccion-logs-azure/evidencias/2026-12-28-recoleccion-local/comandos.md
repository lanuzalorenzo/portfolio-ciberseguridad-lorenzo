# Comandos ejecutados — 12 Forense / Recolección local con hash y custodia

> Evidencia: `2026-12-28-12-recoleccion-local`
>
> Fecha: 2026-12-28.

Comandos ejecutados desde la raíz del clon, sin Azure y sin red.

## 1. Validación de sintaxis

```bash
bash -n 12-forense-cloud-respuesta/lab/recoleccion-local/recolectar-local.sh
bash -n 12-forense-cloud-respuesta/lab/recoleccion-local/verificar-custodia.sh
```

Resultado: ambas terminan con código 0.

## 2. Recolección

```bash
./12-forense-cloud-respuesta/lab/recoleccion-local/recolectar-local.sh \
  --caso INC-2026-012-LOCAL \
  --origen 12-forense-cloud-respuesta/lab/recoleccion-local/muestra \
  --destino 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia \
  --analista "Lorenzo Lanuza" \
  --fuente "Datos sintéticos locales de la muestra del laboratorio (Activity Log, Key Vault, HTTP y host)"
```

Salida completa: [`artefactos/recoleccion.txt`](artefactos/recoleccion.txt). Resultado: 4 archivos, 3549 bytes, manifiesto con SHA-256 `e2f2e5cfb2c1db47bd9cc029b6d1e394ebd83337e071c49ff81b30f0a3697341`.

## 3. Verificación positiva

```bash
./12-forense-cloud-respuesta/lab/recoleccion-local/verificar-custodia.sh \
  --destino 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia

(cd 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia \
  && sha256sum -c manifiesto.sha256)
```

Salidas completas: [`artefactos/verificacion.txt`](artefactos/verificacion.txt) y [`artefactos/sha256sum-check.txt`](artefactos/sha256sum-check.txt). Resultado: `OK` para los 4 archivos. `verificar-custodia.sh` se ejecutó después de generar `custodia.md`, no dentro de `recolectar-local.sh`.

## 4. Prueba negativa: archivo alterado

Sobre una copia temporal en `/tmp`:

```bash
tmp=$(mktemp -d /tmp/p59-neg.XXXXXX)
cp -a <custodia> "$tmp/custodia"
printf ' ' >> "$tmp/custodia/evidencia/http-accesos.log"
./12-forense-cloud-respuesta/lab/recoleccion-local/verificar-custodia.sh --destino "$tmp/custodia"
rm -r "$tmp"
```

Salida completa: [`artefactos/prueba-negativa-alterado.txt`](artefactos/prueba-negativa-alterado.txt). Resultado: `FAILED` en `evidencia/http-accesos.log`, mensaje `FAIL: una o más huellas SHA-256 no coinciden` y código 1.

## 5. Prueba negativa: archivo añadido

Sobre otra copia temporal en `/tmp`:

```bash
tmp=$(mktemp -d /tmp/p59-extra.XXXXXX)
cp -a <custodia> "$tmp/custodia"
printf 'extra\n' > "$tmp/custodia/evidencia/no-listado.txt"
./12-forense-cloud-respuesta/lab/recoleccion-local/verificar-custodia.sh --destino "$tmp/custodia"
rm -r "$tmp"
```

Salida completa: [`artefactos/prueba-negativa-extra.txt`](artefactos/prueba-negativa-extra.txt). Resultado: `FAIL: hay archivos en evidencia/ que no están en el manifiesto o faltan listados` y código 1.

## 6. Control: destino ocupado

```bash
./12-forense-cloud-respuesta/lab/recoleccion-local/recolectar-local.sh \
  --caso INC-2026-012-LOCAL \
  --origen 12-forense-cloud-respuesta/lab/recoleccion-local/muestra \
  --destino 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia \
  --analista "Lorenzo Lanuza"
```

Salida completa: [`artefactos/prueba-control-destino-ocupado.txt`](artefactos/prueba-control-destino-ocupado.txt). Resultado: `Error: el destino no está vacío; usa uno nuevo para no mezclar evidencia` y código 1; la custodia previa no cambia.

## 7. Edición manual de `custodia.md`

`recolectar-local.sh` deja `custodia.md` con la verificación al generar (`sha256sum --check --strict`), pero no ejecuta `verificar-custodia.sh` ni conoce la ruta pública de la evidencia. Tras ejecutar `verificar-custodia.sh` (apartado 3), se editaron a mano en `artefactos/custodia/custodia.md`:

- la fila **Verificación posterior**, con el comando de `verificar-custodia.sh --destino …` y su resultado `OK`;
- la fila **Observaciones**, indicando que el cierre y la verificación posterior se completaron a mano;
- la nota de cabecera, que aclara qué se completó manualmente;
- **Evidencia pública enlazada**, con el enlace relativo a este README;
- **Fecha de cierre UTC**, fijada al terminar la verificación;
- las filas **Ubicación de la copia** y **Custodia publicada**, para aclarar que los permisos `0700`/`0600` son locales y que Git no los conserva, y que la carpeta publicada es una copia sintética y no un control de acceso;
- **Herramienta y versión**, indicando que la evidencia se generó con la v1.0 y que el script actual es la v1.1.

La edición manual solo toca `custodia.md`; no modifica `evidencia/` ni `manifiesto.sha256`. Por eso las huellas de la evidencia siguen siendo las calculadas y verificadas en los apartados 2 y 3.

## 8. Control: origen y destino solapados (script v1.1)

La v1.1 añade el rechazo de un destino igual al origen o dentro de él, y de un origen dentro del destino. Se comprobó después de generar la evidencia, sobre la muestra versionada y sobre una copia temporal en `/tmp`:

```bash
./12-forense-cloud-respuesta/lab/recoleccion-local/recolectar-local.sh \
  --caso INC-2026-012-LOCAL \
  --origen 12-forense-cloud-respuesta/lab/recoleccion-local/muestra \
  --destino 12-forense-cloud-respuesta/lab/recoleccion-local/muestra/copia \
  --analista "Lorenzo Lanuza"

tmp=$(mktemp -d)
mkdir -p "$tmp/padre"
cp -a 12-forense-cloud-respuesta/lab/recoleccion-local/muestra "$tmp/padre/muestra"
./12-forense-cloud-respuesta/lab/recoleccion-local/recolectar-local.sh \
  --caso INC-2026-012-LOCAL \
  --origen "$tmp/padre/muestra" \
  --destino "$tmp/padre" \
  --analista "Lorenzo Lanuza"
```

Salida completa: [`artefactos/prueba-control-destino-solapado.txt`](artefactos/prueba-control-destino-solapado.txt). Resultado: ambos casos terminan con código 1, mensaje `el origen y el destino no pueden ser iguales ni contener uno al otro`, y no crean el destino ni `evidencia/`.
