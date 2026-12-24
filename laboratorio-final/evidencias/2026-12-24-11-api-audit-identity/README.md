# Evidencia — 11 Hacking ético de APIs / Auditoría de peticiones con identidad y `traceId`

> **Identificador:** `2026-12-24-11-api-audit-identity`
>
> **Tipo:** ejecución (ruta A)
>
> **Resultado:** Validado en local: línea `AUDIT` parseable con identidad, método, ruta, estado final y `traceId` en 200, 401 y 403; 5 solicitudes sintéticas verificadas desde el log real y 163 pruebas en verde. Parcial en el módulo: sin SIEM, sin almacén inmutable y sin CI de este lote
>
> **Runbook:** [01 — BOLA/BFLA y permisos](../../../11-hacking-etico-api/practicas/01-bola-bfla/runbook.md)
>
> **Práctica relacionada:** [01 — BOLA/BFLA](../../../11-hacking-etico-api/practicas/01-bola-bfla/README.md)
>
> **Evidencias relacionadas:** [agente autónomo contra la API](../2026-11-22-11-api-agente/README.md) · [JWT RS256 y permisos por endpoint](../2026-12-23-11-api-jwt-rs256-scopes/README.md)

Un portero que anota «entró alguien» no sirve para reclamar a quién abrió la puerta. Aquí cada petición deja una línea con quién llamó, qué método y ruta usó, qué código recibió y con qué `traceId` se puede cruzar; no copia cabeceras, cuerpos ni tokens. La evidencia mide esa línea de auditoría en la API actual y comprueba que la identidad se puede leer del log, no del relato de quien ejecutó la prueba.

**In English.** A porter who writes “someone came in” cannot say who opened the door. Here each request leaves a line with who called, which method and path was used, which status code came back and which `traceId` links it; headers, bodies and tokens are not copied. The evidence measures that audit line in the current API and checks that the identity can be read from the log, not from the tester's account.

## 1. Contexto

- **Fecha:** 2026-12-24.
- **Responsable:** Lorenzo Lanuza.
- **Entorno:** Ubuntu 26.04.1 LTS, kernel `Linux 7.0.0-44-generic`, .NET SDK `10.0.404`; ejecución local sin recursos cloud.
- **Repositorio:** [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure), rama `feat/audit-identity` sobre `e3b2a6a`. En el momento de la ejecución los cambios están sin commitear; no hay PR ni CI de este lote.
- **Alcance:** centralizar la identidad estable (`NameIdentifier` → `oid` → `sub`) para controladores, MCP y auditoría; añadir `AuditLogMiddleware` después de autenticar y antes de autorizar, con la línea `AUDIT method=… path=… status=… user=… traceId=…`; probar 200, 401, 403, token JWT real en `Testing` y ausencia de datos sensibles; actualizar pruebas y documentación. Queda fuera reejecutar el ataque histórico del agente contra `f0c7990`, montar un SIEM y validar con un tenant real de Entra ID.
- **Datos:** sintéticos; usuarios `user-a` y `user-b`, una clave RSA efímera, tokens RS256 de prueba y una base SQLite temporal. No hay cuentas, tokens ni datos reales.
- **Autorización:** [alcance y autorización del módulo 11](../../../11-hacking-etico-api/docs/alcance-y-autorizacion.md).

## 2. Enfoque y comandos ejecutados

La resolución de identidad vive ahora en `EcommerceApi/Identity/ClaimsPrincipalExtensions.cs`: acepta el primer valor no vacío de `ClaimTypes.NameIdentifier`, `oid` o `sub`. Controladores, tools MCP y `AuditLogMiddleware` usan la misma regla, de modo que el `user` del log y el dueño que filtra los pedidos no pueden divergir.

`AuditLogMiddleware` envuelve la petición entre `UseAuthentication` y `UseAuthorization`. Al completarse la respuesta registra una línea `Information` en la categoría `EcommerceApi.Logging.AuditLogMiddleware` con el estado final que dejan los manejadores de excepciones (`400`/`413` tratados, `401`, `403`, negocio o `500`), y usa `anonimo` sin autenticar y `desconocido` si hay usuario autenticado sin identificador. Los campos se sanean —espacios y caracteres de control pasan a `_`— y se limitan a 128 caracteres; la ruta no incluye query string y no se leen cabeceras, cuerpo ni token. Un `429` del *rate limiter* no llega a esta línea porque `UseRateLimiter` se ejecuta antes de autenticar.

```bash
cd "$API_REPO"
dotnet restore EcommerceApi.sln
dotnet build EcommerceApi.sln -c Release --no-restore
dotnet test EcommerceApi.sln -c Release --no-build --no-restore
dotnet format EcommerceApi.sln --verify-no-changes --no-restore
gitleaks detect --source . --redact --verbose --exit-code 2
gitleaks dir . --redact --verbose --exit-code 2
```

