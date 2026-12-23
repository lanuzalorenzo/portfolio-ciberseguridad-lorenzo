# Comandos ejecutados — 11 API / JWT RS256 y permisos por endpoint

> Evidencia: `2026-12-23-11-api-jwt-rs256-scopes`
>
> Fecha: 2026-12-23.
>
> Rutas locales sustituidas por `$API_REPO`, que apunta al clon de `lab-api-local-azure` en la rama `feat/p-43-jwt-rs256`. Sin tokens, cabeceras de autorización ni identificadores reales.

## 1. Entorno

```bash
cd "$API_REPO"
. /etc/os-release && echo "$PRETTY_NAME"   # Ubuntu 26.04.1 LTS
dotnet --version                           # 10.0.404
uname -sr                                  # Linux 7.0.0-44-generic
git rev-parse --short HEAD                 # 0fa7340
git branch --show-current                  # feat/p-43-jwt-rs256
gitleaks version                           # 8.30.1
```

Los cambios de esta sesión están sin commitear en el árbol de trabajo; no hay PR ni ejecución de CI de este lote. El run `51314683746` corresponde a la suite JWT previa.

## 2. Restauración y compilación

```bash
dotnet restore EcommerceApi.sln
dotnet build EcommerceApi.sln -c Release --no-restore
```

Salida de restauración:

```text
  Determinando los proyectos que se van a restaurar...
  Todos los proyectos están actualizados para la restauración.
```

Salida de compilación (se omiten las líneas con rutas de proyecto):

```text
Compilación correcta.
    0 Advertencia(s)
    0 Errores

Tiempo transcurrido 00:00:03.49
```

## 3. Suite completa

```bash
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
```

Salida (resumen de las cuatro series):

```text
Correctas! - Con error: 0, Superado: 53, Omitido: 0, Total: 53, Duración: 80 ms - EcommerceApi.UnitTests.dll (net10.0)
Correctas! - Con error: 0, Superado: 7, Omitido: 0, Total: 7, Duración: 22 ms - EcommerceApi.Architecture.Tests.dll (net10.0)
Correctas! - Con error: 0, Superado: 13, Omitido: 0, Total: 13, Duración: 2 s - EcommerceApi.Infrastructure.Tests.dll (net10.0)
Correctas! - Con error: 0, Superado: 74, Omitido: 0, Total: 74, Duración: 6 s - EcommerceApi.Tests.dll (net10.0)
```

Total agregado: 147 pruebas superadas, 0 con error y 0 omitidas.

## 4. Pruebas JWT y permisos en el pipeline real

```bash
dotnet test tests/EcommerceApi.Tests/EcommerceApi.Tests.csproj -c Release --no-build --no-restore \
  --filter "FullyQualifiedName~JwtBearerTests" --logger "console;verbosity=normal"
```

Salida (se omiten las líneas de arranque del host y la ruta del ensamblado; se muestran los nombres de las 27 pruebas):

```text
  Correctas EcommerceApi.Tests.JwtBearerTests.ApiOptions_AllowOnlyRs256AndKeepValidationEnabled [46 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithoutToken_ReturnsUnauthorized [295 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithMalformedToken_ReturnsUnauthorized [74 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithTokenSignedByAnotherKey_ReturnsUnauthorized [105 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithTokenFromAnotherTenant_ReturnsUnauthorized [78 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithTokenForAnotherAudience_ReturnsUnauthorized [34 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithExpiredToken_ReturnsUnauthorized [76 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithAlgNoneToken_ReturnsUnauthorized [56 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithHs256Token_ReturnsUnauthorized [45 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithTamperedAlgHeader_ReturnsUnauthorized [95 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithValidTokenWithoutScope_ReturnsForbidden [67 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithCatalogReadScope_ReturnsOk [93 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithCatalogReadRole_ReturnsOk [59 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateProduct_WithValidTokenWithoutRole_ReturnsForbidden [53 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateProduct_WithDifferentRoleClaim_ReturnsForbidden [76 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateProduct_WithCatalogWriteScope_ReturnsCreated [49 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateProduct_WithCatalogReadScopeOnly_ReturnsForbidden [56 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateProduct_WithRoleClaim_ReturnsCreated [42 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateOrder_WithoutOrdersWriteScope_ReturnsForbidden [125 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateOrder_WithOrdersWriteScope_ReturnsCreated [140 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetOrders_WithoutOrdersReadScope_ReturnsForbidden [45 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetOrders_WithOrdersReadScope_ReturnsOk [65 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetOrderEvents_WithoutOrdersReadScope_ReturnsForbidden [90 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetOrderEvents_WithOrdersReadScope_ReturnsOk [59 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.Mcp_WithoutMcpReadScope_ReturnsForbidden [38 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.Mcp_WithMcpReadScope_ReturnsOk [148 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.Orders_WithValidTokens_IsolateUsersBySubject [77 ms]

La serie de pruebas se ejecutó correctamente.
Pruebas totales: 27
     Correcto: 27
 Tiempo total: 2,6259 Segundos
```

Las pruebas usan una clave RSA generada localmente y el `LocalJwtIssuer` de `LL.Security` para HS256; no hay red, tenant ni JWKS. El detalle del resto de suites con `TestAuthHandler` usa `X-Test-Role` y `X-Test-Scope` explícitos.

## 5. Formato

```bash
dotnet format EcommerceApi.sln --verify-no-changes
echo "salida=$?"   # 0
```

Salida estándar vacía: no hay cambios de formato pendientes.

## 6. Comprobaciones de infraestructura y workflows

```bash
python3 scripts/check-infra-names.py infra
```

Salida:

```text
infra/aks.bicep, infra/apim.bicep, infra/main.bicep, infra/sentinel.bicep: todos los nombres salen de `resourceName` o de una excepción de la plataforma.
Autopruebas: OK
```

```bash
python3 scripts/check-workflow-pins.py .github/workflows
```

Salida (resumen; el listado completo de referencias se omitió en esta evidencia):

```text
OK .github/workflows/commit-format.yml:25 actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 (SHA completo)
OK .github/workflows/commit-format.yml:30 lanuzalorenzo/core/actions/commit-format@v1.12 (etiqueta de versión propia (v1.12))
...
Resumen: 29 referencias, 20 por SHA, 9 propias por etiqueta, 0 locales, 0 hallazgos
```

## 7. Detección de secretos

```bash
gitleaks detect --source . --redact --verbose --exit-code 2
```

Salida resumida:

```text
157 commits scanned.
scanned ~1345741 bytes (1.35 MB)
no leaks found
```

Código de salida: `0`.

`gitleaks detect --source .` escanea el historial de Git y no los archivos nuevos sin seguimiento; para cubrir el árbol de trabajo antes del commit se ejecutó además:

```bash
gitleaks dir . --redact --verbose --exit-code 2
```

Salida resumida:

```text
scanned ~5077385 bytes (5.08 MB)
no leaks found
```

Código de salida: `0`. La cobertura del commit la cierra el hook o el job de CI.
