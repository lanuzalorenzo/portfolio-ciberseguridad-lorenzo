# Comandos ejecutados — 11 API / Auditoría de peticiones con identidad

> Evidencia: `2026-12-24-11-api-audit-identity`
>
> Fecha: 2026-12-24.
>
> Variables locales sustituidas por `$API_REPO` (clon de `lab-api-local-azure` en la rama `feat/audit-identity`), `$PORTFOLIO` (clon del portfolio) y `$WORK` (directorio temporal fuera del repositorio, creado con `mktemp -d` y eliminado al terminar). Sin tokens, claves ni rutas locales en los artefactos.

## 1. Entorno y verificación

```bash
cd "$API_REPO"
. /etc/os-release && echo "$PRETTY_NAME"   # Ubuntu 26.04.1 LTS
dotnet --version                           # 10.0.404
uname -sr                                  # Linux 7.0.0-44-generic
git rev-parse --short HEAD                 # e3b2a6a
git branch --show-current                  # feat/audit-identity
```

```bash
OUT="$PORTFOLIO/laboratorio-final/evidencias/2026-12-24-11-api-audit-identity/artefactos"
WORK="$(mktemp -d)"
BICEP_OUT="$WORK/bicep"
mkdir -p "$BICEP_OUT"

{
  echo "fecha_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "dotnet=$(dotnet --version)"
  echo "kernel=$(uname -sr)"
  . /etc/os-release
  echo "so=$PRETTY_NAME"
  echo "api_commit=$(git rev-parse --short HEAD)"
  echo "api_rama=$(git branch --show-current)"
  echo "api_cambios_sin_commit=$(git status --porcelain | wc -l)"
} > "$OUT/entorno.txt"

dotnet restore EcommerceApi.sln
dotnet build EcommerceApi.sln -c Release --no-restore
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
dotnet test tests/EcommerceApi.Tests/EcommerceApi.Tests.csproj -c Release --no-build --no-restore \
  --filter "FullyQualifiedName~AuditLogTests|FullyQualifiedName~ClaimsPrincipalExtensionsTests"
dotnet format EcommerceApi.sln --verify-no-changes --no-restore
python3 scripts/check-infra-names.py infra
python3 scripts/check-workflow-pins.py .github/workflows
python3 tests/dast/check_contract.py
bicep build infra/main.bicep --outfile "$BICEP_OUT/main.json"
bicep build infra/apim.bicep --outfile "$BICEP_OUT/apim.json"
bicep build infra/aks.bicep --outfile "$BICEP_OUT/aks.json"
bicep build infra/sentinel.bicep --outfile "$BICEP_OUT/sentinel.json"
gitleaks detect --source . --redact --verbose --exit-code 2
gitleaks dir . --redact --verbose --exit-code 2
rm -f "$BICEP_OUT/main.json" "$BICEP_OUT/apim.json" \
  "$BICEP_OUT/aks.json" "$BICEP_OUT/sentinel.json"
rmdir "$BICEP_OUT"
```

Resultados observados: 12/12 pruebas dirigidas y 163/163 en la suite completa; formato sin cambios; `check-infra-names.py` y `check_contract.py` en verde; `check-workflow-pins.py` con 31 referencias, 22 por SHA y 0 hallazgos; Gitleaks sobre historial (`166 commits`) y árbol (`5,14 MB`) sin fugas. La tabla de pruebas redactada está en [`artefactos/pruebas.txt`](artefactos/pruebas.txt).

## 2. Ejecución de la API en `Testing`

La clave privada y los tokens se crean en `$WORK` y se borran al terminar; no se imprimen ni se copian a los artefactos. `$OUT` y `$WORK` vienen de la sección 1.

```bash
PORT=18086
ISSUER="https://login.microsoftonline.com/00000000-0000-0000-0000-000000000000/v2.0"
AUDIENCE="api://11111111-1111-1111-1111-111111111111"
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$WORK/private.pem"
openssl pkey -in "$WORK/private.pem" -pubout -out "$WORK/public.pem"
mint() {
  python3 "$API_REPO/tests/dast/mint_rs256_token.py" \
    --key "$WORK/private.pem" --issuer "$ISSUER" --audience "$AUDIENCE" "$@"
}
TOKEN_A="$(mint --subject user-a --scope catalog.read)"
TOKEN_B="$(mint --subject user-b --scope orders.read)"

env \
  ASPNETCORE_ENVIRONMENT=Testing \
  "ASPNETCORE_URLS=http://127.0.0.1:${PORT}" \
  AzureAd__TenantId=00000000-0000-0000-0000-000000000000 \
  AzureAd__ClientId=11111111-1111-1111-1111-111111111111 \
  "AzureAd__Audience=${AUDIENCE}" \
  "AzureAd__Authority=${ISSUER}" \
  "Storage__ConnectionString=Data Source=${WORK}/audit.db;Pooling=False" \
  Publisher__Mode=Log \
  OrderEvents__HeartbeatInterval=00:00:02 \
  "TestingJwt__PublicKeyPem=$(cat "$WORK/public.pem")" \
  dotnet "$API_REPO/EcommerceApi/bin/Release/net10.0/EcommerceApi.dll" \
  >"$WORK/api.log" 2>&1 &
API_PID=$!
```

