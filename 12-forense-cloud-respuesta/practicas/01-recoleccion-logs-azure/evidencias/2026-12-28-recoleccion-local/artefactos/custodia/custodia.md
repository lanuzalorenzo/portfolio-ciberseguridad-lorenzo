# Cadena de custodia — recolección local sintética

> Generada por `recolectar-local.sh` v1.0. Recolección local sin Azure, sin red y con datos sintéticos. El cierre y la verificación posterior los completó manualmente el analista al publicar la evidencia (ver `comandos.md` de la evidencia); los archivos de `evidencia/` y `manifiesto.sha256` no se modificaron.

## 1. Identificación del artefacto

| Campo | Valor |
|---|---|
| Incidente o caso | `INC-2026-012-LOCAL` |
| Analista responsable | Lorenzo Lanuza |
| Fecha y hora UTC de la recolección | `2026-12-28T18:04:05Z` |
| Fuente | Datos sintéticos locales de la muestra del laboratorio (Activity Log, Key Vault, HTTP y host) |
| Origen | `12-forense-cloud-respuesta/lab/recoleccion-local/muestra` |
| Ámbito | Recolección local de artefactos sintéticos; sin Azure ni red |
| Rango temporal de los datos | Fijado en los propios artefactos sintéticos |
| Herramienta y versión | `recolectar-local.sh` v1.0 (el script actual es v1.1 y añade el control de origen y destino disjuntos); GNU coreutils `sha256sum` |
| Archivos recolectados | 4 archivos; 3549 bytes en total |
| Manifiesto de hashes | `manifiesto.sha256` (SHA-256 del manifiesto: `e2f2e5cfb2c1db47bd9cc029b6d1e394ebd83337e071c49ff81b30f0a3697341`) |
| Verificación al generar | `sha256sum --check --strict manifiesto.sha256`: `OK` (ejecutada por el script) |
| Verificación posterior | `verificar-custodia.sh --destino 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia`: `OK` (ejecutada después de generar la custodia) |
| Ubicación de la copia | `12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia` (permisos 0700 en el directorio y 0600 en los archivos mientras está en disco; Git no conserva esos permisos) |
| Custodia publicada | Copia sintética publicada en el repositorio público; el original restringido de una recolección real se queda fuera del repositorio |
| Observaciones | Datos sintéticos de una muestra versionada del laboratorio; el origen no se modificó. La verificación posterior, los campos de cierre y la nota de copia sintética publicada se completaron a mano al publicar; no se tocaron `evidencia/` ni `manifiesto.sha256` |

## 2. Integridad y manejo

- El origen no se edita ni se mueve; la recolección trabaja sobre copias exactas.
- El original lógico es el directorio de origen; la copia en custodia y su hash se calculan antes de cualquier análisis.
- Los análisis posteriores se hacen sobre copias; no se edita ningún archivo listado en `manifiesto.sha256`.
- Si un archivo no pasa `sha256sum -c`, se marca como no íntegro y no se usa como evidencia.

## 3. Huellas por archivo

| Archivo | Bytes | SHA-256 |
|---|---:|---|
| `evidencia/activity-log.json` | 1841 | `179d74cb6f87077bbc9853660744c56f71b330f37a83cef9bbb03338cc4feffe` |
| `evidencia/host-procesos.txt` | 540 | `d5a79e81b5eacbccd6ea6add8d5698c8bb6c8078c671f350705773c660387c94` |
| `evidencia/http-accesos.log` | 417 | `849b60a5fcb6d4bc1dd942f80bec99175fdd4458ba28d70c501308220b0760e2` |
| `evidencia/keyvault-audit.json` | 751 | `4339c5780343b7629da1b00aabe9f5d459ae3548d5da4c657fe127045be48a3a` |

## 4. Registro de transferencias

| Fecha y hora UTC | Entrega | Recibe | Motivo | Estado del hash |
|---|---|---|---|---|
| `2026-12-28T18:04:05Z` | `recolectar-local.sh` v1.0 | Lorenzo Lanuza | Captura y copia local inicial | `OK` |
| `2026-12-28T18:04:05Z` | Lorenzo Lanuza | Custodia local del laboratorio | Puesta en custodia local sin red | `OK` |

## 5. Cierre

| Campo | Valor |
|---|---|
| Evidencia pública enlazada | [README de la evidencia](../../README.md) |
| Limitaciones | Recolección local con datos sintéticos; no sustituye a la exportación real de Azure Activity Log |
| Fecha de cierre UTC | `2026-12-28T18:04:12Z` |
