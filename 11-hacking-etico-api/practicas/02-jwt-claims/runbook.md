# Runbook — 02 / JWT y claims con token real de Entra ID

> **Estado:** Runbook preparado (2026-12-25; pendiente de ejecución con un token real).
>
> **Última ejecución:** no ejecutado.
>
> **Práctica:** [02 — Endurecimiento de JWT y claims](README.md).

Un token de acceso de Entra ID es como un pase sellado por la autoridad del tenant: la firma demuestra que el sello es suyo y los claims dicen para quién y hasta cuándo vale. Este runbook comprueba ese sello contra el JWKS del tenant y revisa los claims del pase sin copiar el token en la evidencia.

## 1. Prerrequisitos y permisos

| Requisito | Detalle | Verificación |
|---|---|---|
| Node.js y npm | Node.js 20.19 o superior (recomendado 22) | `node --version` |
| Dependencias | Las del laboratorio PKCE (`jsonwebtoken`, `jwks-rsa`, `dotenv`) | `npm --prefix 01-seguridad-azure/lab/pkce ci --no-audit --no-fund` |
| Tenant de laboratorio | Aplicaciones de cliente público y API de la [práctica PKCE](../../../01-seguridad-azure/practicas/01-pkce-manual/runbook.md) | Registros existentes en el tenant |
| Token real | Access token del tenant para la audiencia de la API y el cliente público; lo aporta el propietario en `TOKEN_FILE` | `test -s "$TOKEN_FILE"` |
| Red | Acceso al endpoint JWKS del tenant (`https://login.microsoftonline.com`) | El script obtiene las claves públicas |
| Permisos | Ninguno sobre Azure para esta validación; no usa `az` ni crea recursos | Ejecución local |

El propietario guarda el token en un fichero temporal fuera del repositorio, con permisos de solo lectura para su usuario. No se pega en el chat, en la terminal compartida ni en capturas.

## 2. Alcance

- **Incluido:** validación criptográfica del token contra el JWKS del tenant; algoritmo `RS256`, firma, `iss`, `aud`, `exp`/`nbf`, `oid` y `azp`; evidencia JSON sanitizada.
- **Excluido:** llamadas a la API .NET, matriz de scopes y roles, escaneo activo, cambios en el tenant y CI de este lote.
- **Entorno:** local; sin recursos de Azure desplegados.
- **Datos:** token real del tenant de laboratorio; la evidencia no conserva el token, claims crudos, identificadores reales ni rutas locales.

## 3. Variables

| Variable | Valor de ejemplo | Uso |
|---|---|---|
| `AZURE_TENANT_ID` | `<tenant-id>` | Tenant del emisor y del JWKS; no admite `common`, `organizations` ni `consumers` |
| `AZURE_CLIENT_ID` | `<client-id>` | Cliente público esperado en `azp` |
| `AZURE_API_CLIENT_ID` | `<api-client-id>` | API esperada en `aud` (se acepta su GUID y `api://<api-client-id>`) |
| `API_AUDIENCE` | `api://<api-client-id>` | Audiencia exacta opcional; se suma a las derivadas de la API |
| `AZURE_AUTHORITY_HOST` | `https://login.microsoftonline.com` | Autoridad; solo se cambia en pruebas locales con emisor propio |
| `TOKEN_FILE` | `/tmp/entra-access-token.txt` | Fichero temporal con el token; alternativa: `ACCESS_TOKEN` en el entorno |
| `EVIDENCE_OUT` | `laboratorio-final/evidencias/<fecha>-11-api-jwt-tenant-real/artefactos/validacion-token.json` | Salida JSON sanitizada |

El script carga `01-seguridad-azure/lab/pkce/.env` si existe; las variables exportadas en la terminal tienen prioridad. No se versionan `.env`, el token ni la evidencia con identificadores sin redactar.

## 4. Escenario

```text
TOKEN_FILE ──► validate-token-evidence.js ──► JWKS del tenant
                       │
                       ├─► comprueba alg, firma, iss, aud, exp/nbf, oid y azp
                       └─► EVIDENCE_OUT (JSON con PASS/FAIL por comprobación, sin token)
```

La validación se hace en local con Node.js y las dependencias del laboratorio PKCE. El script no imprime el token ni los valores de `iss`, `aud`, `oid`, `azp` o `kid`; solo escribe estados y fechas.

## 5. Ejecución

### Paso 1 — Instalar dependencias del laboratorio

Desde la raíz del clon:

```bash
npm --prefix 01-seguridad-azure/lab/pkce ci --no-audit --no-fund
```

**Resultado esperado:** instalación correcta de las dependencias del laboratorio PKCE.

### Paso 2 — Configurar variables y preparar la evidencia

Configura `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` y `AZURE_API_CLIENT_ID` (o `API_AUDIENCE`) con los valores del tenant de laboratorio; no los pegues en el chat. Después prepara el fichero temporal y la carpeta de evidencia:

```bash
export TOKEN_FILE=/tmp/entra-access-token.txt
chmod 600 "$TOKEN_FILE"

EVIDENCE_ID="$(date -u +%F)-11-api-jwt-tenant-real"
EVIDENCE_DIR="laboratorio-final/evidencias/${EVIDENCE_ID}"
mkdir -p "${EVIDENCE_DIR}/artefactos"
export EVIDENCE_OUT="${EVIDENCE_DIR}/artefactos/validacion-token.json"
```

**Resultado esperado:** `TOKEN_FILE` existe, tiene permisos `600` y contiene el token aportado por el propietario; la carpeta de evidencia está creada fuera de la carpeta del token.

### Paso 3 — Validar el token y guardar la evidencia

