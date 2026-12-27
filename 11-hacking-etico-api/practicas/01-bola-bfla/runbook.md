# Runbook — BOLA/BFLA: aislamiento de pedidos

> **Estado:** Validado en local (BOLA y matriz de scopes/roles); H-03 mitigado en local el 2026-12-23. Ejecutado el 2026-10-21 con la suite de integración de `lab-api-local-azure` y ampliado el 2026-12-23 con las pruebas de rol, la allowlist `RS256` y la matriz de permisos por endpoint.
>
> **Última revisión:** 2026-12-24.
>
> **Evidencia:** [BOLA](../../../laboratorio-final/evidencias/2026-10-21-11-api-bola/README.md), [roles](../../../laboratorio-final/evidencias/2026-12-23-11-api-bfla-roles/README.md), [JWT RS256 y permisos](../../../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md) y [límites de pedidos](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md).
>
> **Objetivo de la sesión:** comprobar que la API no devuelve pedidos de otro usuario y que un usuario estándar no alcanza funciones administrativas.

> Este runbook comprueba que un cliente no puede leer el pedido de otro cambiando un número en la dirección, y que no hay una puerta administrativa abierta al pasar. Es como probar las habitaciones de un hotel con la llave de la tuya: la de al lado debe negarse, y el mostrador no debe abrir a cualquiera. La prueba se ejecuta en local, contra el código, sin Azure ni datos reales.

## 1. Objetivo

Validar el control de autorización a nivel de objeto (BOLA/IDOR: pedir el recurso de otro cambiando su identificador) y de función (BFLA: alcanzar acciones que no te corresponden) en los endpoints de pedidos. Se considera éxito que:

- Un usuario B reciba `404` al solicitar un pedido de A.
- El listado de B no incluya pedidos de A.
- El propietario siga recibiendo `200` para su propio pedido.
- No existan endpoints administrativos accesibles sin política de permiso.
- Cada endpoint exija su permiso exacto (`catalog.read`, `catalog.write`, `orders.read`, `orders.write`, `mcp.read`) en `scp` o en `roles`, con `403` sin él y `200`/`201` con él.
- El pipeline real de `JwtBearer` acepte solo `RS256` y devuelva `401` ante tokens inválidos o con otro algoritmo.

## 2. Alcance

- **Incluido:** `GET /api/orders`, `GET /api/orders/{id}`, `POST /api/orders` y los endpoints de productos, ejecutados con `WebApplicationFactory`.
- **Excluido:** despliegue en Azure, APIM, WAF, contenedor, tokens reales de Entra ID y pruebas de carga.
- **Entorno:** local, sin recursos cloud.
- **Datos:** sintéticos, creados por cada prueba en el almacén en memoria y destruidos al terminar el proceso.

La autorización y los criterios de parada están en [`docs/alcance-y-autorizacion.md`](../../docs/alcance-y-autorizacion.md).

## 3. Prerrequisitos

| Requisito | Detalle | Verificación |
|---|---|---|
| .NET SDK | 10.0 o superior | `dotnet --version` |
| Repositorio | `lab-api-local-azure` clonado | `git -C lab-api-local-azure status --short` |
| Dependencias | Restauración de NuGet disponible | `dotnet restore tests/EcommerceApi.Tests/EcommerceApi.Tests.csproj` |
| Red | No requiere conectividad saliente más allá de NuGet | — |
| Permisos | Usuario local; sin roles de Azure | — |
| Presupuesto | No aplica | — |

## 4. Variables

| Variable | Valor de ejemplo | Descripción |
|---|---|---|
| `API_REPO` | `/ruta/a/lab-api-local-azure` | Ruta local del clon del workload |
| `TEST_PROJECT` | `tests/EcommerceApi.Tests/EcommerceApi.Tests.csproj` | Proyecto de pruebas de integración |
| `TEST_USER_HEADER` | `X-Test-User` | Cabecera del esquema de autenticación de test |
| `TEST_SCOPE_HEADER` | `X-Test-Scope` | Cabecera opcional del esquema de test para fijar el scope exacto; `X-Test-Role` fija el rol |

Los valores son locales; no se usan identidades reales ni tokens.

## 5. Arquitectura del escenario

```text
Cliente de prueba A ──X-Test-User: owner-*──┐
                                           ├──> WebApplicationFactory ──> OrdersController ──> InMemoryStore
Cliente de prueba B ──X-Test-User: other-*──┘                                   │
                                                                                └── filtra por UserId del claim
```

- `TestAuthHandler` sustituye a Entra ID y emite los claims de identidad (los datos que identifican al usuario dentro del token) con `X-Test-User`, `X-Test-Role` y `X-Test-Scope` explícitos, sin conceder nada por defecto; la suite `JwtBearerTests` usa el pipeline real de `JwtBearer` con un emisor RSA local y `LocalJwtIssuer` para HS256.
- `OrdersController` resuelve el propietario desde el claim y devuelve `404` cuando el pedido no pertenece al usuario.
- `Order.UserId` no se serializa (`[JsonIgnore]`), por lo que el cliente no puede fijar el propietario.

## 6. Ejecución

### Paso 1 — Restaurar dependencias

```bash
cd "$API_REPO"
dotnet restore "$TEST_PROJECT"
```

**Resultado esperado:** restauración correcta de `EcommerceApi` y `EcommerceApi.Tests`.

**Si falla:** comprobar la versión del SDK y el acceso a NuGet.

