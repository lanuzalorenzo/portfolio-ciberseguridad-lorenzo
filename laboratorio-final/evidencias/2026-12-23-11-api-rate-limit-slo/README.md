# Evidencia — 11 Hacking ético de APIs / Rate limit con SLO y `Retry-After`

> **Identificador:** `2026-12-23-11-api-rate-limit-slo`
>
> **Tipo:** ejecución (ruta A)
>
> **Resultado:** Validado en local: SLO medido a 10 y 50 peticiones/s sin `5xx`, todos los `429` con `Retry-After` válido; el `429` capturado en la ráfaga secuencial con cuerpo vacío; umbral sin calibrar en producción
>
> **Runbook:** [03 — Rate limiting y consumo de recursos](../../../11-hacking-etico-api/practicas/03-rate-limiting-mass-assignment/runbook.md)
>
> **Práctica relacionada:** [03 — Rate limiting y mass assignment](../../../11-hacking-etico-api/practicas/03-rate-limiting-mass-assignment/README.md)
>
> **Evidencias previas:** [ráfaga secuencial](../2026-11-05-11-api-rate-limit/README.md) · [carga concurrente](../2026-11-05-11-api-rate-limit-carga/README.md)

Un portero que cierra la puerta y no dice cuándo vuelve a abrir obliga a los
clientes a adivinar. Aquí el límite corta en la petición 121 con `429`, cuerpo
vacío y `Retry-After` en segundos; bajo carga sostenida de 10 y 50 peticiones
por segundo no aparece ningún `5xx` y el rechazo responde más rápido que una
petición aceptada.

**In English.** A porter who closes the door without saying when it will open
again forces clients to guess. Here the limit cuts off at request 121 with a
`429`, an empty body and `Retry-After` in seconds; under sustained load of 10
and 50 requests per second no `5xx` appears and the rejection responds faster
than an accepted request.

## 1. Contexto

- **Fecha de ejecución:** 2026-12-23.
- **Responsable:** Lorenzo Lanuza.
- **Entorno:** Linux `7.0.0-44-generic`, Docker `29.1.3`, k6 `v2.3.0` y .NET SDK del equipo; ejecución local sin recursos cloud.
- **Repositorio:** [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure), imagen `ecommerce-api:p46` (`sha256:11383dd4…`) construida desde `6d61462` más los cambios de este lote (`PostConfigure`/`OnRejected` con `Retry-After` y pruebas). El lote está sin commitear en el árbol de trabajo en el momento de la medición; no hay run de CI de este lote en esta evidencia.
- **Alcance:** medir el SLO local del rate limit global por IP sobre `GET /health` en una instancia local: ráfaga secuencial de 130 peticiones, cabeceras del `429`, `X-Forwarded-For`, recuperación tras la ventana, línea base de 1 petición/s durante 20 s y carga de 10 y 50 peticiones/s durante 50 s con k6. Queda fuera calibrar el umbral contra producción, endpoints autenticados y varias instancias.
- **Datos:** ninguno; `/health` no consulta la base ni devuelve datos de negocio.
- **Autorización:** [alcance y autorización del módulo 11](../../../11-hacking-etico-api/docs/alcance-y-autorizacion.md).

## 2. Enfoque y comandos ejecutados

