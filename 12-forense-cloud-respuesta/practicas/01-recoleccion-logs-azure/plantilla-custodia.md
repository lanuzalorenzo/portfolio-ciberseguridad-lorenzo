# Plantilla — Cadena de custodia de una exportación

> El script `exportar-activity-log.sh` genera `custodia-borrador.md` con esta misma estructura en la carpeta local de evidencia, junto al archivo exportado y su `.sha256`. Complétala en la ventana de ejecución; no publiques la copia con identificadores reales sin redactar.

## 1. Identificación del artefacto

| Campo | Valor |
|---|---|
| Incidente | `INC-YYYY-MM-DD-001` |
| Analista responsable | `[nombre o identificador profesional]` |
| Fecha y hora UTC de la exportación | `YYYY-MM-DDTHH:MM:SSZ` |
| Fuente | `Azure Activity Log` / `Log Analytics` / otra |
| Suscripción | `[redactar antes de publicar]` |
| Tenant | `[redactar antes de publicar]` |
| Ámbito | `[suscripción / grupo de recursos / recurso]` |
| Rango temporal consultado | `[inicio UTC]` a `[fin UTC]` |
| Consulta o comando exacto | `[comando copiable, sin secretos]` |
| Herramienta y versión | `[az --version, navegador, etc.]` |
| Archivo exportado | `[nombre relativo]` |
| Tamaño en bytes | `[N]` |
| Número de eventos | `[N]` |
| Tope de eventos alcanzado | `no` (`[tope solicitado]`) |
| SHA-256 del archivo | `[64 caracteres hexadecimales]` |
| Verificación | `sha256sum -c [archivo].sha256`: `OK` / `FAIL` |
| Ubicación restringida del original | `[contenedor o carpeta con acceso limitado]` |
| Acceso restringido a | `[roles o personas]` |
| Observaciones | `[huecos, descartes, redacciones aplicadas]` |

## 2. Integridad y manejo

- El original no se edita ni se renombra después de hashearlo; los análisis se hacen sobre copias.
- Cada tramo de una ventana dividida tiene su propio archivo, hash y ficha.
- El hash se calcula sobre los bytes exactos descargados, antes de redactar.
- La versión publicada en el repositorio es un extracto redactado; el original permanece en acceso restringido.
- Si un archivo no pasa `sha256sum -c`, se marca como no íntegro y no se usa como evidencia.

## 3. Registro de transferencias

| Fecha y hora UTC | Entrega | Recibe | Motivo | Estado del hash |
|---|---|---|---|---|
| | | | | `OK` / `FAIL` |

## 4. Cierre

| Campo | Valor |
|---|---|
| Evidencia pública enlazada | `[ruta relativa al README de evidencia, o «pendiente»]` |
| Limitaciones | `[lo no cubierto o no ejecutado]` |
| Fecha de cierre UTC | `YYYY-MM-DDTHH:MM:SSZ` |
