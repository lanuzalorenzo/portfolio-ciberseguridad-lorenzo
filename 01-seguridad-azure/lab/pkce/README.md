# Laboratorio PKCE — API local

> **Estado:** Validado (2026-11-26). Ejecutado contra el tenant del laboratorio; la evidencia está en [`practicas/01-pkce-manual/evidencias/2026-11-26-01-pkce-manual/`](../../practicas/01-pkce-manual/evidencias/2026-11-26-01-pkce-manual/README.md).
>
> **Práctica:** [01 — PKCE manual con cliente público](../../practicas/01-pkce-manual/README.md) · **Runbook:** [runbook.md](../../practicas/01-pkce-manual/runbook.md).

API local en Node.js/Express que valida tokens JWT emitidos por Microsoft Entra ID usando JWKS y protege el endpoint `/api/products`. El flujo de autenticación es OAuth2 Authorization Code con PKCE y cliente público, sin secreto de cliente.

## Estructura

```text
lab/pkce/
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── server.js
├── utils/
│   └── validateToken.js
└── scripts/
    ├── generate-pkce.sh
    ├── exchange-token.sh
    ├── call-api.sh
    ├── validate-token-evidence.js
    └── test-token-evidence.js
```

## Requisitos

- Node.js 20.19 o superior (recomendado 22) y npm.
- `curl` y `openssl`.
- Un tenant de Microsoft Entra ID con dos registros de aplicación:
  - cliente público con redirect URI `http://localhost/callback`;
  - API que exponga el scope `acceso`.

## Puesta en marcha

```bash
cd 01-seguridad-azure/lab/pkce
npm install
cp .env.example .env
# edita .env con los valores del tenant; no lo subas a Git
npm start
```

Endpoints:

- `http://localhost:4010/health`
- `http://localhost:4010/api/products` (protegido)

## Validación

El middleware `utils/validateToken.js` comprueba:

- firma `RS256` contra JWKS, con `AZURE_JWKS_URI` explícito y sin `common`;
- `iss` contra `VALID_ISSUERS` o `AZURE_ISSUER`, sin `common`, `organizations` ni `consumers`;
- `aud` contra `API_AUDIENCE` o `AZURE_API_CLIENT_ID` (GUID y `api://<guid>`);
- `exp` y `nbf`; `oid` con formato GUID; `azp` frente a `AZURE_CLIENT_ID`.

La prueba negativa es llamar a `/api/products` sin token (`401`) o con un token manipulado (`401`).

Para una validación fechada de un token real con evidencia sanitizada está `scripts/validate-token-evidence.js`:

- acepta el token por fichero (`TOKEN_FILE`, recomendado) o variable (`ACCESS_TOKEN`) y lo lee sin imprimirlo;
- exige configuración explícita del tenant y del cliente, sin `common`, y valida solo `RS256` contra el JWKS del tenant;
- comprueba firma, `iss`, `aud`, `exp`/`nbf`, `oid` y `azp` frente a `AZURE_CLIENT_ID`;
- escribe en `EVIDENCE_OUT` un JSON con el resultado y el estado de cada comprobación, sin token, claims crudos, identificadores ni rutas locales.

Se prueba en local con un emisor RSA y un JWKS efímeros mediante `npm run test:token`; la ejecución con un token real del tenant sigue pendiente y se guía con el [runbook de JWT y claims](../../../11-hacking-etico-api/practicas/02-jwt-claims/runbook.md).

## Limitaciones

- Requiere un tenant real; la ejecución del 2026-11-26 está en la evidencia de la práctica.
- El script de evidencia está validado en local con emisor/JWKS ficticios; no se ha ejecutado todavía con un token real del tenant.
- El CI del repositorio comprueba la carga del módulo, ejecuta la prueba local del script y audita las dependencias; no prueba el flujo contra Entra ID.
- La seguridad de la API es de laboratorio: HTTP local, sin TLS.
