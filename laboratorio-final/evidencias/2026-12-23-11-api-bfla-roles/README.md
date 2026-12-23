# Evidencia — 11 Hacking ético de APIs / BFLA en escritura de catálogo (H-03)

> **Identificador:** `2026-12-23-11-api-bfla-roles`
>
> **Tipo:** ejecución (ruta A)
>
> **Resultado:** Validado en local (H-03 en `POST /api/products`); Parcial en el módulo: resto de scopes/roles por endpoint y tenant real de Entra ID pendientes
>
> **Runbook:** [01 — BOLA/BFLA: aislamiento de pedidos](../../../11-hacking-etico-api/practicas/01-bola-bfla/runbook.md)
>
> **Prácticas relacionadas:** [03 — Rate limiting y mass assignment](../../../11-hacking-etico-api/practicas/03-rate-limiting-mass-assignment/README.md) · [04 — Informe final](../../../11-hacking-etico-api/practicas/04-informe-final/README.md)

Una API que comprueba el carné pero no el cargo deja que cualquier cliente con sesión haga tareas reservadas. En `POST /api/products` ocurría eso: un token válido sin rol creaba productos; esta sesión exige el rol de aplicación `catalog.write` y comprueba el `403` sin él y el `201` con él.

**In English.** An API that checks the token but not the role lets any signed-in client perform reserved tasks. `POST /api/products` allowed that: a valid token without a role could create products; this session requires the application role `catalog.write` and checks `403` without it and `201` with it.

## 1. Contexto

- **Fecha:** 2026-12-23.
- **Responsable:** Lorenzo Lanuza.
- **Entorno:** Ubuntu 26.04.1 LTS, kernel `7.0.0-44-generic`, .NET SDK `10.0.404` y Gitleaks `8.30.1`; ejecución local sin recursos cloud.
- **Repositorio:** [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure), rama `feat/p-42-bfla-roles` sobre `7895f01`. Los cambios están sin commitear en el árbol de trabajo; la evidencia no tiene todavía PR ni ejecución de CI.
- **Alcance:** cerrar H-03 en `POST /api/products` con el rol de aplicación `catalog.write`, mantener `GET /api/products` exigiendo solo autenticación, no debilitar la validación JWT, usar `LL.Security` `0.4.0` ya fijado y actualizar pruebas y documentación. Queda fuera completar scopes y roles del resto de endpoints y validar el rol con un tenant real de Entra ID.
- **Datos:** sintéticos; usuarios, roles y productos viven en el almacén en memoria de las pruebas. Sin cuentas ni tokens reales.
- **Autorización:** [alcance y autorización del módulo 11](../../../11-hacking-etico-api/docs/alcance-y-autorizacion.md).

## 2. Enfoque y comandos ejecutados

El rol se declara en `EcommerceApi/Authorization/CatalogRoles.cs` como `catalog.write`. En `Program.cs`, `AddPermissionPolicies` de `LL.Security` `0.4.0` configura `ClaimType = ClaimTypes.Role`: los roles de aplicación de Entra ID viajan en el claim `roles` y `JwtBearer` lo mapea a `ClaimTypes.Role`. `ProductsController.CreateProduct` aplica `[Authorize(Policy = PermissionPolicy.Prefix + CatalogRoles.Write)]` y documenta el `403`; la lectura y los pedidos conservan `[Authorize]`.

Las pruebas cubren dos caminos: `JwtBearerTests` usa el pipeline real de `JwtBearer` y el emisor local de `LL.Security` con un token que lleva el claim `roles`; `ProductsEndpointsTests` usa `TestAuthHandler`, ampliado con la cabecera `X-Test-Role`, para el resto de la integración. El detalle está en [`comandos.md`](comandos.md).

```bash
cd "$API_REPO"
dotnet restore EcommerceApi.sln
dotnet build EcommerceApi.sln -c Release --no-restore
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
dotnet test tests/EcommerceApi.Tests/EcommerceApi.Tests.csproj -c Release --no-build --no-restore \
  --filter "FullyQualifiedName~CreateProduct_WithValidTokenWithoutRole|FullyQualifiedName~CreateProduct_WithDifferentRoleClaim|FullyQualifiedName~CreateProduct_WithRoleClaim|FullyQualifiedName~CreateProduct_WithoutCatalogRole|FullyQualifiedName~CreateProduct_WithCatalogRole|FullyQualifiedName~GetProducts_WithValidToken_ReturnsOk" \
  --logger "console;verbosity=normal"
dotnet format EcommerceApi.sln --verify-no-changes --no-restore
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
EcommerceApi.Tests: 52 superadas, 0 con error, 0 omitidas
Pruebas totales: 6 (filtro de rol y lectura)
Resumen: 29 referencias, 20 por SHA, 9 propias por etiqueta, 0 locales, 0 hallazgos
155 commits scanned.
no leaks found
```

`dotnet format --verify-no-changes` terminó con salida vacía y código `0`. El detalle de cada comando y su salida está en [`comandos.md`](comandos.md).

## 3. Validación

