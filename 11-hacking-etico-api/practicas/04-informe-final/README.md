# 04 | Informe final y matriz OWASP API Top 10

El cierre del módulo pone en una tabla los diez riesgos de OWASP API, lo que se probó y lo que sigue abierto. No es una certificación: es el estado real de una API local con dos pruebas de autorización y tres de entrada ejecutadas.

**Referencias:** OWASP API Security Top 10 (2023) · MCSB PA-7

| Riesgo | Hallazgo | Severidad | Remediación | Evidencia |
|---|---|---|---|---|
| **API1 BOLA** | Pedido ajeno accesible sin control de propiedad | Alta | Mitigado | `UserCannotReadAnotherUsersOrder` |
| **API2 Broken Authentication** | Validación JWT sin allowlist de algoritmo | Alta | Mitigado en local: solo `RS256`; rechaza `alg:none`, HS256, firma ajena, otro tenant, audiencia incorrecta y expirado | [Evidencia JWT y permisos](../../../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md); token real/JWKS y CI de este lote pendientes |
| **API3 Mass Assignment** | Cliente controla `id`, `total` o `userId` | Alta | Mitigado | `CreateProduct_IgnoresClientSuppliedId` |
| **API4 Resource Consumption** | Sin límites de peticiones ni de cuerpo | Media | Parcial | Rate limit 120/min validado, también con carga; límite de 16 KB validado en catálogo y pedidos (`201` a 16 KB, `413` a 17 KB), con prueba de Kestrel en proceso y [evidencia](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md) |
| **API5 BFLA** | Autorización por endpoint | Alta | Mitigado en local: matriz exacta de scopes/roles (`catalog.read`, `catalog.write`, `orders.read`, `orders.write`, `mcp.read`) sin implicación | [Evidencia JWT y permisos](../../../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md) y [primera prueba de rol](../../../laboratorio-final/evidencias/2026-12-23-11-api-bfla-roles/README.md) |
| **API6 Business Flows** | Sin antifraude ni límites de negocio | Media | Pendiente | Fuera de alcance |
| **API7 SSRF** | No aplica | — | No aplica | La API no consume URLs del usuario |
| **API8 Misconfiguration** | CORS, headers, HTTPS, contenedor | Media | Parcial | CORS deny-by-default; cabeceras de seguridad con `Cross-Origin-Resource-Policy: same-origin` verificada en ZAP `90004` con `PASS`; [DAST autenticado baseline](../../../laboratorio-final/evidencias/2026-12-23-11-api-dast-autenticado/README.md) con 0 FAIL y 0 WARN; WAF y escaneo activo pendientes |
| **API9 Inventory** | Swagger solo en Development | Baja | Parcial | Sin inventario formal de versiones |
| **API10 Unsafe Consumption** | No aplica | — | No aplica | Sin APIs de terceros |

Se ejecutaron el `401` sin token y ante tokens inválidos o con otro algoritmo, las dos pruebas de BOLA, mass assignment, validación de entrada, el `403`/`200`/`201` de la matriz completa de scopes/roles, el baseline DAST autenticado sobre las 9 operaciones y las ráfagas secuenciales y concurrentes que cierran la cuota con `429`. El `404` de un pedido inexistente queda cubierto por `GetOrderById_WithUnknownId_ReturnsNotFound` y la ejecución local de [límites en pedidos](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md). Siguen pendientes el token real con JWKS y tenant de Entra ID, el CI de este lote, el escaneo activo de ZAP, la calibración contra un SLO y la prueba con APIM/WAF.

El ciclo hallazgo-remediación-regresión está cerrado para BOLA, mass assignment, H-03 y la matriz completa de permisos en local. Lo que falta no es documentación: es un tenant, un despliegue con APIM, CI para el lote y una prueba de carga. Los detalles de cada hallazgo están en las prácticas [01](../01-bola-bfla/README.md), [02](../02-jwt-claims/README.md) y [03](../03-rate-limiting-mass-assignment/README.md).
