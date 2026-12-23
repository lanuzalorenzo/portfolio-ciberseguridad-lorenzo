# 03 | Rate limiting y mass assignment

El cliente no debería decidir el ID de un producto ni cuántas peticiones puede enviar por minuto. La práctica comprueba que los DTOs ignoran los campos reservados y que la API corta con `429` al superar el límite, medido el 2026-11-05.

**Referencias:** OWASP API3, API4 · MCSB PA-1

| Control | Implementación | Estado |
|---|---|---|
| DTO de producto | `CreateProductRequest` sin `Id` | Validado |
| DTO de pedido | `CreateOrderRequest` con `ProductIds` | Validado |
| Validación | DataAnnotations y `[ApiController]` | Validado |
| Rate limit | 120 req/min por IP | Validado ([runbook](runbook.md)) |
| Límite de cuerpo | 16 KB en `POST /api/products` y `POST /api/orders` | Validado en local ([catálogo](../../../laboratorio-final/evidencias/2026-11-12-11-api-body-limit/README.md) · [pedidos](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md)) |

| Prueba | Resultado |
|---|---|
| `id: 999999` en `POST /api/products` | PASS: `CreateProduct_IgnoresClientSuppliedId` |
| Precio negativo, nombre vacío, pedido vacío, producto inexistente | PASS: `400` |
| 130 peticiones en una ventana | PASS: 120 × `200` y `429` desde la 121 |
| 10 y 50 peticiones/s durante 50 s | PASS: 119 `200`, resto `429`, sin `5xx` |
| `X-Forwarded-For` inventada | PASS: sigue `429` |
| Cuerpo mayor de 16 KB en `POST /api/products` | PASS: 201 a 16 KB exactos y 413 a 17 KB, medido en local el 2026-11-12; prueba de atributo con `RequestLimitTests` |
| Cuerpo mayor de 16 KB en `POST /api/orders` | PASS: 201 a 16 KB exactos y 413 a 17 KB, prueba con Kestrel en proceso (`RequestBodyLimitTests`) y ejecución local el 2026-12-23 |

Evidencias: [secuencial](../../../laboratorio-final/evidencias/2026-11-05-11-api-rate-limit/README.md), [carga](../../../laboratorio-final/evidencias/2026-11-05-11-api-rate-limit-carga/README.md), [límite de cuerpo en catálogo](../../../laboratorio-final/evidencias/2026-11-12-11-api-body-limit/README.md) y [límite de cuerpo y pedido inexistente en pedidos](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md).

H-03 quedó mitigado en local el 2026-12-23: `POST /api/products` exige `catalog.write` (`403` sin permiso, `201` con permiso) y la matriz de scopes/roles cubre el resto de endpoints (`catalog.read`, `orders.read`, `orders.write`, `mcp.read`) con `403`/`200`/`201` ([evidencia de JWT y permisos](../../../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md); primera prueba de rol en [esta evidencia](../../../laboratorio-final/evidencias/2026-12-23-11-api-bfla-roles/README.md)). No es mass assignment, es BFLA; la validación con tenant real y CI de este lote siguen pendientes.

El rate limit es por IP: los usuarios detrás de NAT (salida compartida) comparten cuota y las IPs distribuidas lo esquivan. La ventana fija permite hasta 240 peticiones en el borde entre dos minutos, y la respuesta `429` no incluye `Retry-After`. Con 10 y 50 peticiones por segundo el umbral no cambió; sin un SLO, 120/min sigue sin calibrar. El [DAST autenticado](../../../laboratorio-final/evidencias/2026-12-23-11-api-dast-autenticado/README.md) es un baseline con una petición por operación: no ejerce el umbral `429` y el escaneo activo queda pendiente.

El DTO resuelve el binding, no los permisos; un límite sin calibrar protege menos de lo que aparenta.
