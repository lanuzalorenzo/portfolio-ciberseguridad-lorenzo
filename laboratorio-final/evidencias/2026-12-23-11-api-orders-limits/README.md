# Evidencia — 11 Hacking ético de APIs / límites en pedidos

> **Identificador:** `2026-12-23-11-api-orders-limits`
>
> **Tipo:** ejecución (local)
>
> **Resultado:** **Validado en local**: `POST /api/orders` acepta 16 384 bytes (`201`) y rechaza 17 408 (`413`); `GET /api/orders/999999` devuelve `404`; CI del lote pendiente al escribir esta evidencia
>
> **Runbook:** [03 — Rate limiting y consumo de recursos](../../../11-hacking-etico-api/practicas/03-rate-limiting-mass-assignment/runbook.md) · [01 — BOLA/BFLA](../../../11-hacking-etico-api/practicas/01-bola-bfla/runbook.md) · [comandos de ejecución](comandos.md)
>
> **Prácticas relacionadas:** [01 — BOLA/BFLA](../../../11-hacking-etico-api/practicas/01-bola-bfla/README.md) · [03 — Rate limiting y mass assignment](../../../11-hacking-etico-api/practicas/03-rate-limiting-mass-assignment/README.md) · [04 — Informe final](../../../11-hacking-etico-api/practicas/04-informe-final/README.md)

Una API que recibe datos por HTTP se comporta como un buzón con ranura: si el sobre cabe, entra, y si no cabe, se rechaza sin abrir. Medir el límite consiste en enviar un cuerpo que cabe exacto y otro que lo supera por poco, y comprobar que el primero se acepta y el segundo se rechaza con un error claro; aquí se hizo sobre el alta de pedidos.

Un límite de cuerpo solo está probado en el endpoint donde se midió. La evidencia anterior validó el marco de 16 KB en `POST /api/products`; este lote completa la misma medida en `POST /api/orders` y cubre con una prueba específica el `404` de un pedido inexistente, que hasta ahora figuraba como no ejecutado en la práctica 01.

**In English.** An API that receives data over HTTP works like a mailbox with a slot: if the envelope fits, it goes in; if it does not, it is rejected without opening. Measuring the limit means sending a body that fits exactly and another that exceeds it slightly, then checking that the first is accepted and the second is rejected with a clear error; here it was done on order creation. A body limit is only proven on the endpoint where it was measured. The previous evidence validated the 16 KB frame on `POST /api/products`; this batch completes the same measurement on `POST /api/orders` and covers with a specific test the `404` for a nonexistent order, which had been listed as not executed in practice 01.

## 1. Contexto

- **Fecha:** 2026-12-23.
- **Responsable:** Lorenzo Lanuza.
- **Entorno:** Ubuntu 26.04.1 LTS, .NET SDK `10.0.404`, `curl` local y OpenSSL para la clave RSA efímera (par de cifrado asimétrico temporal usado para firmar y verificar el token de prueba).
- **Repositorio:** [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure), rama `feat/p-45-orders` sobre `5b63c63`. El lote añade las pruebas `RequestBodyLimitTests` y `GetOrderById_WithUnknownId_ReturnsNotFound` y actualiza la documentación; el código de producción ya tenía `[RequestSizeLimit(16 * 1024)]` en `OrdersController` y el `404` en `GetOrderById`. Al escribir esta evidencia los cambios están sin commitear y no hay PR ni CI del lote.
- **Alcance:** `POST /api/orders` con cuerpos exactos de 16 384 y 17 408 bytes, y `GET /api/orders/999999` con un token válido con `orders.read` y `orders.write`.
- **Datos:** sintéticos; la API se ejecuta en entorno `Testing` con una base SQLite temporal (base de datos en un solo archivo local), un producto semilla y una clave RSA efímera. Sin cuentas ni tokens reales de Entra ID.
- **Autorización:** [alcance y autorización del módulo 11](../../../11-hacking-etico-api/docs/alcance-y-autorizacion.md).

## 2. Enfoque y comandos ejecutados

Se compiló la API en `Release` y se arrancó en `Testing` sobre `http://localhost:5085`, con `TestingJwt__PublicKeyPem` apuntando a una clave pública RSA efímera. El token `RS256` sintético incluía `orders.read` y `orders.write`; no se guarda en el repositorio y los comandos reproducibles usan `$TOKEN`.

1. Se generaron dos cuerpos JSON válidos (texto con pares clave-valor), `{"productIds":[1]}` rellenado con espacios hasta 16 384 y 17 408 bytes exactos.
2. Se enviaron con `POST /api/orders` y `Authorization: Bearer $TOKEN`.
3. Se pidió `GET /api/orders/999999` con el mismo token.
4. Se guardaron cabeceras y cuerpos de las tres respuestas, sin cabecera `Authorization`.

La ejecución completa y la preparación del token están en [`comandos.md`](comandos.md).

## 3. Cambio en las pruebas