### Paso 2 — Ejecutar las pruebas de pedidos

```bash
dotnet test "$TEST_PROJECT" --nologo \
  --filter "FullyQualifiedName~OrdersEndpointsTests" \
  --logger "console;verbosity=normal"
```

**Resultado esperado:** todas las pruebas de pedidos superadas, 0 con error.

### Paso 3 — Ejecutar la suite completa como regresión

```bash
dotnet test "$TEST_PROJECT" --nologo --logger "console;verbosity=normal"
```

**Resultado esperado:** 163 pruebas superadas, 0 con error.

### Paso 4 — Revisar la superficie administrativa

```bash
grep -rn "Authorize\|Roles\|Admin" EcommerceApi/Controllers/
```

**Resultado esperado:** los controladores exigen autenticación y la política de permiso exacto de cada endpoint (`catalog.read`, `catalog.write`, `orders.read`, `orders.write`, `mcp.read`), sin implicación entre permisos y sin endpoints administrativos.

## 7. Validación

| Prueba | Método | Resultado esperado | Resultado observado |
|---|---|---|---|
| Lectura de pedido ajeno | A crea un pedido; B solicita el mismo `id` | `404` | PASS — `UserCannotReadAnotherUsersOrder` |
| Listado de pedidos ajenos | B lista `/api/orders` | Solo pedidos de B | PASS — `CreateOrder_ReturnsOnlyOwnOrders` |
| Lectura del pedido propio | A solicita su pedido | `200` | PASS — misma prueba, aserción `OK` |
| Pedido inexistente | A solicita un `id` no creado | `404` | PASS — `GetOrderById_WithUnknownId_ReturnsNotFound`; [evidencia](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md) |
| BFLA | Revisión de controladores y pruebas de permisos | Matriz exacta por endpoint, sin implicación | Validado en local — [`JwtBearerTests`](../../../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md); tenant real y CI pendientes |
| Rol en escritura de catálogo | Token sin permiso y con `catalog.write` | `403` sin permiso; `201` con permiso | PASS — `JwtBearerTests` (emisor local) y `ProductsEndpointsTests` |
| Resto de la matriz | Tokens con y sin `catalog.read`, `orders.read`, `orders.write`, `mcp.read` | `403` sin permiso exacto; `200`/`201` con él | PASS — `JwtBearerTests` con pipeline real de `JwtBearer` |
| Algoritmo y token inválido | `alg:none`, HS256, firma ajena, otro tenant, audiencia incorrecta, expirado | `401` | PASS — `JwtBearerTests` |
| Control de autenticación | `GET /api/products` sin token | `401` | PASS — `GetProducts_WithoutToken_ReturnsUnauthorized` |

## 8. Evidencia

- [x] Salida de comandos redactada.
- [x] Listado de pruebas con nombre y resultado.
- [x] Fecha y entorno.
- [x] Resultado y limitaciones.
- [x] Enlace a la entrada del índice.

Evidencias registradas: [`2026-10-21-11-api-bola`](../../../laboratorio-final/evidencias/2026-10-21-11-api-bola/README.md) (BOLA y estado inicial de H-03), [`2026-12-23-11-api-bfla-roles`](../../../laboratorio-final/evidencias/2026-12-23-11-api-bfla-roles/README.md) (rol en `POST /api/products`), [`2026-12-23-11-api-jwt-rs256-scopes`](../../../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md) (allowlist `RS256` y matriz completa de scopes/roles), [`2026-12-23-11-api-orders-limits`](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md) (pedido inexistente `404` y límite de cuerpo en pedidos) y [`2026-12-24-11-api-audit-identity`](../../../laboratorio-final/evidencias/2026-12-24-11-api-audit-identity/README.md) (auditoría con identidad, estado final y `traceId`).

## 9. Limpieza

Las pruebas no crean ficheros, cuentas ni recursos: los pedidos y productos viven en el almacén en memoria y desaparecen al terminar el proceso. No hay contenedores ni recursos cloud que retirar.

**Verificación:** `git -C "$API_REPO" status --short` no muestra artefactos nuevos; `docker ps` no lista contenedores del laboratorio.

## 10. Coste y tiempo

- **Coste estimado:** 0 €.
- **Coste real:** 0 €.
- **Tiempo estimado:** 10 minutos.
- **Tiempo real:** menos de 1 minuto de ejecución; la sesión completa, unos 15 minutos.

## 11. Limitaciones

- El esquema `X-Test-User`/`X-Test-Scope`/`X-Test-Role` sustituye a Entra ID; las pruebas de JWT usan un pipeline real de `JwtBearer` con emisor RSA local y `LocalJwtIssuer` para HS256, sin validar un token real de Entra ID ni JWKS.
- BFLA cubre la matriz completa de scopes/roles en local; la validación con tenant real y la ejecución de este lote en CI están pendientes.
- No se ha ejecutado contra APIM, WAF ni un entorno con dos usuarios delegados.
- La prueba no cubre rate limiting ni consumo de recursos.

## 12. Referencias

- [README de la práctica](README.md)
- [Alcance y autorización del laboratorio](../../docs/alcance-y-autorizacion.md)
- [OWASP API Security Top 10 (2023) — API1 BOLA y API5 BFLA](https://owasp.org/API-Security/editions/2023/en/0x11-t10/)
- [NIST SP 800-115](https://csrc.nist.gov/pubs/sp/800/115/final)
