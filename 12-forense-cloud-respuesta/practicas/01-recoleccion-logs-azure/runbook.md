# Runbook — 12 Forense cloud / Recolección de Activity Log con hash y custodia

> **Estado:** Runbook preparado (2026-12-25). No ejecutado contra Azure.
>
> **Última ejecución:** no ejecutado contra Azure. El procedimiento local de copia, hash y custodia se ejecutó el 2026-12-28 con datos sintéticos ([evidencia](evidencias/2026-12-28-recoleccion-local/README.md)); la ventana Azure solo tiene que lanzar la exportación y completar la evidencia.
>
> **Tipo:** exportación de solo lectura del registro de actividad de Azure (Activity Log), con SHA-256 y borrador de cadena de custodia.

> Es como fotografiar la escena antes de mover nada: primero se fija qué se ve, con hora y sin tocarlo; después se discute qué significa. El hash demuestra que la foto no cambió; la custodia, quién la tuvo.

## 1. Objetivo

Exportar a un directorio local restringido el registro de actividad de Azure de una ventana y un ámbito concretos, calcular su SHA-256 y dejar preparada la ficha de custodia.

Se considera éxito cuando existen:

- `actividad.json` con la respuesta JSON de `az monitor activity-log list`.
- `actividad.json.sha256` y `sha256sum -c` termina en `OK`.
- `custodia-borrador.md` completado con incidente, analista, acceso y transferencias.
- Una evidencia publicada solo con el extracto redactado y el hash; el original queda en acceso restringido.

No sustituye a las consultas KQL de Log Analytics ni a la exportación de Entra ID, que tienen su propio procedimiento.

## 2. Alcance

- **Incluye:** plano de control de Azure (Activity Log) de una suscripción, un grupo de recursos o un recurso concreto.
- **Excluye:** plano de datos, `SigninLogs`, `AuditLogs`, tablas de Log Analytics y respuesta a incidentes.
- **Entorno:** suscripción de laboratorio con datos sintéticos o propios; sin datos de terceros.
- **Coste:** 0 €; la consulta es de solo lectura y no consulta un workspace de Log Analytics.
- **Datos:** la exportación bruta puede contener identificadores reales; se queda en local restringido y se redacta antes de publicar.

## 3. Prerrequisitos

| Requisito | Detalle | Verificación |
|---|---|---|
| Azure CLI | Con el grupo de comandos `monitor` | `az version` |
| Sesión iniciada | La abre el analista fuera del script; el script no guarda credenciales | `az account show --query state -o tsv` |
| Permiso de lectura | `Reader` en la suscripción o ámbito, que incluye `Microsoft.Insights/eventtypes/values/read` | Consultar asignaciones en el portal o `az role assignment list --scope "/subscriptions/$SUBSCRIPTION_ID" -o table` |
| Utilidades locales | `bash`, `sha256sum`, `date`, `find`, `python3` | `command -v sha256sum` |
| Directorio de salida | Vacío o inexistente, con acceso restringido al analista | `ls -ld "$OUTPUT_DIR"` si ya existe |
| Presupuesto | 0 €; no se crean recursos | No aplica |

El script solo ejecuta `az monitor activity-log list`; no hace `login`, no cambia de suscripción y no escribe en Azure.

## 4. Variables

| Variable | Valor de ejemplo | Descripción |
|---|---|---|
| `SUBSCRIPTION_ID` | `00000000-0000-0000-0000-000000000000` | Suscripción del laboratorio; usar el GUID real solo en la ventana |
| `RESOURCE_GROUP` | `rg-lab-forense` | Ámbito opcional; omitir para toda la suscripción |
| `WINDOW_START` | `2026-10-21T08:00:00Z` | Inicio de la ventana en UTC |
| `WINDOW_END` | `2026-10-21T10:00:00Z` | Fin de la ventana en UTC |
| `INC_ID` | `INC-2026-001` | Identificador del incidente |
| `EVIDENCE_BASE` | `/ruta/restringida/fuera-del-clon` | Raíz local restringida, fuera del árbol versionado |
| `OUTPUT_DIR` | `$EVIDENCE_BASE/$INC_ID/activity-log` | Directorio local vacío; no se versiona el original |