- `tests/EcommerceApi.Tests/RequestBodyLimitTests.cs`: arranca `ApiFactory` con `UseKestrel(0)` porque `TestServer` no aplica `[RequestSizeLimit]`; Kestrel es el servidor HTTP en proceso de ASP.NET Core. Comprueba `201` a 16 384 bytes, `413` con `ProblemDetails` (el formato JSON estándar de errores de la API) a 17 408 bytes y que el error no filtra detalles internos.
- `tests/EcommerceApi.Tests/OrdersEndpointsTests.cs`: añade `GetOrderById_WithUnknownId_ReturnsNotFound`, que exige `404` con `ProblemDetails` y el ID en el detalle.

No se cambió el límite ni la lógica de `404`: ambos ya estaban implementados; este lote los mide y los fija con pruebas.

## 4. Ejecución

| Prueba | Tamaño o ruta | Resultado | Artefacto |
|---|---|---:|---|
| `POST /api/orders` válido | 16 384 bytes | `201 Created`; el pedido se crea con ID 1 | [`16kb-headers.txt`](artefactos/16kb-headers.txt) · [`16kb-body.json`](artefactos/16kb-body.json) |
| `POST /api/orders` por encima del límite | 17 408 bytes | `413 Payload Too Large`; `ProblemDetails` con `title` y `detail`, sin detalles internos | [`17kb-headers.txt`](artefactos/17kb-headers.txt) · [`17kb-body.json`](artefactos/17kb-body.json) |
| `GET /api/orders/999999` | ID inexistente | `404 Not Found`; `ProblemDetails` con el ID en el detalle | [`inexistente-headers.txt`](artefactos/inexistente-headers.txt) · [`inexistente-body.json`](artefactos/inexistente-body.json) |

La salida del servidor asociada al rechazo confirma que Kestrel aplica el máximo de 16 384 bytes: [`servidor-413.log`](artefactos/servidor-413.log). El resumen de estados y el entorno están en [`resultados.txt`](artefactos/resultados.txt) y [`entorno.txt`](artefactos/entorno.txt). La cabecera `Location` del alta apunta a `http://localhost:5085/api/Orders/1`, coherente con la URL base usada en [`comandos.md`](comandos.md).

## 5. Limpieza

- **Recursos creados:** proceso local de la API, base SQLite temporal y pareja RSA efímera en un directorio temporal.
- **Recursos eliminados:** el proceso se detuvo al terminar la ejecución y el directorio temporal con la clave privada, el token y la base se descartó. La evidencia no contiene tokens ni claves.
- **Verificación:** no quedó ningún proceso escuchando en el puerto 5085 ni contenedores implicados; los artefactos pasan la búsqueda de secretos.
- **Coste cloud:** ninguno.

## 6. Limitaciones y lo no ejecutado

- **Local, no imagen publicada:** la prueba se ejecutó contra el proceso compilado en `Release` en `Testing`, no contra la imagen publicada ni contra un tenant de Entra ID.
- **Token sintético:** la autenticación usa una clave RSA efímera mediante `TestingJwt`; no valida un token real ni JWKS de Entra ID.
- **Sin CI del lote:** las pruebas nuevas y esta evidencia están escritas; el run de CI se verifica al abrir el PR y no se reclama en este documento.
- **Sin carga concurrente para el límite:** se comprobaron los dos tamaños exactos y el contrato de error; la calibración del `429` y su SLO siguen en la práctica 03.
- **Un solo usuario sintético:** el `404` cubre un ID inexistente; el pedido de otro usuario ya está cubierto en `UserCannotReadAnotherUsersOrder`.

## 7. Enlaces

- Prácticas: [01 — BOLA/BFLA](../../../11-hacking-etico-api/practicas/01-bola-bfla/README.md) · [03 — Rate limiting y mass assignment](../../../11-hacking-etico-api/practicas/03-rate-limiting-mass-assignment/README.md) · [04 — Informe final](../../../11-hacking-etico-api/practicas/04-informe-final/README.md).
- Evidencia previa del límite de cuerpo en catálogo: [`2026-11-12-11-api-body-limit`](../2026-11-12-11-api-body-limit/README.md).
- Pruebas del lote en [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure): [`RequestBodyLimitTests`](https://github.com/lanuzalorenzo/lab-api-local-azure/blob/main/tests/EcommerceApi.Tests/RequestBodyLimitTests.cs) y [`OrdersEndpointsTests`](https://github.com/lanuzalorenzo/lab-api-local-azure/blob/main/tests/EcommerceApi.Tests/OrdersEndpointsTests.cs).
- Contrato y límites: [`docs/api.md` en lab-api](https://github.com/lanuzalorenzo/lab-api-local-azure/blob/main/docs/api.md).

## 8. Revisión de redacción

- [x] Sin secretos, tokens ni claves.
- [x] Sin rutas locales del equipo.
- [x] Sin IPs internas ni nombres de máquinas.
- [x] Sin identificadores reales ni datos personales.
- [x] Enlaces relativos comprobados.
- [x] Lo no ejecutado está marcado como pendiente.