```bash
node 01-seguridad-azure/lab/pkce/scripts/validate-token-evidence.js
```

**Resultado esperado:** código de salida `0`, salida con `Resultado: PASS` y las nueve comprobaciones en `PASS`:

```text
Resultado: PASS
algorithm_rs256=PASS kid_present=PASS signature_jwks=PASS issuer=PASS audience=PASS expiration=PASS not_before=PASS oid=PASS azp=PASS
Evidencia sanitizada escrita en EVIDENCE_OUT.
```

El JSON de `EVIDENCE_OUT` debe tener `"result": "PASS"`, `"schema": "token-validation-evidence/v1"`, las nueve comprobaciones en `PASS` y `lifetime.expires_at_utc`. No debe contener el token ni valores de `iss`, `aud`, `oid`, `azp` o `kid`.

### Paso 4 — Prueba negativa de control

Manipula una copia del token en otro fichero y ejecuta el script con salida separada:

```bash
sed 's/\.[^.]*$/.AAAA/' "$TOKEN_FILE" > /tmp/entra-access-token-tampered.txt
chmod 600 /tmp/entra-access-token-tampered.txt
TOKEN_FILE=/tmp/entra-access-token-tampered.txt \
EVIDENCE_OUT="${EVIDENCE_DIR}/artefactos/validacion-token-manipulado.json" \
node 01-seguridad-azure/lab/pkce/scripts/validate-token-evidence.js
echo "exit=$?"
```

**Resultado esperado:** código de salida `1`, `Resultado: FAIL`, `signature_jwks=FAIL` y el resto de comprobaciones en `NOT_RUN`; el JSON debe tener `"result": "FAIL"` y `"error": "signature_invalid"`. Si la prueba negativa diera `PASS`, detente y no publiques la evidencia.

### Si falla

- `invalid_configuration`: revisa los nombres de variables indicados en `invalid_variables`; no imprimas sus valores.
- `jwks_unavailable`: comprueba la conectividad con el endpoint JWKS y que el tenant no sea un placeholder.
- `signature_invalid` con el token original: el token está manipulado, truncado o la clave pública no corresponde; solicita otro token al propietario.
- Cualquier comprobación en `FAIL` con el token original: registra el resultado real; no cambies la configuración esperada para forzar un `PASS`.

## 6. Validación

| Prueba | Método | Resultado esperado | Resultado observado |
|---|---|---|---|
| Positiva | Token real del tenant en `TOKEN_FILE` | `PASS` en las nueve comprobaciones; salida `0` | No ejecutado |
| Negativa | Copia con la firma sustituida por `AAAA` | `FAIL` en `signature_jwks`; salida `1` | No ejecutado |
| Sanitización | Revisar la salida estándar y el JSON | Sin token, `Bearer`, identificadores reales ni rutas locales | No ejecutado |

Las nueve comprobaciones positivas son: `algorithm_rs256`, `kid_present`, `signature_jwks`, `issuer`, `audience`, `expiration`, `not_before`, `oid` y `azp`. `nbf` ausente se registra como `PASS` con detalle `not_present`; si está presente debe ser numérico y no estar en el futuro.

## 7. Evidencia

Usa la plantilla y las reglas de [evidencias/README.md](evidencias/README.md). La evidencia fechada se registra en `laboratorio-final/evidencias/` y se enlaza en el índice central.

- [ ] `artefactos/validacion-token.json` con `PASS` y sin secretos.
- [ ] `artefactos/validacion-token-manipulado.json` con `FAIL` esperado en `signature_jwks`.
- [ ] `README.md` con fecha, entorno, resultado, veredicto y limitaciones.
- [ ] `comandos.md` con comandos y salida redactada.
- [ ] `git diff` y revisión de secretos sin token ni identificadores reales.

## 8. Limpieza

```bash
rm -f /tmp/entra-access-token.txt /tmp/entra-access-token-tampered.txt
rm -rf 01-seguridad-azure/lab/pkce/node_modules
```

**Verificación:** `git status --short` no muestra `.env`, tokens ni artefactos temporales; solo la evidencia sanitizada y los cambios documentales previstos. Este runbook no crea recursos de Azure ni registros de aplicación que retirar.

## 9. Coste y tiempo

- **Coste estimado:** 0 €.
- **Coste real:** no aplica hasta ejecutar; 0 € si se ejecuta en local.
- **Tiempo estimado:** 10 minutos.
- **Tiempo real:** no ejecutado.

## 10. Limitaciones

- El runbook no se ha ejecutado con un token real; el script está probado localmente con un emisor RSA y un JWKS efímeros.
- La validación es del token y sus claims; no demuestra autorización por endpoint ni cubre la matriz de scopes/roles de la API .NET.
- La ejecución con token real y su evidencia no validan por sí solas el lote completo del módulo 11 ni el CI pendiente.
- El script exige `oid` y `azp`; un token sin esos claims falla aunque la firma sea válida.
- La evidencia no conserva valores crudos de claims ni identificadores; para otra investigación habría que redactarlos antes de compartirlos.

## 11. Referencias

- [Práctica 02 — Endurecimiento de JWT y claims](README.md)
- [Validación JWT y JWKS](../../../01-seguridad-azure/docs/03-validacion-jwt-jwks.md)
- [Script de evidencia sanitizada](../../../01-seguridad-azure/lab/pkce/scripts/validate-token-evidence.js)
- [Runbook de PKCE manual](../../../01-seguridad-azure/practicas/01-pkce-manual/runbook.md)
- [Microsoft Entra ID — Tokens de acceso](https://learn.microsoft.com/azure/active-directory/develop/access-tokens)
- [JSON Web Key (RFC 7517)](https://datatracker.ietf.org/doc/html/rfc7517)
