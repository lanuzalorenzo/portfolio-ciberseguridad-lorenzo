# Evidencia — 11 Hacking ético de APIs / DAST autenticado con JWT (baseline ZAP)

> **Identificador:** `2026-12-23-11-api-dast-autenticado`
>
> **Tipo:** ejecución (ruta A)
>
> **Resultado:** Validado en local (baseline DAST autenticado sobre las 9 operaciones del contrato: 0 FAIL, 0 WARN y 1 INFO justificado; matriz de autorización 25/25); Parcial en el módulo: escaneo activo, tenant real/JWKS y CI de este lote pendientes
>
> **Runbook:** [01 — BOLA/BFLA: aislamiento de pedidos](../../../11-hacking-etico-api/practicas/01-bola-bfla/runbook.md) · [comandos de ejecución](comandos.md)
>
> **Prácticas relacionadas:** [01 — BOLA/BFLA](../../../11-hacking-etico-api/practicas/01-bola-bfla/README.md) · [02 — JWT y claims](../../../11-hacking-etico-api/practicas/02-jwt-claims/README.md) · [03 — Rate limiting y mass assignment](../../../11-hacking-etico-api/practicas/03-rate-limiting-mass-assignment/README.md) · [04 — Informe final](../../../11-hacking-etico-api/practicas/04-informe-final/README.md)

Un escáner que recorre una API sin llave solo puede probar la puerta de la calle. Para revisar las salas cerradas hay que entrar con una credencial válida y, al mismo tiempo, comprobar que la puerta sigue cerrada sin ella. Esta evidencia ejecuta ZAP con tokens JWT sintéticos contra la API local en entorno `Testing`: recorre los endpoints protegidos por JWT y confirma que el pipeline real de `JwtBearer` acepta el token correcto, devuelve `401` sin token y `403` sin el permiso exacto.

**In English.** A scanner that walks an API without a key can only test the front door. To inspect the rooms behind closed doors you have to enter with a valid credential and, at the same time, check that the door stays locked without it. This evidence runs ZAP with synthetic JWT tokens against the local API in the `Testing` environment: it walks the JWT-protected endpoints and confirms that the real `JwtBearer` pipeline accepts the right token, returns `401` without a token and `403` without the exact permission.

## 1. Contexto

- **Fecha:** 2026-12-23.
- **Responsable:** Lorenzo Lanuza.
- **Entorno:** Ubuntu 26.04.1 LTS, Docker `29.1.3`, .NET SDK `10.0.404`, Python `3.14.4`, OpenSSL `3.5.5` y ZAP `2.17.0` en `ghcr.io/zaproxy/zaproxy@sha256:9624669db72f54d86c4b46a7064518bd9bf79d8c61a4c31befa9923489f328af`.
- **Repositorio:** [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure), rama `feat/p-44-dast-auth` sobre `82e67d5`. Los cambios están sin commitear en el árbol de trabajo; no hay PR ni ejecución de CI de este lote.
- **Alcance:** `GET/POST /api/products`, `GET /api/products/{id}`, `GET/POST /api/orders`, `GET /api/orders/{id}`, `GET /api/pedidos/{id}/eventos`, `POST /mcp` y `GET /health`; además, la matriz negativa `401`/`403` y la matriz positiva `200`/`201` de esas operaciones. El contrato OpenAPI de DAST declara `bearerAuth` y documenta `401`/`403` en los endpoints protegidos.
- **Datos:** sintéticos; la API usa una base SQLite temporal en `Testing` y usuarios, productos, pedidos y tokens se generan para la ejecución. Sin cuentas ni tokens reales de Entra ID.
- **Autorización:** [alcance y autorización del módulo 11](../../../11-hacking-etico-api/docs/alcance-y-autorizacion.md).

## 2. Enfoque y comandos ejecutados

El runner `scripts/run-dast-authenticated.sh` genera una pareja RSA efímera con OpenSSL, firma tokens `RS256` sintéticos con `tests/dast/mint_rs256_token.py`, arranca la API compilada en `Testing` y ejecuta ZAP contra `http://localhost:5080`. La clave privada, los tokens y la base temporal viven solo en el directorio de trabajo del runner y se eliminan al terminar; los artefactos no contienen tokens ni la clave privada.

La API conserva el pipeline real de `JwtBearer` y su allowlist `RS256`, firma, emisor, audiencia y vigencia. La única pieza de prueba es `TestingJwt:PublicKeyPem`, leída **solo** cuando el entorno es `Testing`: sustituye la descarga de JWKS por la clave pública efímera, sin tocar la configuración de producción. La prueba `Production_IgnoresTestingJwtKeyOverride` verifica que en `Production` la misma variable se ignora y se mantiene la autoridad y la validación de claves configuradas.

