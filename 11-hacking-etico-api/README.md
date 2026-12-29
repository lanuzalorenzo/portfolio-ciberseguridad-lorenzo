# 11 | Hacking ético de APIs

La API del laboratorio está protegida por autenticación, pero eso no dice si un usuario puede leer el pedido de otro ni si el cliente puede fijar el precio de un producto. Este módulo prueba esas dos cosas sobre la API local, con dos identidades y pruebas de integración, y deja escrito qué falta para un pentest real.

## Autorización y ética

Todas las pruebas se ejecutan contra `lab-api-local-azure`, un laboratorio propio. No se escanean dominios, APIs ni tenants de terceros, y no se usan tokens ni datos de clientes. Lo que requiere Azure queda pendiente hasta tener un entorno autorizado. El alcance, los criterios de parada y la retirada de artefactos están en [Alcance y autorización del laboratorio](docs/alcance-y-autorizacion.md).

## Qué se probó

| Frente | Estado | Práctica |
|---|---|---|
| BOLA/BFLA en pedidos | BOLA validado localmente; BFLA validado en local con la matriz exacta de scopes/roles (`catalog.read`, `catalog.write`, `orders.read`, `orders.write`, `mcp.read`); tenant real pendiente | [01](practicas/01-bola-bfla/README.md) |
| JWT y claims | Allowlist `RS256`, firma, `iss`, `aud`, `exp` y matriz de permisos validados en local en el pipeline real de `JwtBearer`; token real de Entra ID y CI de este lote pendientes (runbook y script de evidencia sanitizada preparados) | [02](practicas/02-jwt-claims/README.md) |
| Mass assignment y entrada | Validado localmente | [03](practicas/03-rate-limiting-mass-assignment/README.md) |
| Consumo | Rate limit validado en local (secuencial, concurrente y SLO local con `Retry-After`; CI de este lote pendiente); límite de 16 KB validado en catálogo y pedidos (201 a 16 KB exactos, 413 a 17 KB) y pedido inexistente 404 | [03](practicas/03-rate-limiting-mass-assignment/README.md) |
| DAST (análisis dinámico) autenticado | Validado en local (baseline ZAP con contrato OpenAPI): 0 FAIL y 0 WARN, 1 INFO justificado (`text/event-stream`), 9/9 operaciones con `2xx` y matriz de autorización 25/25; escaneo activo, tenant real/JWKS y CI pendientes | [Evidencia](../laboratorio-final/evidencias/2026-12-23-11-api-dast-autenticado/README.md) |
| Inclusión de ficheros en PHP | Validado localmente en un laboratorio aparte | [Lab](lab/upload-progress-include/README.md) |
| Agente autónomo contra la API | Validado localmente: BOLA en 5–14 s en las tres tandas; escritura sin rol en una. Detección parcial en la evidencia histórica: su log no llevaba identidad | [Evidencia](../laboratorio-final/evidencias/2026-11-22-11-api-agente/README.md) |
| Strix en local (VM aislada) | Parcial: VM desechable aislada y *tool calling* de `llama3.1:8b` validados; ejecución del 2026-12-29 con respuesta del modelo pero sin llamadas a herramienta (`failed`, 5 peticiones, 82 982 tokens, 11 min 42 s), 0 hallazgos, 0 PoC y 0 cobertura OWASP | [Lab](lab/strix-local/README.md) |
| Auditoría con identidad | Validado en local: línea `AUDIT` con identidad, método, ruta, estado final y `traceId` en 200, 401 y 403; 5 solicitudes sintéticas verificadas desde el log real y 163 pruebas; sin SIEM ni almacén inmutable y CI pendiente | [Evidencia](../laboratorio-final/evidencias/2026-12-24-11-api-audit-identity/README.md) |
| Informe | Documentado | [04](practicas/04-informe-final/README.md) |

