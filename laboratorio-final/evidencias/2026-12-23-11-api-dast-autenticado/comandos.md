# Comandos — DAST autenticado con JWT sobre EcommerceApi

Ejecución local del 2026-12-23 sobre la rama `feat/p-44-dast-auth`. Los comandos usan `$API_REPO` como ruta del clon de `lab-api-local-azure` y no guardan tokens ni claves en los artefactos.

## 1. Verificación de la API

```bash
cd "$API_REPO"
dotnet restore EcommerceApi.sln
dotnet build EcommerceApi.sln -c Release --no-restore
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
dotnet format EcommerceApi.sln --verify-no-changes --no-restore
python3 scripts/check-infra-names.py infra
python3 scripts/check-workflow-pins.py .github/workflows
python3 tests/dast/check_contract.py
```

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
OK: OpenAPI contiene las 9 operaciones exigidas y declara 401/403 en los endpoints protegidos
OK: zap-rules.conf solo clasifica 100001 como INFO con motivo; no ignora ninguna regla
OK: dast.yml ejecuta el runner, que invoca zap-api-scan.py con la imagen fijada por digest
Resumen: contrato DAST válido
```

`dotnet format --verify-no-changes` terminó con código `0` y sin diff de formato. Las 148 pruebas incluyen las 75 de `EcommerceApi.Tests`, entre ellas `Production_IgnoresTestingJwtKeyOverride` y `SecurityHeadersTests`.

## 2. Ejecución del DAST autenticado

```bash
cd "$API_REPO"
DAST_OUTPUT_DIR="$PWD/dast-artifacts" bash scripts/run-dast-authenticated.sh
```

El runner:

1. Valida el contrato OpenAPI y las reglas de ZAP.
2. Genera una pareja RSA efímera con `openssl` y tres tokens `RS256` sintéticos (permisos completos, `catalog.read` y `orders.read`).
3. Arranca `EcommerceApi.dll` compilada en `Testing` sobre `http://localhost:5080`, con `TestingJwt__PublicKeyPem` para usar la clave pública efímera dentro del pipeline real de `JwtBearer` y una base SQLite temporal.
4. Ejecuta `check_auth_matrix.py` contra la API.
5. Lanza ZAP con la imagen fijada por digest:

```bash
docker run --rm --network host -v "${ZAP_WORK}:/zap/wrk:rw" \
  ghcr.io/zaproxy/zaproxy@sha256:9624669db72f54d86c4b46a7064518bd9bf79d8c61a4c31befa9923489f328af \
  zap-api-scan.py \
  -t /zap/wrk/openapi.json -f openapi -c /zap/wrk/zap-rules.conf \
  -S -T 5 -r zap-report.html -J zap-report.json -w zap-report.md \
  -z "<opciones de replacer para Authorization>"
```

La cabecera `Authorization: Bearer <token efímero>` se inyecta con las opciones de `replacer` de ZAP; el token no se imprime ni se copia a los informes. `-S` ejecuta el baseline sin escaneo activo.

## 3. Salida observada

Matriz de autorización (25 comprobaciones):

```text
PASS 401 GET /api/products sin token: esperado 401, observado 401
PASS 403 GET /api/products sin permiso requerido: esperado 403, observado 403
...
PASS 200 GET /health anónimo: esperado 200, observado 200
PASS 200 GET /api/products con catalog.read: esperado 200, observado 200
PASS 201 POST /api/products con catalog.write: esperado 201, observado 201
PASS 200 GET /api/orders con orders.read: esperado 200, observado 200
PASS 201 POST /api/orders con orders.write: esperado 201, observado 201 (order_id=1)
PASS 200 GET /api/pedidos/1/eventos con orders.read: esperado 200, observado 200 (content-type=text/event-stream)
PASS 200 POST /mcp con mcp.read: esperado 200, observado 200 (content-type=text/event-stream)
Resumen: 25 PASS, 0 FAIL, 25 comprobaciones
```

ZAP y cobertura de peticiones:

```text
FAIL-NEW: 0	FAIL-INPROG: 0	WARN-NEW: 0	WARN-INPROG: 0	INFO: 1	IGNORE: 0	PASS: 119
INFO-NEW: Unexpected Content-Type was returned [100001] x 2
	http://localhost:5080/api/pedidos/1/eventos (200 OK)
	http://localhost:5080/mcp (200 OK)
OK: ZAP cubrió las 9 operaciones exigidas con respuesta 2xx
```

El `PASS` de la regla `90004` (`Insufficient Site Isolation Against Spectre Vulnerability`) confirma la cabecera `Cross-Origin-Resource-Policy: same-origin` presente en `SecurityHeadersOptions.Headers`; el lote conserva esa ejecución única con la cabecera ya aplicada. La salida completa está en [`artefactos/zap-scan.log`](artefactos/zap-scan.log) y los informes en [`artefactos/`](artefactos/).

## 4. Detección de secretos

```bash
cd "$API_REPO"
gitleaks detect --source . --redact --verbose --exit-code 2
gitleaks dir . --redact --verbose --exit-code 2
```

```text
159 commits scanned.
scanned ~1483351 bytes (1.48 MB)
no leaks found
scanned ~5115300 bytes (5.12 MB)
no leaks found
```

Código de salida `0` en ambas ejecuciones. El runner comprueba además que ninguno de los tres tokens ni la cadena `BEGIN PRIVATE KEY` aparezca en el directorio de artefactos.
