# Bitácora — Vigil sobre alertas de muestra: arranque real y triaje sin modelo

Un analista junior puede leer un informe y repetir sus pasos, pero hasta que no se sienta delante del panel no sabe qué botones existen. Vigil es una capa de triaje (priorización de alertas) que se coloca sobre las alertas que ya producen otras herramientas: no guarda telemetría ni ejecuta reglas, pide a un modelo de lenguaje que investigue y propone respuestas que una persona aprueba. Esta prueba comprueba qué arranca de verdad en un equipo local y dónde se detiene cuando no hay modelo.

**In English.** A junior analyst can read a report and repeat its steps, but until they sit at the console they do not know which buttons exist. Vigil is a triage layer that sits on top of alerts produced by other tools: it stores no telemetry and runs no rules; it asks a language model to investigate and proposes responses that a person approves. This test checks what actually starts on a local machine and where it stops when there is no model.

> **Estado:** **Diseño** (2026-12-12). Arranque ejecutado en local; el caso de incident response no llegó a ejecutarse porque no hay proveedor de modelo, y lo validaría configurar uno y completar un run sobre un finding.

- **Versión:** Vigil v1.3.0 (8 de diciembre de 2026), Apache-2.0.
- **Ámbito:** módulo 10, sobre los eventos ya normalizados del laboratorio ELK. Sin conectar el Elasticsearch real.

## Entorno y prerrequisitos

| Comprobación | Resultado |
|---|---|
| `docker --version` | Docker 29.1.3 y Compose 2.40.3 |
| `node --version` | v22.22.1 (Vigil pide 20 o superior) |
| `ollama --version` | **No instalado** (`orden no encontrada`) |
| `python3 --version` | 3.14.4 del sistema; Vigil provisiona su propio 3.12 con `uv` |
| `free -h` | 30 GiB totales, 23 GiB disponibles |
| `df -h /` | 209 GB libres |
| Proveedor LLM | Ninguno: sin clave de Anthropic, OpenAI ni Google, y sin Ollama |

No se instaló nada de sistema. El único ajuste fue de puerto: el 8080 del equipo ya lo ocupa otro contenedor, así que en la copia de `$TMPDIR/vigil` se publicó Bifrost en `127.0.0.1:18080` y se apuntó `BIFROST_URL` a ese puerto. Es un cambio local de la prueba, no del repositorio. El primer intento, con Vigil llamando al 8080 por defecto, terminó en un `404` que devolvía el otro servicio; con el puerto corregido el error pasó a ser el propio de Bifrost.

## Qué se ejecutó

```bash
git clone --depth 1 --branch v1.3.0 https://github.com/Vigil-SOC/vigil $TMPDIR/vigil
cd $TMPDIR/vigil
cp env.example .env && sed -i 's/^DEV_MODE=.*/DEV_MODE=true/' .env
# Bifrost se publica en 18080 y BIFROST_URL apunta ahí (conflicto con el 8080)
AUTOSTART_SERVICES="postgres redis bifrost" ./start.sh -d
```

`start.sh` descargó `uv`, provisionó Python 3.12, instaló dependencias, construyó la imagen `vigil-backend:local` (1,67 GB), levantó Postgres, Redis y Bifrost en Docker, aplicó las migraciones y arrancó API, agente y consola en el host. De la clonación al cartel `Vigil SOC v1.3.0 - Ready` pasaron unos 15 minutos, casi todos de construcción e instalación. Quedaron escuchando en loopback (solo desde el propio equipo) `6987` (API), `6988` (consola), `18080` (Bifrost) y los puertos de Postgres y Redis.

Con la pila en marcha se comprobó el inventario real:

```bash
curl -sS http://127.0.0.1:6987/api/agents/agents        # 14 agentes
curl -sS http://127.0.0.1:6987/api/mcp/servers          # 44 servidores MCP
curl -sS http://127.0.0.1:6987/api/workflows            # 8 flujos
curl -sS -X POST http://127.0.0.1:6987/api/ingest/sample-alerts -d '{}'
```

- **14 agentes**, entre ellos `triage`, `investigator`, `threat_hunter`, `responder` y `forensics`.
- **44 servidores MCP** (Model Context Protocol, el estándar para conectar herramientas) en el catálogo: Elastic, Splunk, Sentinel, Okta, CrowdStrike, VirusTotal y otros. Ninguno conectado: 43 en `on_demand` y uno en `not_set_up`.
- **8 flujos**, entre ellos `incident-response`, `full-investigation` y `forensic-analysis`.
- Las alertas de muestra cargaron 8 entradas y dejaron **11 findings** (hallazgos) sintéticos, entre ellos `probe:impossible-travel-login:2026-12-12`.

## El caso de incident response

Se lanzó el flujo `incident-response` sobre el finding de viaje imposible. La cookie CSRF (token que impide peticiones cruzadas) se obtiene con un `GET /`; su valor `csrf_token` va en la cabecera `X-CSRF-Token`:

```bash
curl -sS http://127.0.0.1:6987/api/workflows/incident-response/preflight
curl -sS -b cj.txt -X POST \
  http://127.0.0.1:6987/api/workflows/incident-response/execute \
  -H "X-CSRF-Token: $TOKEN" -H 'Content-Type: application/json' \
  -d '{"finding_id":"probe:impossible-travel-login:2026-12-12","max_cost_usd":0.5,"max_wall_minutes":5}'
```