El escaneo usa `zap-api-scan.py` con `-f openapi -S` (baseline con contrato OpenAPI, sin escaneo activo), la imagen fijada por digest y un `replacer` que añade la cabecera `Authorization: Bearer <token efímero>` solo en las peticiones de ZAP. `tests/dast/zap-rules.conf` clasifica únicamente la regla `100001` como `INFO` y explica el motivo: los endpoints SSE y MCP devuelven `text/event-stream` por protocolo. La clasificación no ignora ninguna regla ni oculta el aviso en el informe JSON.

El lote conserva una única ejecución del baseline, ya con la cabecera `Cross-Origin-Resource-Policy: same-origin` añadida en `SecurityHeadersOptions.Headers` y verificada con una aserción en `SecurityHeadersTests`; el informe muestra `PASS` en la regla `90004`.

```bash
cd "$API_REPO"
dotnet restore EcommerceApi.sln
dotnet build EcommerceApi.sln -c Release --no-restore
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
dotnet format EcommerceApi.sln --verify-no-changes --no-restore
python3 scripts/check-infra-names.py infra
python3 scripts/check-workflow-pins.py .github/workflows
python3 tests/dast/check_contract.py
DAST_OUTPUT_DIR="$API_REPO/dast-artifacts" bash scripts/run-dast-authenticated.sh
gitleaks detect --source . --redact --verbose --exit-code 2
gitleaks dir . --redact --verbose --exit-code 2
```

**Salida observada (resumen redactado):**

```text
Compilación correcta.
    0 Advertencia(s)
    0 Errores

Correctas! - Con error: 0, Superado: 7, Omitido: 0, Total: 7
Correctas! - Con error: 0, Superado: 53, Omitido: 0, Total: 53
Correctas! - Con error: 0, Superado: 13, Omitido: 0, Total: 13
Correctas! - Con error: 0, Superado: 75, Omitido: 0, Total: 75

Autopruebas: OK
Resumen: 31 referencias, 22 por SHA, 9 propias por etiqueta, 0 locales, 0 hallazgos
Resumen: contrato DAST válido
Resumen: 25 PASS, 0 FAIL, 25 comprobaciones
OK: ZAP cubrió las 9 operaciones exigidas con respuesta 2xx
FAIL-NEW: 0	FAIL-INPROG: 0	WARN-NEW: 0	WARN-INPROG: 0	INFO: 1	IGNORE: 0	PASS: 119
```

La salida completa del contrato, la matriz, el escaneo y la cobertura está en [`artefactos/`](artefactos/). El resumen de ZAP termina con `FAIL-NEW: 0`, `WARN-NEW: 0`, `INFO: 1`, `IGNORE: 0` y `PASS: 119`; el `INFO` corresponde a `100001` en `GET /api/pedidos/1/eventos` y `POST /mcp`, ambos con `200 OK` y `Content-Type: text/event-stream`. El informe JSON incluye además la alerta informativa `10049` (Non-Storable Content) en respuestas con `Cache-Control`/`Authorization`; no es un `WARN` ni un `FAIL` del baseline.

## 3. Validación

| Prueba | Resultado esperado | Resultado observado | Veredicto |
|---|---|---|---|
| Construcción y formato | Compilación Release sin avisos y formato limpio | 0 avisos, 0 errores; `dotnet format --verify-no-changes` con salida vacía | PASS |
| Suite .NET | Todas las pruebas en verde | 148/148: 53 unitarias, 7 de arquitectura, 13 de infraestructura y 75 de integración | PASS |
| Contrato DAST | 9 operaciones y `401`/`403` documentados; regla `100001` acotada | 3 comprobaciones OK; sin reglas `IGNORE` | PASS |
| Matriz de autorización | `401` sin token, `403` sin permiso exacto y `200`/`201` con permiso | 25 PASS, 0 FAIL; incluye SSE y MCP con `text/event-stream` | PASS |
| Cobertura de ZAP | Las 9 operaciones reciben una respuesta `2xx` | 9/9 operaciones con `200`/`201` y peticiones registradas en el log de la API | PASS |
| Salida de ZAP | 0 FAIL y 0 WARN | `FAIL-NEW: 0`, `WARN-NEW: 0`, `INFO: 1` (`100001` acotado), `PASS: 119` | PASS |
| Cabecera `Cross-Origin-Resource-Policy` | Presente y con valor `same-origin` | La compilación y el escaneo muestran `PASS` en `90004`; `SecurityHeadersTests` la verifica | PASS |
| Producción ignora la clave de prueba | La variable `TestingJwt` no altera `Production` | `Production_IgnoresTestingJwtKeyOverride`: autoridad y `IssuerSigningKey` originales | PASS |
| Secretos en artefactos | Sin tokens, clave privada ni rutas locales | Comprobación del runner y revisión de `artefactos/` | PASS |

