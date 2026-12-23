# Evidencia — 11 Hacking ético de APIs / JWT RS256 y permisos por endpoint (H-03)

> **Identificador:** `2026-12-23-11-api-jwt-rs256-scopes`
>
> **Tipo:** ejecución (ruta A)
>
> **Resultado:** Validado en local (allowlist `RS256` y matriz de scopes/roles por endpoint); Parcial en el módulo: validación con tenant real de Entra ID, JWKS y ejecución de este lote en CI pendientes
>
> **Runbook:** [01 — BOLA/BFLA: aislamiento de pedidos](../../../11-hacking-etico-api/practicas/01-bola-bfla/runbook.md)
>
> **Prácticas relacionadas:** [02 — Endurecimiento de JWT y claims](../../../11-hacking-etico-api/practicas/02-jwt-claims/README.md) · [01 — BOLA/BFLA](../../../11-hacking-etico-api/practicas/01-bola-bfla/README.md) · [Evidencia previa de rol `catalog.write`](../2026-12-23-11-api-bfla-roles/README.md)

Un portero que solo mira el carné deja pasar cualquier tarjeta válida, aunque no
autorice a entrar en esa sala. Aquí la API comprueba dos cosas distintas: que el
token lo firmó la autoridad esperada con un algoritmo permitido y que quien
llama tiene el permiso exacto que pide cada puerta. Un token legítimo sin el
permiso corresponde a `403`; uno alterado, caducado o firmado con otro algoritmo
corresponde a `401`.

**In English.** The API checks both token authenticity and per-endpoint
authorization: only `RS256` tokens signed by the expected key are accepted, and
each endpoint requires its exact scope or application role.

## 1. Contexto

- **Fecha:** 2026-12-23.
- **Responsable:** Lorenzo Lanuza.
- **Entorno:** Ubuntu 26.04.1 LTS, kernel `7.0.0-44-generic`, .NET SDK `10.0.404` y Gitleaks `8.30.1`; ejecución local sin recursos cloud.
- **Repositorio:** [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure), rama `feat/p-43-jwt-rs256` sobre `0fa7340`. Los cambios están sin commitear en el árbol de trabajo; la evidencia no tiene todavía PR ni ejecución de CI de este lote.
- **Alcance:** fijar `RS256` como único algoritmo aceptado en el pipeline real de `JwtBearer`, mantener activas firma, emisor, audiencia y vigencia, aplicar permisos exactos por endpoint (`catalog.read`, `catalog.write`, `orders.read`, `orders.write`, `mcp.read`) en `scp` o en `roles` sin implicación entre ellos, conservar BOLA/IDOR con `404` para pedidos ajenos y actualizar pruebas y documentación. Queda fuera validar con un tenant real de Entra ID y descargar JWKS reales.
- **Datos:** sintéticos; usuarios, permisos, productos y pedidos viven en el almacén temporal de las pruebas. Sin cuentas ni tokens reales.
- **Autorización:** [alcance y autorización del módulo 11](../../../11-hacking-etico-api/docs/alcance-y-autorizacion.md).

## 2. Enfoque y comandos ejecutados

`LL.Security` `0.4.0` registra `AddHardenedJwtBearer`, pero no expone `ValidAlgorithms` en `HardenedJwtBearerOptions`. `EcommerceApi/Program.cs` aplica un `PostConfigure<JwtBearerOptions>` que fija `ValidAlgorithms = [RsaSha256]`, `RequireSignedTokens = true` y mantiene `ValidateIssuerSigningKey`, `ValidateIssuer`, `ValidateAudience` y `ValidateLifetime` en `true`. La allowlist rechaza `alg:none`, HS256 y un `alg` manipulado.

`EcommerceApi/Authorization/ApiScopes.cs` define los cinco permisos y `ApiAuthorizationPolicies.cs` registra una política por permiso: acepta el nombre exacto como token separado por espacios en `scp`/`scope` o como valor exacto de un rol en `ClaimTypes.Role`/`roles`/`role`. Los controladores y `MapMcp` aplican la política correspondiente:

| Endpoint | Permiso exacto |
|---|---|
| `GET /api/products`, `GET /api/products/{id}` | `catalog.read` |
| `POST /api/products` | `catalog.write` |
| `GET /api/orders`, `GET /api/orders/{id}` | `orders.read` |
| `POST /api/orders` | `orders.write` |
| `GET /api/pedidos/{id}/eventos` | `orders.read` |
| `POST /mcp` | `mcp.read` |