La carga de trabajo es [EcommerceApi](https://github.com/lanuzalorenzo/lab-api-local-azure): API .NET 10 con Entra ID, DTOs, aislamiento de pedidos y pruebas de integración. La [auditoría con identidad](../laboratorio-final/evidencias/2026-12-24-11-api-audit-identity/README.md) cubre la brecha de identidad que señaló la evidencia histórica del agente. El [runbook](practicas/01-bola-bfla/runbook.md) y las evidencias [BOLA](../laboratorio-final/evidencias/2026-10-21-11-api-bola/README.md), [BFLA con rol](../laboratorio-final/evidencias/2026-12-23-11-api-bfla-roles/README.md) y [JWT RS256 y permisos por endpoint](../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md) acompañan a las prácticas 01 y 02; la práctica 02 tiene además un [runbook preparado](practicas/02-jwt-claims/runbook.md) para validar un token real con evidencia sanitizada; la práctica 03 tiene su propio [runbook](practicas/03-rate-limiting-mass-assignment/runbook.md) y sus evidencias [secuencial](../laboratorio-final/evidencias/2026-11-05-11-api-rate-limit/README.md), [de carga](../laboratorio-final/evidencias/2026-11-05-11-api-rate-limit-carga/README.md), [SLO local y `Retry-After`](../laboratorio-final/evidencias/2026-12-23-11-api-rate-limit-slo/README.md), [límite de cuerpo en catálogo](../laboratorio-final/evidencias/2026-11-12-11-api-body-limit/README.md) y [límite de cuerpo y pedido inexistente en pedidos](../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md).

El [laboratorio de inclusión de ficheros](lab/upload-progress-include/README.md) no usa la API: es una aplicación PHP mínima, en dos contenedores sin salida a Internet, que separa dos cosas que suelen confundirse. El fallo del motor de PHP conocido como PHP2Shell se corrige actualizando; la cadena de este laboratorio, que escribe en la sesión y ejecuta al incluirla, sobrevive a esa actualización porque el fallo está en el código. Su [evidencia](../laboratorio-final/evidencias/2026-11-02-11-upload-progress-include/README.md) incluye la prueba de control sobre la versión parcheada.

## Límites

Strix (agente de pentest automático) con `llama3.1:8b` (modelo de lenguaje local) queda en **Parcial** tras las ejecuciones del 2026-12-28 y del 2026-12-29 en una VM desechable aislada: el aislamiento, la conectividad con la API y el *tool calling* se validaron; el 2026-12-29 Strix completó turnos del modelo (5 peticiones, 81 930 tokens de entrada, 1 052 de salida, 82 982 totales, 11 min 42 s) pero no emitió ninguna llamada a herramienta y el run acabó `failed`, con 0 hallazgos, 0 PoC y 0 cobertura OWASP. El detalle está en el [laboratorio](lab/strix-local/README.md), las bitácoras del [2026-12-28](bitacora/2026-12-28-strix-local-ejecucion.md) y del [2026-12-29](bitacora/2026-12-29-strix-local-ejecucion.md) y la [evaluación previa](bitacora/2026-12-25-strix-evaluacion.md).

Las pruebas usan emisores locales de `LL.Security` (RSA para `RS256` y simétrico para el `HS256` rechazado) y el esquema de test, no tokens reales de Entra ID ni JWKS; el lote de allowlist y matriz está sin commitear y pendiente de CI. El DAST autenticado es un baseline ZAP con contrato OpenAPI y tokens `RS256` sintéticos en `Testing`; queda como antecedente el [baseline anónimo](../laboratorio-final/evidencias/2026-11-08-11-api-dast/README.md), y el escaneo activo, el tenant real y el CI del lote siguen pendientes. La línea `AUDIT` con identidad y `traceId` se validó en local el 2026-12-24 con pruebas y una ejecución en `Testing`, pero sigue en el log de aplicación, sin SIEM ni almacén inmutable, y su CI está pendiente. No hay despliegue con APIM ni WAF; el rate limit se probó con ráfagas secuenciales y concurrentes y un SLO local medido el 2026-12-23, sin calibrar en producción. El módulo demuestra el ciclo hallazgo-remediación-regresión en local, no un pentest de producción.

---

[← 10 · ELK Stack Security](../10-elk-stack-security/README.md) · [Mapa de módulos](../README.md#módulos-y-estado) · [12 · Forense cloud y respuesta →](../12-forense-cloud-respuesta/README.md)

[Glosario de términos](../docs/guia-de-lectura.md#4-glosario-mínimo)
