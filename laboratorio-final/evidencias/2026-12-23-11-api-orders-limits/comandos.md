# Comandos — límites en pedidos (`POST /api/orders` y `404` de pedido inexistente)

Ejecución local del 2026-12-23 en la rama `feat/p-45-orders` de `lab-api-local-azure`. Los comandos usan `$API_REPO` como ruta del clon y no guardan tokens ni claves en los artefactos.

## 1. Preparación

```bash
cd "$API_REPO"
dotnet build EcommerceApi/EcommerceApi.csproj -c Release --nologo

WORK="$(mktemp -d)"
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 \
  -out "$WORK/private.pem" 2>/dev/null
openssl pkey -in "$WORK/private.pem" -pubout \
  -out "$WORK/public.pem" 2>/dev/null

ISSUER="https://login.microsoftonline.com/00000000-0000-0000-0000-000000000000/v2.0"
AUDIENCE="api://11111111-1111-1111-1111-111111111111"
TOKEN="$(python3 tests/dast/mint_rs256_token.py \
  --key "$WORK/private.pem" \
  --issuer "$ISSUER" \
  --audience "$AUDIENCE" \
  --subject p45-orders \
  --scope 'orders.read orders.write')"
```

La API se arrancó en `Testing` con la clave pública efímera, una base SQLite temporal y el puerto local 5085:

```bash
env \
  ASPNETCORE_ENVIRONMENT=Testing \
  ASPNETCORE_URLS=http://localhost:5085 \
  AzureAd__TenantId=00000000-0000-0000-0000-000000000000 \
  AzureAd__ClientId=11111111-1111-1111-1111-111111111111 \
  "AzureAd__Audience=$AUDIENCE" \
  "AzureAd__Authority=$ISSUER" \
  "Storage__ConnectionString=Data Source=$WORK/p45.db;Pooling=False" \
  Publisher__Mode=Log \
  OrderEvents__HeartbeatInterval=00:00:02 \
  "TestingJwt__PublicKeyPem=$(cat "$WORK/public.pem")" \
  dotnet EcommerceApi/bin/Release/net10.0/EcommerceApi.dll >"$WORK/api.log" 2>&1 &
API_PID=$!
```

Se esperó a que `GET http://localhost:5085/health` respondiera `200`.

## 2. Cuerpos exactos

```bash
python3 - "$WORK" <<'PY'
from pathlib import Path
import sys
w = Path(sys.argv[1])
base = '{"productIds":[1]}'
for name, size in [('16kb', 16384), ('17kb', 17408)]:
    body = base + ' ' * (size - len(base.encode('utf-8')))
    (w / f'{name}-body.json').write_text(body, encoding='utf-8')
    assert (w / f'{name}-body.json').stat().st_size == size
PY
```

## 3. Peticiones

```bash
BASE="http://localhost:5085"
# 16 KB exactos: 201 Created
curl -sS -o 16kb-body.json -D 16kb-headers.txt -w '%{http_code}' \
  -X POST "$BASE/api/orders" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  --data-binary @"$WORK/16kb-body.json"

# 17 KB: 413 Payload Too Large
curl -sS -o 17kb-body.json -D 17kb-headers.txt -w '%{http_code}' \
  -X POST "$BASE/api/orders" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  --data-binary @"$WORK/17kb-body.json"

# Pedido inexistente: 404 Not Found
curl -sS -o inexistente-body.json -D inexistente-headers.txt -w '%{http_code}' \
  "$BASE/api/orders/999999" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Accept: application/json'
```

## 4. Salida observada

```text
POST /api/orders 16384 bytes -> 201
POST /api/orders 17408 bytes -> 413
GET /api/orders/999999 -> 404
```

Cuerpos y cabeceras completos en [`artefactos/`](artefactos/); la cabecera `Location` del alta usa `http://localhost:5085/api/Orders/1`, coherente con la URL base `BASE`. El log del servidor durante el rechazo contiene:

```text
Microsoft.AspNetCore.Server.Kestrel.Core.BadHttpRequestException:
Request body too large. The max request body size is 16384 bytes.
```

## 5. Pruebas automáticas del lote

```bash
cd "$API_REPO"
dotnet test EcommerceApi.sln -c Release
dotnet format EcommerceApi.sln --verify-no-changes --no-restore
```

`RequestBodyLimitTests` arranca Kestrel en proceso con `ApiFactory(useKestrel: true)` y comprueba `201` a 16 384 bytes y `413` con `ProblemDetails` a 17 408 bytes; `OrdersEndpointsTests` añade `GetOrderById_WithUnknownId_ReturnsNotFound`. La salida completa del run de pruebas se verifica en el CI del PR.

## 6. Limpieza

```bash
kill "$API_PID" 2>/dev/null || true
wait "$API_PID" 2>/dev/null || true
# $WORK contiene la clave privada, el token y la base temporal: se descarta.
```

Se comprobó que no quedaba ningún proceso escuchando en el puerto 5085 y que los artefactos no contenían `eyJ` ni `BEGIN PRIVATE KEY`.