Las pruebas de integración existentes usan `TestAuthHandler` con cabeceras explícitas `X-Test-Role` y `X-Test-Scope`; nada se concede por defecto. `JwtBearerTests` usa el pipeline real de `JwtBearer` con un emisor RSA local de clave generada y un `JwtApiFactory` que sustituye solo la clave pública y desactiva la descarga de metadatos, sin red ni JWKS. El caso HS256 usa `LocalJwtIssuer` de `LL.Security` con emisor, audiencia y vigencia correctos para aislar el rechazo por algoritmo.

```bash
cd "$API_REPO"
dotnet restore EcommerceApi.sln
dotnet build EcommerceApi.sln -c Release --no-restore
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
dotnet test tests/EcommerceApi.Tests/EcommerceApi.Tests.csproj -c Release --no-build --no-restore \
  --filter "FullyQualifiedName~JwtBearerTests" --logger "console;verbosity=normal"
dotnet format EcommerceApi.sln --verify-no-changes
python3 scripts/check-infra-names.py infra
python3 scripts/check-workflow-pins.py .github/workflows
gitleaks detect --source . --redact --verbose --exit-code 2
gitleaks dir . --redact --verbose --exit-code 2
```

**Salida observada (resumen redactado):**

```text
Todos los proyectos están actualizados para la restauración.
Compilación correcta.
    0 Advertencia(s)
    0 Errores
EcommerceApi.UnitTests: 53 superadas, 0 con error, 0 omitidas
EcommerceApi.Architecture.Tests: 7 superadas, 0 con error, 0 omitidas
EcommerceApi.Infrastructure.Tests: 13 superadas, 0 con error, 0 omitidas
EcommerceApi.Tests: 74 superadas, 0 con error, 0 omitidas
JwtBearerTests (filtro): Pruebas totales: 27, Correcto: 27
Resumen de pins: 29 referencias, 20 por SHA, 9 propias por etiqueta, 0 locales, 0 hallazgos
157 commits scanned.
scanned ~1345741 bytes (1.35 MB)
no leaks found
scanned ~5077385 bytes (5.08 MB)
no leaks found
```

`dotnet format --verify-no-changes` terminó con salida vacía y código `0`. El detalle de cada comando y su salida está en [`comandos.md`](comandos.md).

## 3. Validación

### 3.1. Algoritmo y validación del token

Todas las pruebas usan el pipeline real de `JwtBearer` compuesto por `Program.cs`; no se sustituye la autenticación en `JwtBearerTests`.

| Caso | Resultado esperado y observado | Prueba |
|---|---|---|
| Token RS256 válido con `catalog.read` | `200` | `GetProducts_WithCatalogReadScope_ReturnsOk` |
| Sin token | `401` | `GetProducts_WithoutToken_ReturnsUnauthorized` |
| Token malformado | `401` | `GetProducts_WithMalformedToken_ReturnsUnauthorized` |
| Firma con otra clave RSA | `401` | `GetProducts_WithTokenSignedByAnotherKey_ReturnsUnauthorized` |
| Emisor de otro tenant | `401` | `GetProducts_WithTokenFromAnotherTenant_ReturnsUnauthorized` |
| Audiencia incorrecta | `401` | `GetProducts_WithTokenForAnotherAudience_ReturnsUnauthorized` |
| Token expirado | `401` | `GetProducts_WithExpiredToken_ReturnsUnauthorized` |
| `alg:none` sin firma | `401` | `GetProducts_WithAlgNoneToken_ReturnsUnauthorized` |
| HS256 con emisor, audiencia y vigencia correctos | `401` | `GetProducts_WithHs256Token_ReturnsUnauthorized` |
| Firma RS256 válida con cabecera `alg` cambiada a HS256 | `401` | `GetProducts_WithTamperedAlgHeader_ReturnsUnauthorized` |
| Opciones configuradas | Solo `RS256`; firma, emisor, audiencia y vigencia activas | `ApiOptions_AllowOnlyRs256AndKeepValidationEnabled` |

### 3.2. Scopes y roles por endpoint