Los ejemplos son ficticios. Los identificadores reales se quedan en la ventana y se redactan antes de publicar.

## 5. Flujo y límites de confianza

```text
Analista -> Azure CLI (GET Activity Log) -> actividad.json local (700)
                                              ├─ sha256sum -> actividad.json.sha256
                                              └─ custodia-borrador.md -> revisión y redacción
```

- El script no imprime el JSON ni la salida de error de `az`; solo nombres de archivo, tamaño y hash.
- El directorio de salida se crea con permisos `700` y no se sobrescribe: si ya tiene contenido, el script se detiene.
- El script pide como máximo 5 000 eventos. Si la respuesta alcanza ese tope, falla y no guarda `actividad.json`: la ventana debe dividirse en tramos, cada uno en su propio directorio con su hash y su ficha.

## 6. Ejecución

> Todos los comandos de esta sección están **no ejecutados** contra Azure. La comprobación local previa del script (sintaxis y `az` simulado) no es evidencia de la exportación real.

### Paso 1 — Comprobar sesión y herramientas

```bash
az version
az account show --query state -o tsv
command -v sha256sum
```

Resultado esperado: `az` responde, el estado es `Enabled` y `sha256sum` está disponible. No copies la salida completa de `az account show` a la evidencia.

### Paso 2 — Preparar variables y directorio

```bash
SUBSCRIPTION_ID="00000000-0000-0000-0000-000000000000"
WINDOW_START="2026-10-21T08:00:00Z"
WINDOW_END="2026-10-21T10:00:00Z"
INC_ID="INC-2026-001"
RESOURCE_GROUP="rg-lab-forense"
EVIDENCE_BASE="/ruta/restringida/fuera-del-clon"
OUTPUT_DIR="$EVIDENCE_BASE/$INC_ID/activity-log"
```

Sustituye los valores ficticios en la ventana. Usa una raíz fuera del árbol versionado del repositorio: el JSON bruto puede contener identificadores reales.

### Paso 3 — Exportar y hashear

Ámbito de toda la suscripción:

```bash
./12-forense-cloud-respuesta/lab/recoleccion-azure/exportar-activity-log.sh \
  --subscription "$SUBSCRIPTION_ID" \
  --start "$WINDOW_START" \
  --end "$WINDOW_END" \
  --output-dir "$OUTPUT_DIR"
```

Ámbito de un grupo de recursos:

```bash
./12-forense-cloud-respuesta/lab/recoleccion-azure/exportar-activity-log.sh \
  --subscription "$SUBSCRIPTION_ID" \
  --resource-group "$RESOURCE_GROUP" \
  --start "$WINDOW_START" \
  --end "$WINDOW_END" \
  --output-dir "$OUTPUT_DIR"
```

También acepta `--resource-id "/subscriptions/.../resourceGroups/.../providers/..."` en lugar de `--resource-group`.

Resultado esperado: código 0 y un resumen con el tamaño, el SHA-256 y la verificación `OK`. El script crea:

- `actividad.json`
- `actividad.json.sha256`
- `custodia-borrador.md`

### Paso 4 — Verificar la integridad

```bash
ls -l "$OUTPUT_DIR"
(cd "$OUTPUT_DIR" && sha256sum -c actividad.json.sha256)
```

Resultado esperado: `actividad.json: OK`. Revisa que el archivo es un JSON válido y que su volumen es razonable para la ventana; si se dividió en tramos, repite hash y verificación en cada uno.

### Paso 5 — Completar la cadena de custodia

Abre `custodia-borrador.md`, generado con la misma estructura que la [plantilla de custodia](plantilla-custodia.md), y completa:

- Incidente y analista responsable.
- Fecha y hora UTC, ámbito y rango temporal.
- Acceso restringido a y transferencias de custodia.
- Observaciones, huecos y redacciones aplicadas.

No edites `actividad.json` después de hashearlo. Si necesitas analizarlo, trabaja sobre una copia.

### Paso 6 — Publicar la evidencia redactada

