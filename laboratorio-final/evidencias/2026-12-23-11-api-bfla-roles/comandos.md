# Comandos ejecutados — 11 API / BFLA en escritura de catálogo (H-03)

> Evidencia: `2026-12-23-11-api-bfla-roles`
>
> Fecha: 2026-12-23.
>
> Rutas locales sustituidas por `$API_REPO`, que apunta al clon de `lab-api-local-azure` en la rama `feat/p-42-bfla-roles`. Sin tokens, cabeceras de autorización ni identificadores reales.

## 1. Entorno

```bash
cd "$API_REPO"
. /etc/os-release && echo "$PRETTY_NAME"   # Ubuntu 26.04.1 LTS
dotnet --version                           # 10.0.404
uname -sr                                  # Linux 7.0.0-44-generic
git rev-parse --short HEAD                 # 7895f01
git branch --show-current                  # feat/p-42-bfla-roles
gitleaks version                           # 8.30.1
```

Los cambios de esta sesión están sin commitear en el árbol de trabajo; no hay PR ni ejecución de CI.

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

Tiempo transcurrido 00:00:04.45
```

## 3. Suite completa

```bash
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
```

Salida (resumen de las cuatro series):

```text
Correctas! - Con error: 0, Superado: 53, Omitido: 0, Total: 53, Duración: 69 ms - EcommerceApi.UnitTests.dll (net10.0)
Correctas! - Con error: 0, Superado: 7, Omitido: 0, Total: 7, Duración: 40 ms - EcommerceApi.Architecture.Tests.dll (net10.0)
Correctas! - Con error: 0, Superado: 13, Omitido: 0, Total: 13, Duración: 2 s - EcommerceApi.Infrastructure.Tests.dll (net10.0)
Correctas! - Con error: 0, Superado: 52, Omitido: 0, Total: 52, Duración: 7 s - EcommerceApi.Tests.dll (net10.0)
```

Total agregado: 125 pruebas superadas, 0 con error y 0 omitidas.

## 4. Pruebas de rol y lectura de catálogo

```bash
dotnet test tests/EcommerceApi.Tests/EcommerceApi.Tests.csproj -c Release --no-build --no-restore \
  --filter "FullyQualifiedName~CreateProduct_WithValidTokenWithoutRole|FullyQualifiedName~CreateProduct_WithDifferentRoleClaim|FullyQualifiedName~CreateProduct_WithRoleClaim|FullyQualifiedName~CreateProduct_WithoutCatalogRole|FullyQualifiedName~CreateProduct_WithCatalogRole|FullyQualifiedName~GetProducts_WithValidToken_ReturnsOk" \
  --logger "console;verbosity=normal"
```

Salida (se omiten las líneas de arranque del host y la ruta del ensamblado):

```text
  Correctas EcommerceApi.Tests.ProductsEndpointsTests.CreateProduct_WithoutCatalogRole_ReturnsForbidden [288 ms]
  Correctas EcommerceApi.Tests.ProductsEndpointsTests.CreateProduct_WithCatalogRole_ReturnsCreated [41 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateProduct_WithRoleClaim_ReturnsCreated [343 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateProduct_WithDifferentRoleClaim_ReturnsForbidden [33 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.CreateProduct_WithValidTokenWithoutRole_ReturnsForbidden [22 ms]
  Correctas EcommerceApi.Tests.JwtBearerTests.GetProducts_WithValidToken_ReturnsOk [27 ms]

La serie de pruebas se ejecutó correctamente.
Pruebas totales: 6
     Correcto: 6
 Tiempo total: 0,8623 Segundos
```

Las pruebas imprimen el aviso esperado de configuración local de Entra ID (`AzureAd is using placeholder values...`); no se valida un token real ni se usan credenciales. En el detalle del log aparece `AuthenticationScheme: Test was forbidden.` para el caso de `TestAuthHandler` sin rol.

## 5. Formato

```bash
dotnet format EcommerceApi.sln --verify-no-changes --no-restore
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
```

```bash
python3 scripts/check-workflow-pins.py .github/workflows
```

Salida (resumen; el listado completo de referencias se omitió en esta evidencia):

```text
Autopruebas: OK
Resumen: 29 referencias, 20 por SHA, 9 propias por etiqueta, 0 locales, 0 hallazgos
```

## 7. Detección de secretos

```bash
gitleaks detect --source . --redact --verbose --exit-code 2
```

Salida resumida:

```text
155 commits scanned.
scanned ~1300641 bytes (1.30 MB)
no leaks found
```

Código de salida: `0`.

`gitleaks detect --source .` escanea el historial de Git y no los archivos nuevos sin seguimiento; para cubrir el árbol de trabajo antes del commit se ejecutó además:

```bash
gitleaks dir . --redact --verbose --exit-code 2
```

Salida resumida:

```text
no leaks found
```

Código de salida: `0`. La cobertura del commit la cierra el hook o el job de CI.