| Prueba | Resultado esperado | Resultado observado | Veredicto |
|---|---|---|---|
| Restauración | Dependencias actualizadas | `Todos los proyectos están actualizados para la restauración.` | PASS |
| Compilación Release | 0 advertencias, 0 errores | `Compilación correcta. 0 Advertencia(s) 0 Errores` | PASS |
| Suite completa | 125 pruebas superadas, 0 con error | 53 + 7 + 13 + 52 = 125; 0 con error, 0 omitidas | PASS |
| `POST /api/products` con JWT válido sin rol | `403` | `CreateProduct_WithValidTokenWithoutRole_ReturnsForbidden` superada | PASS |
| `POST /api/products` con JWT válido y claim `roles` con otro rol (`orders.write`) | `403` | `CreateProduct_WithDifferentRoleClaim_ReturnsForbidden` superada | PASS |
| `POST /api/products` con JWT válido y claim `roles` con `catalog.write` | `201` | `CreateProduct_WithRoleClaim_ReturnsCreated` superada | PASS |
| `POST /api/products` con `TestAuthHandler` sin rol | `403` | `CreateProduct_WithoutCatalogRole_ReturnsForbidden` superada | PASS |
| `POST /api/products` con `TestAuthHandler` y `X-Test-Role: catalog.write` | `201` | `CreateProduct_WithCatalogRole_ReturnsCreated` superada | PASS |
| `GET /api/products` con token válido sin rol | `200` | `GetProducts_WithValidToken_ReturnsOk` superada | PASS (la lectura no exige rol) |
| Filtro de las seis pruebas de rol y lectura | 6 superadas | 6 correctas, 0 errores | PASS |
| Formato | Sin cambios pendientes | Salida vacía, código `0` | PASS |
| Nombres de infraestructura | Nombres derivados de `resourceName` o excepción | Los cuatro ficheros Bicep cumplen | PASS |
| Referencias de workflows | 0 hallazgos | 29 referencias, 20 por SHA, 9 propias por etiqueta, 0 locales, 0 hallazgos; `Autopruebas: OK` | PASS |
| Gitleaks | Sin secretos | `gitleaks detect --source .`: 155 commits escaneados, `no leaks found`, código `0`; `gitleaks dir .`: árbol de trabajo escaneado, `no leaks found`, código `0` | PASS |

## 4. Artefactos

- [`comandos.md`](comandos.md): comandos ejecutados, salidas redactadas y entorno.
- Cambios en `lab-api-local-azure` (rama `feat/p-42-bfla-roles`, sin commitear): `EcommerceApi/Authorization/CatalogRoles.cs`, `EcommerceApi/Program.cs`, `EcommerceApi/Controllers/ProductsController.cs`, `tests/EcommerceApi.Tests/TestAuthHandler.cs`, `tests/EcommerceApi.Tests/ProductsEndpointsTests.cs`, `tests/EcommerceApi.Tests/JwtBearerTests.cs` y documentación asociada (`AGENTS.md`, `README.md`, `docs/api.md`, `docs/capacidades.md`, `docs/entra-id.md`, `docs/azure-ad-tests.md`, `docs/runbooks/tokens-entra-id.md`, `docs/threat-model-appsec.md`).

No se incluyen tokens, cabeceras de autorización, identificadores reales ni rutas locales.

## 5. Limpieza

- **Recursos creados:** ninguno. Las pruebas levantan `WebApplicationFactory` en memoria y no abren servidores ni contenedores persistentes.
- **Recursos eliminados:** no aplica; los procesos de test terminan y liberan el almacén en memoria.
- **Verificación:** no se levantó ningún contenedor ni servicio del laboratorio; no quedan procesos de la API en ejecución.

## 6. Coste

- **Estimado:** 0 €.
- **Real:** 0 €.
- **Notas:** ejecución local con SDK instalado; sin Azure ni servicios de pago.

## 7. Conclusiones

`POST /api/products` exige ahora el rol de aplicación `catalog.write`: un JWT válido sin ese rol responde `403` y con el rol en el claim `roles` responde `201`. La comprobación se hace con el pipeline real de `JwtBearer` y el emisor local de `LL.Security`, y la integración con `TestAuthHandler` cubre el mismo contrato para el resto de pruebas. La lectura del catálogo sigue disponible para cualquier usuario autenticado y la suite completa queda en 125 pruebas en verde.

La evidencia histórica [`2026-10-21-11-api-bola`](../2026-10-21-11-api-bola/README.md) registró H-03 abierto en el commit `b66028a`; esta sesión documenta su mitigación local en el árbol de trabajo de la rama `feat/p-42-bfla-roles`. El estado del módulo sigue en **Parcial**: solo este endpoint aplica un rol y falta la validación con un tenant real.

## 8. Limitaciones y lo no ejecutado

- **Sin tenant real:** las pruebas usan el emisor local de `LL.Security` y `TestAuthHandler`; no se descarga JWKS ni se valida un token emitido por Entra ID. El rol `catalog.write` debe crearse y asignarse en el tenant para repetir la prueba manual de [`azure-ad-tests.md`](https://github.com/lanuzalorenzo/lab-api-local-azure/blob/main/docs/azure-ad-tests.md).
- **Un solo endpoint con rol:** `GET /api/products`, `GET /api/products/{id}` y los endpoints de pedidos siguen exigiendo solo autenticación; no hay scopes ni matriz de roles por endpoint.
- **Sin CI todavía:** los cambios están sin commitear y no se ha ejecutado el pipeline de GitHub Actions; el resultado es local.
- **Sin APIM ni WAF:** no se probó la política de rol a través de API Management, un proxy o un despliegue con dos identidades reales.
- **Alcance de la prueba:** no se ejecutó pentest, DAST autenticado ni prueba de carga; el rate limit y el límite de cuerpo tienen sus propias evidencias.

## 10. Revisión de redacción

- [x] Sin secretos ni tokens.
- [x] Sin IPs internas ni nombres de máquinas.
- [x] Sin identificadores reales ni datos personales.
- [x] Sin capturas fuera de alcance.
- [x] Sin rutas locales del equipo ni menciones a repositorios privados.
- [x] Enlaces comprobados.
- [x] Lo no ejecutado está marcado como tal.