Cuando la ventana termine, crea la evidencia en `laboratorio-final/evidencias/YYYY-MM-DD-12-recoleccion-activity-log/` con el [formato de evidencia](../../../plantillas/evidencia-template.md): fecha, runbook, entorno, resultado, hash, enlace al extracto redactado y limitaciones. El JSON original no se publica sin redactar identificadores reales, usuarios ni recursos.

## 7. Validación

| Prueba | Método | Resultado esperado | Resultado observado |
|---|---|---|---|
| Positiva: exportación real | Ejecutar el script en la ventana Azure | Código 0, `actividad.json`, hash y custodia | No ejecutado |
| Positiva: integridad | `sha256sum -c actividad.json.sha256` | `OK` | No ejecutado |
| Negativa: archivo alterado | Cambiar una copia de `actividad.json` y verificar | `sha256sum -c` falla | No ejecutado |
| Control: directorio con evidencia | Repetir el script sobre el mismo directorio | Se detiene sin sobrescribir | No ejecutado |
| Control: sin sesión o sin permiso | Ejecutar con una sesión sin acceso de lectura | Código distinto de 0, sin `actividad.json` final | No ejecutado |
| Comprobación local previa (script Azure) | `bash -n` y ejecución con un `az` simulado en local | Script válido y salida coherente, sin tocar Azure | No registrado como evidencia fechada; no es evidencia Azure |
| Recolección local sintética (laboratorio) | `recolectar-local.sh` sobre la muestra, `verificar-custodia.sh` y pruebas negativas | Copia íntegra, hashes `OK`, alteración y archivo añadido detectados | PASS en local el 2026-12-28 ([evidencia](evidencias/2026-12-28-recoleccion-local/README.md)); no es evidencia Azure |

## 8. Limpieza

No se crean ni modifican recursos Azure. El script borra sus temporales al terminar, también si falla. Al cerrar la ventana:

- Mueve el directorio local restringido a su ubicación de custodia o elimínalo si la política del laboratorio lo exige, dejando la ficha y el hash.
- Si hiciste copias de prueba en `/tmp` u otro directorio temporal, bórralas.
- No queda nada que restaurar en Azure.

## 9. Coste y tiempo

- **Coste:** 0 €. Es una lectura de Activity Log con Azure CLI; no hay workspace de Log Analytics implicado.
- **Tiempo estimado:** 5–10 minutos de ventana, más la revisión y redacción de la ficha.
- **Tiempo real:** no medido.

## 10. Limitaciones y lo no ejecutado

- La exportación real de Activity Log **no se ha ejecutado** contra Azure; el estado del runbook Azure sigue preparado. El procedimiento de copia, hash y cadena de custodia sí se validó en local con datos sintéticos el 2026-12-28 ([evidencia](evidencias/2026-12-28-recoleccion-local/README.md)), sin Azure ni red.
- Solo cubre Activity Log. Entra ID (`SigninLogs`, `AuditLogs`), Key Vault, App Service y NSG flow logs requieren sus propias exportaciones o consultas KQL.
- La retención del Activity Log es finita; exportar tarde puede perder eventos anteriores a la ventana.
- Una ventana muy amplia puede superar el tope de 5 000 eventos que pide el script; en ese caso falla sin guardar evidencia: dividir la ventana en tramos y custodiar cada uno por separado.
- El borrador de custodia generado contiene identificadores reales y no debe publicarse sin redactar.
- No se ha calibrado el coste de retención ni se ha probado el rol exacto en un tenant de laboratorio.

## 11. Referencias

- [README de la práctica](README.md)
- [Plantilla de custodia](plantilla-custodia.md)
- [Script de exportación](../../lab/recoleccion-azure/exportar-activity-log.sh)
- [Informe técnico](../../docs/informe-tecnico.md)
- [Plantilla de runbook](../../../plantillas/runbook-template.md)
- [NIST SP 800-86](https://csrc.nist.gov/pubs/sp/800/86/final)
- [RFC 3227 — Guidelines for Evidence Collection and Archiving](https://www.rfc-editor.org/rfc/rfc3227)
- MCSB LT-1
