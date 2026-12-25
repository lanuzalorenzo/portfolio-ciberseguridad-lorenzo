# Evidencias — 02 JWT y claims con token real

> **Estado:** Pendiente (2026-12-25; runbook preparado, sin ejecución con token real).
>
> **Runbook:** [../runbook.md](../runbook.md) · **Plantilla general:** [evidencia-template.md](../../../../plantillas/evidencia-template.md) · **Índice central:** [laboratorio-final/evidencias/README.md](../../../../laboratorio-final/evidencias/README.md)

Esta carpeta describe la evidencia que se debe generar durante la ventana con el propietario. La evidencia fechada se guarda en el índice central como `laboratorio-final/evidencias/YYYY-MM-DD-11-api-jwt-tenant-real/`, siguiendo la convención del módulo 11.

## Qué contiene la evidencia

```text
laboratorio-final/evidencias/YYYY-MM-DD-11-api-jwt-tenant-real/
  README.md          # fecha, entorno, resultado, veredicto y limitaciones
  comandos.md        # comandos ejecutados y salida redactada
  artefactos/
    validacion-token.json
    validacion-token-manipulado.json
```

| Artefacto | Qué debe demostrar |
|---|---|
| `validacion-token.json` | Script con token real: `result: PASS`, las nueve comprobaciones en `PASS`, fecha de ejecución y caducidad; sin token ni claims crudos |
| `validacion-token-manipulado.json` | Control negativo: `result: FAIL`, `signature_jwks: FAIL` y `error: signature_invalid` |
| `README.md` | Fecha, entorno, comando ejecutado, resultado observado, limitaciones y enlaces |
| `comandos.md` | Comandos del runbook y salida redactada, sin rutas locales del equipo |

## Redacción obligatoria

- Sin `access_token`, `refresh_token`, `id_token`, JWT completos, cabeceras `Authorization` ni `Bearer` con valor.
- Sin tenant ID, client ID, object ID (`oid`), `azp`, `iss`, `aud` ni `kid` reales; se sustituyen por placeholders o se omiten.
- Sin nombres, correos, UPN ni datos personales.
- Sin rutas locales del equipo ni prefijos de directorio personal.
- El JSON del script ya es sanitizado; revísalo igualmente antes de publicarlo y no añadas claims crudos en `comandos.md`.

## Criterio de cierre

- La ejecución positiva termina con `PASS` en las nueve comprobaciones usando el token real del tenant.
- El control negativo termina con `FAIL` en `signature_jwks`.
- Todos los artefactos están fechados, enlazados y redactados.
- El estado de la práctica solo sube si la evidencia cubre lo que se declara; esta validación del token no sustituye la matriz de scopes/roles de la API .NET ni el CI pendiente. No se marca **Validado** antes de ejecutar el runbook con el token real.
