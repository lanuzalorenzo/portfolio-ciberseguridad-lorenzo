# 01 | OAuth 2.0, PKCE y validación de JWT

Cuando una aplicación quiere leer tus datos, lo habitual es que te pida la contraseña. Aquí se hace lo contrario: la aplicación te manda a hablar con Microsoft Entra ID, que le entrega un pase temporal y limitado a una API concreta. Nadie guarda tu contraseña y el pase caduca solo.

El módulo explica cómo se pide ese pase (PKCE) y cómo la API comprueba que es auténtico antes de dejar pasar la petición (JWT). Es la primera capa del modelo: si la puerta de entrada falla, las demás dan igual.

```mermaid
flowchart TD
    U([Tú]) -->|"1 · inicias sesión"| B["Entra ID"]
    A["La app<br/>cliente público"] -->|"2 · pide permiso<br/>con la huella PKCE"| B
    B -->|"3 · devuelve un resguardo"| A
    A -->|"4 · canjea el resguardo<br/>+ el secreto PKCE"| B
    B -->|"5 · emite el pase (JWT)"| A
    A -->|"6 · presenta el pase"| C["API · EcommerceApi"]
    C -->|"7 · responde 200 o 401"| A
```

El paso 4 es el que hace PKCE. Si alguien intercepta el resguardo del paso 3, no puede canjearlo porque no tiene el secreto.

## Estado

El módulo cubre dos piezas con madurez distinta y conviene no leerlas como una sola.

| Pieza | Qué es | Estado |
|---|---|---|
| Validación JWT en la API .NET ([`lab-api-local-azure`](https://github.com/lanuzalorenzo/lab-api-local-azure)) | Comprueba firma, `iss`, `aud`, `exp`, allowlist `RS256` y permisos exactos por endpoint | **Parcial**: validado en local con el pipeline real de `JwtBearer`; sin tenant real/JWKS y fuera de CI para este lote ([evidencia](../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md)); el script de evidencia sanitizada para token real queda preparado |
| [Práctica manual PKCE](practicas/01-pkce-manual/README.md), API Node local | Pide el pase a mano, paso a paso, con el tenant del laboratorio | **Validado** (2026-11-26): [evidencia](practicas/01-pkce-manual/evidencias/2026-11-26-01-pkce-manual/README.md) |

El código está y el procedimiento es reproducible. La reejecución con el tenant deja la prueba fechada; el registro del cliente público vive en el tenant del laboratorio y no se publica.

## Por dónde empezar

- [Conceptos](docs/01-conceptos.md): qué es un pase y por qué no se presta la contraseña.
- [Flujo OAuth 2.0 con PKCE](docs/02-flujo-oauth2-pkce.md): el paso a paso y los límites reales de PKCE.
- [Validación JWT y JWKS](docs/03-validacion-jwt-jwks.md): cómo comprueba la API el pase.
- [Práctica 01](practicas/01-pkce-manual/README.md): ejecución a mano, pruebas negativas y evidencia.
- [Runbook de JWT con token real](../11-hacking-etico-api/practicas/02-jwt-claims/runbook.md): validación fechada y evidencia sanitizada, preparada sin ejecutar con token real.

El código ejecutable está en [`lab/pkce`](lab/pkce/README.md) y las decisiones fechadas en la [bitácora](bitacora/). La [guía de lectura](../docs/guia-de-lectura.md) explica cómo se lee un módulo.

## Lo que no se ha podido probar

- La práctica de PKCE manual se reejecutó el 2026-11-26 con el tenant del laboratorio; la validación JWT de la API .NET sigue fuera de CI y pendiente de ejecutar con ese tenant, aunque la allowlist `RS256` y la matriz de permisos ya están validadas en local con el pipeline real de `JwtBearer`.
- El script de evidencia sanitizada está probado en local con un emisor RSA y un JWKS ficticios; la validación con un token real del tenant está pendiente y su runbook queda preparado.
- El laboratorio Node.js es local y HTTP, sin TLS ni pruebas de comportamiento; el job del laboratorio en el CI comprueba la carga, ejecuta la prueba local del script y audita las dependencias. Los controles de la API .NET que cubre la suite se validan en CI; la validación JWT no.

---

[Mapa de módulos](../README.md#módulos-y-estado) · [02 · Identity Security →](../02-identity-security/README.md)

[Glosario de términos](../docs/guia-de-lectura.md#4-glosario-mínimo)