| Endpoint | Permiso ausente o incorrecto | Permiso exacto presente |
|---|---|---|
| `GET /api/products` | `403` sin `catalog.read` | `200` con `catalog.read` en `scp` o en `roles` |
| `POST /api/products` | `403` sin `catalog.write`; `403` con solo `catalog.read`; `403` con otro rol | `201` con `catalog.write` en `scp` o en `roles` |
| `GET /api/orders` | `403` con solo `orders.write` o sin permiso | `200` con `orders.read` |
| `POST /api/orders` | `403` con solo `orders.read` | `201` con `orders.write` |
| `GET /api/pedidos/{id}/eventos` | `403` con solo `orders.write` | `200` con `orders.read` |
| `POST /mcp` | `403` con `orders.read` o sin `mcp.read` | `200` en la inicialización MCP con `mcp.read` |

Los casos de permiso ausente usan tokens válidos y firmados: el `403` demuestra autorización y no un fallo de autenticación. `orders.write` no implica `orders.read` y `catalog.read` no implica `catalog.write`.

### 3.3. BOLA/IDOR

Dos usuarios con `orders.write` y `orders.read` crean y leen pedidos con tokens RS256 válidos: el dueño obtiene `200` y el otro usuario `404` (`Orders_WithValidTokens_IsolateUsersBySubject`). El `404` se mantiene para no confirmar la existencia del pedido ajeno.

## 4. Resultados de la suite

```bash
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
```

```text
Correctas! - Con error: 0, Superado: 53, Omitido: 0, Total: 53, Duración: 80 ms - EcommerceApi.UnitTests.dll (net10.0)
Correctas! - Con error: 0, Superado: 7, Omitido: 0, Total: 7, Duración: 22 ms - EcommerceApi.Architecture.Tests.dll (net10.0)
Correctas! - Con error: 0, Superado: 13, Omitido: 0, Total: 13, Duración: 2 s - EcommerceApi.Infrastructure.Tests.dll (net10.0)
Correctas! - Con error: 0, Superado: 74, Omitido: 0, Total: 74, Duración: 6 s - EcommerceApi.Tests.dll (net10.0)
```

Total agregado: **147 pruebas superadas**, 0 con error y 0 omitidas. El filtro de `JwtBearerTests` ejecutó 27 pruebas y pasó las 27.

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

Salida resumida:

```text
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

Código de salida: `0`.

## 8. Coste

- **Estimado:** 0 €.
- **Real:** 0 €.
- **Notas:** ejecución local con SDK instalado; sin Azure ni servicios de pago.

## 9. Conclusiones

La API acepta solo `RS256` en el pipeline real de `JwtBearer` y rechaza con `401` tokens ausentes, malformados, con firma ajena, de otro tenant, con audiencia incorrecta, expirados, `alg:none`, HS256 o con el `alg` manipulado. Cada endpoint de negocio y `/mcp` exige su permiso exacto en `scp` o en `roles`; un token válido sin el permiso recibe `403` y uno con el permiso exacto obtiene `200` o `201`. No hay implicación entre permisos y el aislamiento BOLA con `404` se conserva.

La suite completa queda en **147 pruebas en verde** y la de `JwtBearerTests` en 27. Todo se ejecutó en local con emisores y claves generadas; la validación contra Entra ID real, su JWKS y la ejecución de este lote en CI están pendientes.

## 10. Limitaciones y lo no ejecutado

- **Sin tenant real ni JWKS:** las pruebas usan una clave RSA generada localmente y `LocalJwtIssuer` para HS256; no se descarga el documento de metadatos ni se valida un token emitido por Entra ID. La prueba manual está en [`azure-ad-tests.md`](https://github.com/lanuzalorenzo/lab-api-local-azure/blob/main/docs/azure-ad-tests.md).
- **Sin CI de este lote:** los cambios están sin commitear. El run [51314683746](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/51314683746) (2026-12-23) corresponde a la suite JWT previa y no incluye la allowlist `RS256` ni la matriz de permisos añadida después.
- **Sin despliegue:** no hay APIM ni WAF delante de la API en esta prueba; no se validó el flujo con dos identidades reales ni con tokens delegados de usuario.
- **Alcance ofensivo:** no se ejecutó pentest, DAST autenticado ni prueba de carga; BOLA, rate limit y límite de cuerpo tienen sus propias evidencias.

## 11. Revisión de redacción

- [x] Sin secretos ni tokens.
- [x] Sin IPs internas ni nombres de máquinas.
- [x] Sin identificadores reales ni datos personales.
- [x] Sin capturas fuera de alcance.
- [x] Sin rutas locales del equipo ni menciones a repositorios privados.
- [x] Enlaces comprobados.
- [x] Lo no ejecutado está marcado como tal.