`EcommerceApi/Program.cs` registra `AddRemoteIpRateLimiting()` de `LL.Security` y después aplica `PostConfigure` con `OnRejected`: fija el estado de rechazo, lee `MetadataName.RetryAfter` del lease, escribe `Retry-After` como entero decimal con `Math.Clamp`/`Math.Ceiling` entre 1 y 60 s y no escribe cuerpo. El SLO de laboratorio está en [`docs/adr/0007-rate-limiting.md`](https://github.com/lanuzalorenzo/lab-api-local-azure/blob/main/docs/adr/0007-rate-limiting.md): 0 `5xx` y 0 estados fuera de `200`/`429`, 100 % de `429` con `Retry-After` entero de 1–60 s, p95 de `200` ≤ 25 ms y de `429` ≤ 10 ms, con línea base de 1 petición/s todo `200`.

El detalle está en [comandos.md](comandos.md). Resumen:

```bash
docker run -d --name lab-api-p46 -p 18080:8080 ecommerce-api:p46
# 130 peticiones secuenciales, cabeceras del 429, X-Forwarded-For y 3 peticiones tras 62 s
# k6 con rate-limit-slo.js: 1/s 20 s; 10/s 50 s; 50/s 50 s
```

**Salida observada (resumen de `artefactos/resultados.txt` y resúmenes de k6):**

```text
primer_429=121
recuento_130=429=10 200=120
cuerpo_429_bytes=0
Retry-After: 60
X-Forwarded-For: 192.0.2.10 -> 429
X-Forwarded-For: 203.0.113.50 -> 429
X-Forwarded-For: 198.51.100.7 -> 429
peticion 1 -> 200 / peticion 2 -> 200 / peticion 3 -> 200
base 1/s 20 s: 20 x 200, 0 x 429, 0 x 5xx
10/s 50 s: 501 peticiones = 120 x 200 + 381 x 429; 0 otros/5xx; retry_after_ok=381
50/s 50 s: 2501 peticiones = 120 x 200 + 2381 x 429; 0 otros/5xx; retry_after_ok=2381
```

## 3. Validación

| Prueba | Resultado esperado | Resultado observado | Veredicto |
|---|---|---|---|
| Cuota de la ventana | 120 `200` | 120 `200` | PASS |
| Corte del límite | `429` desde la petición 121 | primera `429` en 121; 10 `429` en 130 peticiones | PASS |
| Recuperación | `200` tras la ventana | 3 de 3 `200` a los 62 s | PASS |
| Cuerpo y cabeceras del `429` | Cuerpo vacío y `Retry-After` entero de 1–60 s | `Content-Length: 0`, 0 bytes, `Retry-After: 60` | PASS |
| Clave de la cuota | `X-Forwarded-For` no cambia la partición | 3 de 3 `429` con IP inventada | PASS |
| Línea base 1/s (20 s) | Todo `200`, sin `5xx` | 20 `200`; p95 9,51 ms | PASS |
| Carga 10/s (50 s) | Solo `200`/`429`, 0 `5xx`, todos los `429` con `Retry-After` válido | 120 `200`, 381 `429`, 0 `5xx`; 381/381 `Retry-After` válido; p95 `200` 2,30 ms, p95 `429` 1,46 ms | PASS |
| Carga 50/s (50 s) | Igual, sin cola ni error | 120 `200`, 2 381 `429`, 0 `5xx`; 2 381/2 381 `Retry-After` válido; p95 `200` 2,65 ms, p95 `429` 1,28 ms | PASS |
| SLO de latencia | p95 `200` ≤ 25 ms y p95 `429` ≤ 10 ms | 2,30/1,46 ms a 10/s; 2,65/1,28 ms a 50/s | PASS en local |
| Prueba automática | `RateLimitTests` comprueba estado, cabecera y cuerpo | Prueba dirigida en verde; suite completa del lote: 151 pruebas (78 + 53 + 13 + 7), 0 errores ([`artefactos/pruebas.txt`](artefactos/pruebas.txt)) | PASS local |

k6 marca los `429` como `http_req_failed` porque su estado esperado por defecto es `200`; el script los contabiliza aparte, comprueba que el estado sea `200` o `429` y valida `Retry-After` en cada rechazo. Los contadores `other_count`, `server_error_count` y `retry_after_bad` no aparecen en los resúmenes porque valen cero.

## 4. Artefactos

- [`artefactos/rate-limit-slo.js`](artefactos/rate-limit-slo.js): script k6 de carga con validación de estados y `Retry-After`.
- [`artefactos/resultados.txt`](artefactos/resultados.txt), [`secuencial-estados.txt`](artefactos/secuencial-estados.txt), [`headers-429.txt`](artefactos/headers-429.txt) y [`cuerpo-429.bin`](artefactos/cuerpo-429.bin): ráfaga, cabeceras y cuerpo vacío.
- [`artefactos/xff.txt`](artefactos/xff.txt) y [`artefactos/recuperacion.txt`](artefactos/recuperacion.txt): partición por IP y recuperación.
- [`artefactos/base-summary.json`](artefactos/base-summary.json), [`artefactos/carga-10-summary.json`](artefactos/carga-10-summary.json), [`artefactos/carga-50-summary.json`](artefactos/carga-50-summary.json) y sus `*-console.txt`: resúmenes y consola de k6.
- [`artefactos/pruebas.txt`](artefactos/pruebas.txt): salida redactada de `RateLimitTests` y de la suite completa.
- [`artefactos/entorno.txt`](artefactos/entorno.txt): fecha, kernel, Docker, k6, commit e imagen.

No se incluyen tokens, cabeceras de autorización, direcciones internas ni capturas.

## 5. Limpieza

- **Recursos creados:** contenedor local `lab-api-p46` e imagen `ecommerce-api:p46`.
- **Recursos eliminados:** contenedor eliminado con `docker rm -f lab-api-p46` al terminar; la imagen local se conserva.
- **Verificación:** `docker ps -a` no lista `lab-api-p46`; no se tocó el contenedor `lab-api-local-azure-api-1` de otras pruebas.

## 6. Coste

- **Estimado:** 0 €.
- **Real:** 0 €.
- **Notas:** ejecución local con Docker y k6 en contenedor; sin Azure ni servicios de pago.

## 7. Conclusiones

El `429` cumplió el umbral exacto y llegó con cuerpo vacío y `Retry-After: 60` en el primer rechazo de la ventana. A 10 y 50 peticiones por segundo la API solo devolvió `200` o `429`, sin ningún `5xx`; todos los rechazos llevaron un `Retry-After` entero válido y el coste del rechazo (p95 1,28–1,46 ms) quedó por debajo del de una petición aceptada. El SLO local definido en ADR-0007 se cumple en los dos escenarios.

La evidencia **no** demuestra que 120/min sea el umbral adecuado para producción ni que el límite proteja endpoints autenticados o de escritura, ni varias instancias. El `Retry-After` usa el tiempo restante de la ventana fija sin jitter y el umbral sigue sin calibrar contra el coste por endpoint.

## 8. Limitaciones y lo no ejecutado

- **Solo local y una instancia:** sin APIM, WAF, Azure ni réplica horizontal.
- **Solo `GET /health`:** los endpoints autenticados y de escritura no se ejercieron bajo carga.
- **Ventana fija:** permite hasta 120 al final de un minuto y 120 al principio del siguiente; no se midió el borde.
- **Sin jitter:** todos los rechazados de una ventana reciben el mismo `Retry-After` y pueden reintentar a la vez.
- **Sin calibración:** 120/min no se deriva del coste real por endpoint.
- **Sin CI de este lote en la medición:** el lote se valida en el pipeline al abrir el PR; la medición es local.
- **Límites de cuerpo:** el límite de 16 KB se validó en evidencias separadas ([catálogo](../2026-11-12-11-api-body-limit/README.md) y [pedidos](../2026-12-23-11-api-orders-limits/README.md)).

## 9. Revisión de redacción

- [x] Sin secretos ni tokens.
- [x] Sin IPs internas ni nombres de máquinas.
- [x] Sin identificadores reales ni datos personales.
- [x] Sin capturas fuera de alcance.
- [x] Sin rutas locales del equipo ni menciones a repositorios privados.
- [x] Enlaces comprobados.
- [x] Lo no ejecutado está marcado como tal.
