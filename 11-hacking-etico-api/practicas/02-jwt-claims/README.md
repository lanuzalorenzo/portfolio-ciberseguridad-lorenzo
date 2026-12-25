# 02 | Endurecimiento de JWT y claims

Un JWT válido para otra API, otro tenant o con la fecha pasada no debería abrir una puerta. La revisión comprueba que el `JwtBearer` de la API acepta solo `RS256`, valida firma, emisor, audiencia y vigencia, y exige el permiso exacto de cada endpoint; el [runbook de validación con token real](runbook.md) y su script de evidencia sanitizada quedan preparados, pero la ejecución con un tenant real de Entra ID y JWKS sigue pendiente.

**Referencias:** OWASP API2 · MCSB IA-2

| Control | Implementación | Estado |
|---|---|---|
| Firma | Clave pública RSA; `ValidateIssuerSigningKey` activo | Validado en local en el pipeline real de `JwtBearer`; JWKS real pendiente |
| Emisor y audiencia | `ValidateIssuer`, `ValidateAudience`, `ValidIssuer`, `ValidAudience` | Validado en local |
| Vida útil | `ValidateLifetime` con desfase de reloj | Validado en local (`401` con token expirado) |
| Algoritmos | Allowlist explícita `RS256` en `PostConfigure<JwtBearerOptions>` | Validado en local; rechaza `alg:none`, HS256 y `alg` manipulado |
| Scopes y roles | Política por permiso exacto en `scp`/`scope` o en `roles`/`role`, sin implicación | Validado en local en todos los endpoints de la matriz |

| Endpoint | Permiso exacto |
|---|---|
| `GET /api/products`, `GET /api/products/{id}` | `catalog.read` |
| `POST /api/products` | `catalog.write` |
| `GET /api/orders`, `GET /api/orders/{id}` | `orders.read` |
| `POST /api/orders` | `orders.write` |
| `GET /api/pedidos/{id}/eventos` | `orders.read` |
| `POST /mcp` | `mcp.read` |

| Prueba | Resultado |
|---|---|
| Sin token, token malformado, firma con otra clave, otro tenant, audiencia incorrecta o expirado | PASS: `401` en `JwtBearerTests` con el pipeline real |
| `alg:none`, HS256 con emisor/audiencia/vigencia correctos y cabecera `alg` manipulada | PASS: `401` |
| Token RS256 válido sin el permiso exacto o con otro permiso | PASS: `403`; no hay implicación entre permisos |
| Token RS256 con el permiso exacto en `scp` o en `roles` | PASS: `200` en lecturas y `/mcp`, `201` en creaciones |
| BOLA: B pide el pedido de A con token válido y permisos | PASS: `404` (`Orders_WithValidTokens_IsolateUsersBySubject`) |
| Opciones de `JwtBearer` | PASS: solo `RS256`; firma, emisor, audiencia y vigencia activas |

La evidencia ejecutada está en [`2026-12-23-11-api-jwt-rs256-scopes`](../../../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md): 147 pruebas en verde y 27/27 en `JwtBearerTests`. El [DAST autenticado posterior](../../../laboratorio-final/evidencias/2026-12-23-11-api-dast-autenticado/README.md) ejecutó el mismo pipeline real con tokens `RS256` sintéticos contra las 9 operaciones del contrato: 25/25 comprobaciones de autorización, 0 FAIL y 0 WARN en ZAP, y 148 pruebas en local. El run [51314683746](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/51314683746) corresponde a la suite JWT previa; este lote ampliado está sin commitear y su CI está pendiente.

Las pruebas usan un emisor RSA generado localmente y el `LocalJwtIssuer` de `LL.Security` para HS256; no descargan JWKS ni validan un token emitido por Entra ID. Esa prueba manual necesita dos aplicaciones y dos usuarios en un tenant, que no hay en este laboratorio. Sin allowlist, el middleware acepta los algoritmos que considere válidos; fijar `RS256` de forma explícita reduce la superficie, aunque no sustituye la validación de firma. Validar la firma sin validar la audiencia deja pasar tokens de otras APIs; y una prueba de integración con la autenticación sustituida no dice nada del JWT real, por eso esta suite usa el pipeline real de `JwtBearer`.

**Runbook y evidencia:** [runbook.md](runbook.md) (Runbook preparado) · [plantilla de evidencia](evidencias/README.md) · [script de evidencia sanitizada](../../../01-seguridad-azure/lab/pkce/scripts/validate-token-evidence.js).