La API aceptó la petición (`200`, `status: queued`), creó el caso `case-2026-12-12-0fbb6efd` y encoló el trabajo. El preflight ya avisaba: `model: null` y `model_source: null`. El run terminó en **316 ms** con `status: failed` y el error literal:

```text
400 could not auto resolve a provider for the request, please specify a provider explicitly
```

El registro del backend muestra la cadena:

```text
incident-response: no model assignment resolved; the config layer's default stands
No gateway rate for unknown/claude-sonnet-4-6 — its calls are recorded as unpriced
Workflow run finalised: ad5c68d5-... -> failed
```

Vigil tomó su modelo por defecto, `claude-sonnet-4-6`, y lo envió a Bifrost. Bifrost respondió que no podía resolver un proveedor: no había ninguno configurado. El caso quedó abierto, con prioridad `unknown` y una actividad de agente que registra el fallo. **No hubo triaje**: no se puede atribuir a Vigil ningún análisis del finding, solo el arranque, la carga de alertas de muestra y el encolado fallido.

## Qué no hace

- **No ingiere telemetría cruda.** Los 11 *findings* llegaron por el endpoint de alertas de muestra, no por un colector ni por Elasticsearch. Vigil trabaja sobre hallazgos que ya existen en otra herramienta.
- **No ejecuta reglas de detección.** El servidor MCP `security-detections` aparece en `not_set_up`: no se descargó ningún paquete de reglas. La documentación del proyecto lo dice: las reglas Sigma, Splunk o Elastic se indexan para buscar y medir cobertura, no se ejecutan.
- **No responde solo.** Las acciones se proponen como solicitudes de aprobación y esperan a un analista. En esta prueba no se llegó a ese punto: no hubo propuesta que aprobar (0 aprobaciones).
- **No sustituye al SIEM.** Es una capa de triaje sobre hallazgos; el almacenamiento, la retención y las consultas siguen en el SIEM (gestor de eventos e información de seguridad).

## Límites de esta prueba

- **Sin modelo no hay triaje.** Ollama no está instalado y no se instaló software de sistema; tampoco había clave de un proveedor. Una llamada directa a Bifrost devolvió `400 could not auto resolve a provider`; su intento de alcanzar Ollama en la pasarela por defecto del puente de Docker expiró. `scripts/local_model.sh` habría instalado Ollama con `sudo` y descargado un modelo, fuera del alcance de esta nota. Por eso el caso queda como **no ejecutado**, con el error real.
- **Autenticación desactivada.** Se usó `DEV_MODE=true`, que deja la instancia sin login. Es aceptable en loopback para una prueba; no lo es fuera de ella.
- **Un solo nodo y datos sintéticos.** Los findings de muestra usan usuarios, IP y dominios de documentación. No se probó con datos reales ni con el Elasticsearch del módulo 10.
- **Sin pruebas de respuesta.** No se aprobó ni ejecutó ninguna contención; el flujo de aprobación se leyó en la documentación y en el preflight, no se observó en funcionamiento.
- **Cambio de puerto local.** Bifrost se publicó en 18080 por conflicto con otro servicio del equipo; no se probó con el puerto por defecto.

## Licencia y coste

Apache-2.0. El coste de la prueba fue local: unos 15 minutos de instalación y construcción, 1,67 GB de imagen de backend y los contenedores de Postgres, Redis y Bifrost, apagados y eliminados al terminar. Para un uso continuo hace falta un proveedor de modelo: local con Ollama o de pago con Anthropic, OpenAI o Google. No se midió el coste por investigación porque no hubo ninguna.

## Comparación con AiSOC

Vigil es una capa fina sobre hallazgos ajenos y arranca con tres contenedores y un modelo. AiSOC es una pila SOC completa de 16 servicios, 8 GB de RAM y 20 GB de disco, con licencia AGPL-3.0. Para este módulo, que ya tiene eventos normalizados en ELK, Vigil encaja como capa de triaje; AiSOC se queda como referencia de arquitectura. La prueba del sandbox de AiSOC está en [la nota del 2026-12-12](2026-12-12-aisoc-sandbox.md).

## Limpieza

```bash
cd $TMPDIR/vigil && ./shutdown_all.sh -d --full
```

Se eliminaron los contenedores `deeptempo-*`, la red y los cuatro volúmenes del proyecto. Los puertos 6987, 6988 y 18080 quedaron libres. Los contenedores del laboratorio ELK y del resto del equipo no se tocaron.

## Referencias

- Repositorio: [`Vigil-SOC/vigil`](https://github.com/Vigil-SOC/vigil), versión v1.3.0, Apache-2.0.
- Documentación: [vigilsoc.org](https://vigilsoc.org/docs/).
- Catálogo MCP de la versión probada: `mcp-config.json` del repositorio.
- Módulo relacionado: [ELK Stack Security](../README.md).
- Prueba comparada: [sandbox de AiSOC](2026-12-12-aisoc-sandbox.md).
- Continuación con modelo local: [triaje con llama3.1:8b](2026-12-25-vigil-triage-local.md).