## 4. Artefactos

- [`artefactos/entorno.txt`](artefactos/entorno.txt): sistema operativo, versiones, fecha UTC y digest de ZAP.
- [`artefactos/contract-check.log`](artefactos/contract-check.log): validación del contrato OpenAPI y de las reglas.
- [`artefactos/auth-matrix.log`](artefactos/auth-matrix.log): 25 comprobaciones de autorización.
- [`artefactos/zap-scan.log`](artefactos/zap-scan.log): salida de consola de ZAP con `FAIL-NEW: 0`, `WARN-NEW: 0` e `INFO: 1`.
- [`artefactos/zap-report.html`](artefactos/zap-report.html), [`artefactos/zap-report.json`](artefactos/zap-report.json) y [`artefactos/zap-report.md`](artefactos/zap-report.md): informes HTML, JSON y Markdown de ZAP. Conservan la alerta `100001` con riesgo **Low** y la fila `10049` informativa; `zap-rules.conf` clasifica `100001` como `INFO` para el recuento del escaneo. El `zap.log` al que remiten los avisos del informe no se conservó en el lote.
- [`artefactos/zap-requests.log`](artefactos/zap-requests.log): peticiones HTTP observadas por la API durante ZAP.
- [`artefactos/zap-coverage.log`](artefactos/zap-coverage.log): validación de las 9 operaciones con `2xx`.
- [`artefactos/openapi.json`](artefactos/openapi.json) y [`artefactos/zap-rules.conf`](artefactos/zap-rules.conf): copia del contrato y de la clasificación usada.
- [`comandos.md`](comandos.md): comandos y salida redactada.

## 5. Limpieza

- **Recursos creados:** directorio de salida con los artefactos y un contenedor efímero de ZAP (`--rm`).
- **Recursos eliminados:** el runner termina la API al salir y borra el directorio temporal con la clave privada, la clave pública, la base SQLite y los logs de ejecución. El contenedor de ZAP se elimina al acabar.
- **Verificación:** la API local deja de escuchar en `localhost:5080` y los artefactos no contienen tokens ni la cadena `BEGIN PRIVATE KEY`.
- **Coste cloud:** ninguno; no se crearon recursos en Azure.

## 6. Coste y tiempo

- **Estimado:** 15 min.
- **Real:** unos 20 min, incluida la descarga de la imagen de ZAP y la preparación del escaneo.
- **Notas:** sin coste cloud ni tenant.

## 7. Limitaciones y lo no ejecutado

- **Baseline, no escaneo activo:** `zap-api-scan.py -S` ejecuta el análisis pasivo contra el contrato; no lanza ataques activos. El escaneo activo queda pendiente y el rate limit de 120 peticiones/min por IP habría que tenerlo en cuenta al planificarlo.
- **Sin tenant real:** los tokens son RS256 sintéticos firmados con una clave efímera y el `TestingJwt` de `Testing`; no se validó un token emitido por Entra ID ni la descarga de JWKS real. La prueba `Production_IgnoresTestingJwtKeyOverride` cubre que el override no se aplica fuera de `Testing`.
- **Sin CI de este lote:** el workflow `.github/workflows/dast.yml` está escrito y validado en local, pero no hay commit, PR ni run de CI; todavía no es uno de los checks obligatorios.
- **Sin prueba de control contra objetivo vulnerable:** el `0 FAIL` no demuestra por sí solo que el escáner detecte todos los fallos; la matriz de autorización y las pruebas de integración cubren la lógica de permisos.
- **Clasificación de `100001`:** la alerta es un aviso Low de ZAP porque `text/event-stream` no es un tipo esperado para su política de API; se clasifica como `INFO` en `zap-rules.conf` solo para esa regla, con el motivo documentado, y sigue visible en el informe. No se ignoró ninguna regla.
- **Sin APIM, WAF ni despliegue:** el alcance es la API local en `Testing`, no un entorno desplegado.

## 8. Revisión de redacción

- [x] Sin secretos, tokens ni claves.
- [x] Sin rutas locales del equipo.
- [x] Sin IPs internas ni nombres de máquinas.
- [x] Sin identificadores reales ni datos personales.
- [x] Sin capturas fuera de alcance.
- [x] Enlaces relativos comprobados.
- [x] Lo no ejecutado está marcado como pendiente.