Los comandos completos de la API en `Testing`, la generación efímera de claves y tokens y la limpieza están en [`comandos.md`](comandos.md). El resumen de pruebas está en [`artefactos/pruebas.txt`](artefactos/pruebas.txt):

```text
Prueba dirigida (AuditLogTests + ClaimsPrincipalExtensionsTests):
Correctas! - Con error: 0, Superado: 12, Omitido: 0, Total: 12

Suite completa:
EcommerceApi.UnitTests        53 superadas
EcommerceApi.Architecture.Tests 7 superadas
EcommerceApi.Infrastructure.Tests 13 superadas
EcommerceApi.Tests            90 superadas
Total                        163 superadas, 0 con error, 0 omitidas
```

La ejecución real arranca la DLL en `Testing` en `127.0.0.1`, con `TestingJwt__PublicKeyPem` de una clave generada en un directorio temporal y tokens RS256 para `user-a` (`catalog.read`) y `user-b` (`orders.read`). Se espera a `/health` con un bucle acotado, se envían cinco solicitudes con `traceparent` sintético y cada respuesta se registra en `respuestas.txt` y `solicitudes.jsonl`; después se extrae del log real la salida de `AuditLogMiddleware` a `api-audit.log` y [`artefactos/detectar_auditoria.py`](artefactos/detectar_auditoria.py) parsea cada línea `AUDIT` y contrasta identidad, método, ruta, estado y `traceId` con las respuestas HTTP. No hardcodea identidades: las cuenta a partir del log.

**Salida observada (resumen; log completo en [`artefactos/api-audit.log`](artefactos/api-audit.log)):**

```text
lineas_audit_parseadas=6
identidades_observadas={"anonimo": 2, "user-a": 2, "user-b": 2}
estados_observados={"200": 3, "401": 1, "403": 2}

user-a-catalogo: OK log=(GET /api/products 200 user-a 11111111111111111111111111111111)
user-a-pedidos-sin-permiso: OK log=(GET /api/orders 403 user-a 22222222222222222222222222222222)
user-b-pedidos: OK log=(GET /api/orders 200 user-b 33333333333333333333333333333333)
anonimo-catalogo: OK log=(GET /api/products 401 anonimo 44444444444444444444444444444444)
user-b-catalogo-sin-permiso: OK log=(POST /api/products 403 user-b 55555555555555555555555555555555)

lineas_extra=1 (sonda de disponibilidad)
resultado=OK
solicitudes_verificadas=5
marcadores_sensibles_en_log=0
```

## 3. Validación

| Prueba | Resultado esperado | Resultado observado | Veredicto |
|---|---|---|---|
| `user-a` lee catálogo con scope `catalog.read` | `200`; log `user=user-a`, ruta `/api/products`, `traceId` de la petición | `200`; `AUDIT method=GET path=/api/products status=200 user=user-a` con el `traceId` enviado y sin query string | PASS |
| `user-a` pide pedidos sin `orders.read` | `403`; el log conserva identidad y estado | `403`; `AUDIT method=GET path=/api/orders status=403 user=user-a` | PASS |
| `user-b` lee pedidos con `orders.read` | `200`; identidad distinta de `user-a` | `200`; `AUDIT method=GET path=/api/orders status=200 user=user-b` | PASS |
| Petición sin token a catálogo | `401`; `user=anonimo` | `401`; `AUDIT method=GET path=/api/products status=401 user=anonimo` | PASS |
| `user-b` intenta `POST /api/products` sin `catalog.write` con cuerpo y cabecera marcadores | `403`; `user=user-b`; sin cuerpo, cabecera, query string ni token en el log | `403`; `AUDIT method=POST path=/api/products status=403 user=user-b`; 0 marcadores sensibles en el log | PASS |
| Detección desde el log real | El script deriva identidades y cruza las 5 solicitudes | `resultado=OK`, 5 solicitudes verificadas, 6 líneas auditadas (5 + sonda `/health`) | PASS |
| Error tratado (`400`) y cuerpo sobredimensionado (`413`) | La línea `AUDIT` lleva el estado final tras el manejador de excepciones | `HandledDomainException_LogsFinalBadRequestStatus` y `OversizedBody_LogsFinalPayloadTooLargeStatus` en verde | PASS |
| `AuditLogTests` (9 casos) y `ClaimsPrincipalExtensionsTests` (3 casos) | Identidad, 401/403, JWT real, `desconocido`, estados finales `400`/`413`, truncado/saneo y precedencia | 12/12 superadas | PASS |
| Suite completa | Sin regresiones | 163/163 superadas, 0 con error | PASS |

