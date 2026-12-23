# Comandos — Rate limit con SLO y `Retry-After`

Variables de ejemplo:

```bash
API_REPO="<ruta-al-clon-de-lab-api-local-azure>"
PORTFOLIO="<ruta-al-clon-del-portfolio>"
OUT=laboratorio-final/evidencias/2026-12-23-11-api-rate-limit-slo/artefactos
```

`OUT` es relativo a `$PORTFOLIO`. La imagen se construyó con BuildKit y el token de paquetes en un secreto de compilación, sin dejarlo en el historial ni en la imagen:

```bash
cd "$API_REPO"
docker build --secret id=github_token,env=GH_PACKAGES_TOKEN \
  -t ecommerce-api:p46 .
```

Contenedor de prueba en el puerto 18080, separado del contenedor de otras sesiones:

```bash
docker run -d --name lab-api-p46 -p 18080:8080 \
  -e ASPNETCORE_ENVIRONMENT=Development ecommerce-api:p46
```

Ráfaga secuencial, cabeceras, `X-Forwarded-For` y recuperación (se reinicia el contenedor entre ventanas para empezar con cupo limpio):

```bash
OUT="$PORTFOLIO/$OUT"
for i in $(seq 1 130); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:18080/health)
  echo "$i $code" >> "$OUT/secuencial-estados.txt"
done
curl -sS -D "$OUT/headers-429.txt" -o "$OUT/cuerpo-429.bin" http://localhost:18080/health
for xff in 192.0.2.10 203.0.113.50 198.51.100.7; do
  code=$(curl -s -o /dev/null -w '%{http_code}' -H "X-Forwarded-For: $xff" http://localhost:18080/health)
  echo "X-Forwarded-For: $xff -> $code" >> "$OUT/xff.txt"
done
sleep 62
for i in 1 2 3; do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:18080/health)
  echo "peticion $i -> $code" >> "$OUT/recuperacion.txt"
done
```

Carga k6 (cada escenario parte de un contenedor reiniciado, sin sonda previa que consuma cupo):

```bash
for cfg in "base 1 20s 2 5" "carga-10 10 50s 20 60" "carga-50 50 50s 50 100"; do
  set -- $cfg
  name=$1; rate=$2; duration=$3; vus=$4; maxvus=$5
  docker restart lab-api-p46 >/dev/null
  sleep 2.5
  docker run --rm -i --network host -u "$(id -u):$(id -g)" \
    -v "$OUT:/scripts" \
    -e BASE=http://localhost:18080 -e RATE="$rate" -e DURATION="$duration" \
    -e VUS="$vus" -e MAXVUS="$maxvus" \
    grafana/k6 run /scripts/rate-limit-slo.js \
    --summary-export="/scripts/$name-summary.json" \
    > "$OUT/$name-console.txt" 2>&1
done
```

Prueba dirigida y suite completa:

```bash
cd "$API_REPO"
dotnet test tests/EcommerceApi.Tests/EcommerceApi.Tests.csproj \
  --filter "FullyQualifiedName~RateLimitTests"
dotnet test EcommerceApi.sln
```

La salida redactada de ambas ejecuciones está en [`artefactos/pruebas.txt`](artefactos/pruebas.txt).

Limpieza:

```bash
docker rm -f lab-api-p46
```