Se espera a `GET /health` con un bucle acotado. Después se envían cinco solicitudes con `traceparent` sintético; la primera lleva una query marcador y la última cabecera y cuerpo marcadores para comprobar que no aparecen en el log. Cada respuesta se guarda en `$OUT/respuestas.txt` y `$OUT/solicitudes.jsonl` para que el detector las cruce con el log:

```bash
BASE="http://127.0.0.1:${PORT}"

listo=0
for _ in $(seq 1 30); do
  if curl -fsS --max-time 2 "$BASE/health" >/dev/null; then
    listo=1
    break
  fi
  sleep 1
done
test "$listo" = 1

: > "$OUT/respuestas.txt"
: > "$OUT/solicitudes.jsonl"

solicitar() {
  local caso="$1" metodo="$2" ruta="$3" trace="$4" identidad="$5" esperado="$6"
  shift 6
  local observado
  observado="$(curl -sS -o /dev/null -w '%{http_code}' -X "$metodo" \
    -H "traceparent: 00-${trace}-1111111111111111-01" "$@" "$BASE$ruta")"
  printf '%s %s %s -> %s (esperado %s)\n' \
    "$caso" "$metodo" "$ruta" "$observado" "$esperado" >> "$OUT/respuestas.txt"
  python3 -c 'import json, sys
caso, metodo, ruta, trace, identidad, esperado, observado = sys.argv[1:]
print(json.dumps({
    "caso": caso,
    "metodo": metodo,
    "ruta": ruta,
    "trace_id": trace,
    "identidad_esperada": identidad,
    "estado_esperado": int(esperado),
    "estado_observado": int(observado),
}, ensure_ascii=False, separators=(",", ":")))' \
    "$caso" "$metodo" "$ruta" "$trace" "$identidad" "$esperado" "$observado" \
    >> "$OUT/solicitudes.jsonl"
}

solicitar user-a-catalogo GET "/api/products?token=query-secret" \
  11111111111111111111111111111111 user-a 200 \
  -H "Authorization: Bearer $TOKEN_A"
solicitar user-a-pedidos-sin-permiso GET /api/orders \
  22222222222222222222222222222222 user-a 403 \
  -H "Authorization: Bearer $TOKEN_A"
solicitar user-b-pedidos GET /api/orders \
  33333333333333333333333333333333 user-b 200 \
  -H "Authorization: Bearer $TOKEN_B"
solicitar anonimo-catalogo GET /api/products \
  44444444444444444444444444444444 anonimo 401
solicitar user-b-catalogo-sin-permiso POST /api/products \
  55555555555555555555555555555555 user-b 403 \
  -H "Authorization: Bearer $TOKEN_B" -H 'Content-Type: application/json' \
  -H 'X-Secret-Header: header-secret' \
  --data '{"name":"body-secret","price":10,"stock":1}'
```

Se detiene la API, se extraen del log las líneas de `EcommerceApi.Logging.AuditLogMiddleware` a `$OUT/api-audit.log` y se ejecuta el detector sobre los tres artefactos:

```bash
kill "$API_PID" 2>/dev/null || true
wait "$API_PID" 2>/dev/null || true
grep -F 'AUDIT method=' "$WORK/api.log" > "$OUT/api-audit.log"
python3 "$OUT/detectar_auditoria.py" | tee "$OUT/deteccion-salida.txt"
```

Se limpian los ficheros temporales, el directorio `$WORK` y las salidas de Bicep; sin `rm -rf`:

```bash
rm -f "$WORK/private.pem" "$WORK/public.pem" \
  "$WORK/audit.db" "$WORK/audit.db-wal" "$WORK/audit.db-shm" \
  "$WORK/audit.db-journal" "$WORK/api.log"
rmdir "$WORK/bicep" 2>/dev/null || true
rmdir "$WORK"
```

La salida del detector y la del entorno están en [`artefactos/deteccion-salida.txt`](artefactos/deteccion-salida.txt) y [`artefactos/entorno.txt`](artefactos/entorno.txt).

## 3. Limitaciones

- El detector trabaja sobre un log local de consola; no hay SIEM, KQL ni almacén inmutable.
- No se validó con un tenant real de Entra ID ni con JWKS; la clave RSA es efímera y los tokens son sintéticos en `Testing`.
- Los cambios estaban sin commitear durante la ejecución; la CI de este lote queda pendiente.
