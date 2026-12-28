# Laboratorio local — Recolección y cadena de custodia a coste 0

> **Estado:** Validado en local (2026-12-28). Recolección, hashes y cadena de custodia ejecutadas sobre una muestra sintética; no usa Azure ni red. La exportación real está en el [runbook de Activity Log](../../practicas/01-recoleccion-logs-azure/runbook.md).

Este laboratorio reproduce la parte técnica de la preservación sin suscripción ni coste: toma una muestra de artefactos sintéticos, los copia a un directorio local con permisos restringidos, calcula SHA-256 de cada archivo y deja una cadena de custodia fechada. Sirve para practicar el procedimiento antes de la ventana real.

## Contenido

| Ruta | Uso |
|---|---|
| `recolectar-local.sh` | Copia los artefactos de origen, genera `manifiesto.sha256`, verifica las huellas y escribe `custodia.md`. |
| `verificar-custodia.sh` | Recalcula las huellas, detecta archivos alterados, enlaces simbólicos y archivos añadidos fuera del manifiesto. |
| `muestra/` | Cuatro artefactos sintéticos: Activity Log, auditoría de Key Vault, accesos HTTP y estado del host. |
| [Evidencia 2026-12-28](../../practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/README.md) | Ejecución real, hashes observados, pruebas negativas y custodia completada. |

## Uso

```bash
./12-forense-cloud-respuesta/lab/recoleccion-local/recolectar-local.sh \
  --caso INC-2026-012-LOCAL \
  --origen 12-forense-cloud-respuesta/lab/recoleccion-local/muestra \
  --destino /tmp/recoleccion-local \
  --analista "<identificador profesional>" \
  --fuente "Datos sintéticos locales de la muestra del laboratorio"

./12-forense-cloud-respuesta/lab/recoleccion-local/verificar-custodia.sh \
  --destino /tmp/recoleccion-local
```

El destino debe existir vacío o no existir y no puede ser igual ni contener al origen (ni al revés); el script se niega a sobrescribir evidencia. El origen no se modifica. La custodia registra las rutas tal como se pasan al comando: para publicar, usa rutas relativas a la raíz del clon. Los permisos `0700`/`0600` son locales; en un repositorio público la carpeta es una copia sintética publicada y el original restringido de una recolección real se queda fuera.

## Datos y límites

- Los datos de `muestra/` son sintéticos: cuentas `@example.test`, identificadores `1111…`, IPs de los rangos reservados para documentación (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`) y un host ficticio `vm-lab-api-01`.
- No se ejecuta ningún comando de Azure, no se contacta con la red y no hay credenciales ni coste.
- La recolección local valida el procedimiento técnico; no sustituye la exportación real del Activity Log en una suscripción de laboratorio.