## 4. Artefactos

- [`artefactos/entorno.txt`](artefactos/entorno.txt): fecha, versiones y estado del árbol de trabajo, sin rutas locales.
- [`artefactos/api-audit.log`](artefactos/api-audit.log): extracto literal de las 6 líneas `AUDIT` emitidas por la API durante la ejecución.
- [`artefactos/respuestas.txt`](artefactos/respuestas.txt): método, ruta y estado HTTP observados en cada solicitud; la ruta con query conserva el marcador sintético `query-secret`.
- [`artefactos/solicitudes.jsonl`](artefactos/solicitudes.jsonl): una fila por solicitud con método, ruta, `traceId` sintético, identidad y estado esperados y observados; la ruta de la primera fila conserva el marcador sintético `query-secret`, igual que `respuestas.txt` (no es un secreto real).
- [`artefactos/detectar_auditoria.py`](artefactos/detectar_auditoria.py) y [`artefactos/deteccion-salida.txt`](artefactos/deteccion-salida.txt): parseo de las líneas `AUDIT` reales, cruce con las solicitudes y búsqueda de marcadores sensibles.
- [`artefactos/pruebas.txt`](artefactos/pruebas.txt): salida redactada de la prueba dirigida y de la suite completa.
- [`comandos.md`](comandos.md): reproducción con variables, claves y tokens efímeros fuera del repositorio.

## 5. Limpieza

- **Recursos creados:** un proceso local de la API en `127.0.0.1`, una base SQLite temporal, una clave RSA efímera y dos tokens en variables de shell.
- **Recursos eliminados:** el proceso se detuvo al terminar; la clave privada, la pública, la base, sus ficheros WAL/SHM/journal y el log temporal se borraron, y el directorio temporal `$WORK` se eliminó por completo. Las salidas temporales de Bicep también se borraron. No se crearon contenedores, redes ni recursos cloud.
- **Verificación:** no queda ningún proceso `EcommerceApi.dll` de esta ejecución ni claves o tokens en el repositorio; los artefactos solo contienen identificadores sintéticos y estados HTTP.

## 6. Coste

- **Estimado:** 0 €.
- **Real:** 0 €.
- **Notas:** ejecución local con el SDK .NET instalado; sin Azure ni servicios de pago.

## 7. Conclusiones

La API ya deja en el log una línea `AUDIT` parseable con la identidad estable del llamante, el método, la ruta sin query, el estado final y el `traceId`, tanto en accesos permitidos como en `401`, `403` y errores tratados (`400`/`413`). La misma extensión resuelve la identidad para controladores, MCP y auditoría, y el detector la extrae del log real: `user-a`, `user-b` y `anonimo` aparecen donde antes el log del agente solo tenía ruta y código.

La evidencia histórica del [agente autónomo](../2026-11-22-11-api-agente/README.md) medía una versión anterior a los arreglos de BOLA/BFLA; no se reescribe ni se reejecuta aquí. Lo que faltaba entonces —identidad y correlación en la línea— está cubierto ahora en local; la decisión de propiedad del dato y el almacén centralizado siguen pendientes.

## 8. Limitaciones y lo no ejecutado

- **Sin almacén inmutable ni SIEM:** la línea va al log de aplicación; no hay retención propia, firma, Log Analytics ni regla KQL. La detección de esta evidencia es un script sobre un log local.
- **Sin propiedad del dato en la línea:** el log identifica al llamante, pero no repite el dueño del recurso ni el cuerpo; detectar un acceso a datos ajenos exige cruzar otras fuentes.
- **Cobertura del middleware:** `UseRateLimiter` se ejecuta antes de la autenticación y de `AuditLogMiddleware`, así que un `429` rechazado antes no pasa por esta línea; sí pasan las respuestas de negocio, `401`, `403`, errores tratados (`400`/`413`) y fallos que llegan a la autorización/controlador.
- **Solo `Testing`:** la clave y los tokens son locales y sintéticos; no se validó un tenant real de Entra ID ni su JWKS. Un token de *client credentials* identifica a la aplicación, no a una persona.
- **Sin CI de este lote:** los cambios estaban sin commitear en el momento de medir; la ejecución en el pipeline queda pendiente.
- **Sin ataque ni pentest:** no se relanzó el agente ni un escaneo activo; se midió la línea de auditoría con solicitudes dirigidas.

## 9. Revisión de redacción

- [x] Sin secretos, tokens ni claves.
- [x] Sin IPs internas ni nombres de máquinas.
- [x] Sin identificadores reales ni datos personales.
- [x] Sin rutas locales del equipo ni menciones a repositorios privados.
- [x] Enlaces comprobados.
- [x] Lo no ejecutado está marcado como tal.
