# 03 | Rate limiting y mass assignment

El cliente no debería decidir el ID de un producto ni cuántas peticiones puede enviar por minuto. La práctica comprueba que los DTOs ignoran los campos reservados y que la API corta con `429` y `Retry-After` al superar el límite; la ráfaga se midió el 2026-11-05 y el SLO local el 2026-12-23.

**Referencias:** OWASP API3, API4 · MCSB PA-1

| Control | Implementación | Estado |
|---|---|---|
| DTO de producto | `CreateProductRequest` sin `Id` | Validado |
| DTO de pedido | `CreateOrderRequest` con `ProductIds` | Validado |
| Validación | DataAnnotations y `[ApiController]` | Validado |
| Rate limit | 120 req/min por IP; `429` con `Retry-After` de 1–60 s y cuerpo vacío | Validado en local para el limiter; SLO local medido; CI de este lote pendiente ([evidencia](../../../laboratorio-final/evidencias/2026-12-23-11-api-rate-limit-slo/README.md)) |
| Límite de cuerpo | 16 KB en `POST /api/products` y `POST /api/orders` | Validado en local ([catálogo](../../../laboratorio-final/evidencias/2026-11-12-11-api-body-limit/README.md) · [pedidos](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md)) |

| Prueba | Resultado |
|---|---|
| `id: 999999` en `POST /api/products` | PASS: `CreateProduct_IgnoresClientSuppliedId` |
| Precio negativo, nombre vacío, pedido vacío, producto inexistente | PASS: `400` |
| 130 peticiones en una ventana | PASS: 120 × `200` y `429` desde la 121 |
| `429` de la ventana agotada | PASS: `Retry-After: 60` entero de 1–60 s y cuerpo de 0 bytes |
| 10 y 50 peticiones/s durante 50 s | PASS: 120 `200` y resto `429` en cada escenario, 0 `5xx`, todos los `429` con `Retry-After` válido; p95 de `200` 2,30 y 2,65 ms, p95 de `429` 1,46 y 1,28 ms |
| `X-Forwarded-For` inventada | PASS: sigue `429` |
| Cuerpo mayor de 16 KB en `POST /api/products` | PASS: 201 a 16 KB exactos y 413 a 17 KB, medido en local el 2026-11-12; prueba de atributo con `RequestLimitTests` |
| Cuerpo mayor de 16 KB en `POST /api/orders` | PASS: 201 a 16 KB exactos y 413 a 17 KB, prueba con Kestrel en proceso (`RequestBodyLimitTests`) y ejecución local el 2026-12-23 |

Evidencias: [secuencial](../../../laboratorio-final/evidencias/2026-11-05-11-api-rate-limit/README.md), [carga](../../../laboratorio-final/evidencias/2026-11-05-11-api-rate-limit-carga/README.md), [SLO local y `Retry-After`](../../../laboratorio-final/evidencias/2026-12-23-11-api-rate-limit-slo/README.md), [límite de cuerpo en catálogo](../../../laboratorio-final/evidencias/2026-11-12-11-api-body-limit/README.md) y [límite de cuerpo y pedido inexistente en pedidos](../../../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md).

H-03 quedó mitigado en local el 2026-12-23: `POST /api/products` exige `catalog.write` (`403` sin permiso, `201` con permiso) y la matriz de scopes/roles cubre el resto de endpoints (`catalog.read`, `orders.read`, `orders.write`, `mcp.read`) con `403`/`200`/`201` ([evidencia de JWT y permisos](../../../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md); primera prueba de rol en [esta evidencia](../../../laboratorio-final/evidencias/2026-12-23-11-api-bfla-roles/README.md)). No es mass assignment, es BFLA; la validación con tenant real y CI de este lote siguen pendientes.

El rate limit es por IP: los usuarios detrás de NAT (salida compartida) comparten cuota y las IPs distribuidas lo esquivan. La ventana fija permite hasta 240 peticiones en el borde entre dos minutos y el `429` informa del tiempo restante con `Retry-After`, sin jitter, así que todos los rechazados pueden reintentar a la vez. Con 10 y 50 peticiones por segundo el umbral no cambió y el SLO local se cumplió sin `5xx`; 120/min sigue sin calibrar contra producción. El [DAST autenticado](../../../laboratorio-final/evidencias/2026-12-23-11-api-dast-autenticado/README.md) es un baseline con una petición por operación: no ejerce el umbral `429` y el escaneo activo queda pendiente.

El DTO resuelve el binding, no los permisos; un límite con SLO local pero sin calibrar en producción protege menos de lo que aparenta.
