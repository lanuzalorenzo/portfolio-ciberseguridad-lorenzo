<img src="assets/iconos/portfolio.svg" width="64" alt="Icono del portfolio de ciberseguridad">

# Lorenzo Lanuza | Portfolio de Ciberseguridad, DevSecOps y Arquitectura

Proteger un sistema es como asegurar una casa: no basta una cerradura, hacen falta puertas, rejas, alarma y alguien que sepa qué hacer si suena. Este portfolio aplica Security by Design, DevSecOps, Cloud Security y respuesta a incidentes sobre una misma familia de cargas —Comicteca, la aplicación principal, y EcommerceApi, su banco de pruebas— y recorre la **Defensa en Profundidad** capa a capa, separando lo probado de lo solo diseñado. Cada módulo responde a la misma pregunta: *¿qué control protege qué y cómo se demuestra?*

**In English.** Protecting a system is like securing a house: a lock is not enough —you need doors, bars, an alarm and someone who knows what to do when it goes off. This portfolio applies Security by Design, DevSecOps, Cloud Security and incident response to a single family of workloads —Comicteca, the main application, and EcommerceApi, its test bench— and walks through Defense-in-Depth layer by layer, separating what has been proven from what is only designed. Every module answers the same question: what does this control protect, and how is it demonstrated?

> Este repositorio describe laboratorios, código y documentación técnica. No representa despliegues de producción ni certificaciones. Cada práctica indica su estado: **Validado**, **Parcial**, **Runbook preparado**, **Diseño** o **Pendiente**. No se incluyen secretos, identificadores reales ni datos personales.

[![Portfolio CI](https://github.com/lanuzalorenzo/portfolio-ciberseguridad-lorenzo/actions/workflows/portfolio-ci.yml/badge.svg)](https://github.com/lanuzalorenzo/portfolio-ciberseguridad-lorenzo/actions/workflows/portfolio-ci.yml)

---

## Arquitectura de referencia

Hay dos cargas con papeles distintos. La principal es **Comicteca** (Blazor WebAssembly y API .NET 10, SQLite en local y Azure SQL en la instancia desplegada), versionada en [`comicteca`](https://github.com/lanuzalorenzo/comicteca): es la aplicación principal; los controles compartidos llegan aquí después de estar en verde en el banco de pruebas, y lo que nace aquí sube a la plataforma cuando se generaliza. Comprueba que los controles compartidos se replican fuera del laboratorio —CORS cerrado por defecto, cabeceras y CSP, límite por IP, ProblemDetails, endpoint de salud, Docker sin root, CodeQL y Trivy sobre las imágenes— y que la validación de tokens está **Validada** en local y CI. El despliegue de Comicteca está **Validado**: infraestructura y red del despliegue de Comicteca se desplegaron el 28 de noviembre de 2026, con la web publicada en Static Web Apps, la API sana y la base migrada. La sesión con Entra ID contra el tenant real se probó el 29 de noviembre de 2026 —altas con 201 y bajas con 204 desde la web publicada— y ese mismo día se restauró y comprobó la copia automática. Quedan en **Diseño** los avisos de novedades, y el cliente Android está en **Parcial**. El conjunto sigue en **Parcial** —por el Android y las novedades— y no se presenta como producto; su recuento real no se publica; el banco de pruebas sigue siendo donde se estrena lo generalizable.

Comicteca tiene un cliente Android en .NET MAUI: consume la misma API y el mismo Entra ID y se instala por APK desde su canal privado. Está en **Parcial**: el núcleo y sus pruebas pasan en Linux y el APK firmado se instaló y abrió en el emulador (Android 15) el 28 de noviembre de 2026, pero faltan el login con la cuenta real y la prueba en un móvil físico; el binario no se distribuye desde el repositorio.

El banco de pruebas es **EcommerceApi** (Web API .NET 10 con validación de tokens OAuth 2.0, DTOs, tests y pipeline DevSecOps), versionado en [`lab-api-local-azure`](https://github.com/lanuzalorenzo/lab-api-local-azure): ahí se estrena cada versión de los controles compartidos, el IaC y el diseño asíncrono, y de ahí salen las evidencias de los módulos.

Los controles transversales —CORS cerrado por defecto, validación JWT, cabeceras de seguridad, límite por IP, formato de error, HTTPS con HSTS y endpoint de salud— se extraen a paquetes NuGet en [`shared-dotnet`](https://github.com/lanuzalorenzo/shared-dotnet): los paquetes `0.1.0` están publicados en GitHub Packages y `EcommerceApi` y `Comicteca` los consumen desde el feed con permiso de solo lectura de paquetes.

![Defensa en profundidad: cinco capas, de la detección y respuesta en la parte superior a la arquitectura y AppSec en la base, con la validación ofensiva y el forense como ejes transversales](laboratorio-final/arquitectura-capas.svg)

---

## Módulos y estado

| # | Módulo | Pregunta que responde | Estado |
|---|---|---|---|
| 01 | [OAuth 2.0, PKCE y JWT](01-seguridad-azure/README.md) | ¿Cómo se autentica una API y se valida un token? | Parcial: validación JWT .NET en local con el pipeline real de `JwtBearer` (allowlist `RS256`, firma, emisor, audiencia, vigencia y matriz exacta de scopes/roles por endpoint), sin tenant real/JWKS y fuera de CI para este lote; PKCE manual validado (2026-11-26) |
| 02 | [Identity Security](02-identity-security/README.md) | ¿Cómo se protege la identidad y el acceso privilegiado? | Validado (documental); práctica 08 en local; PIM parcial |
| 03 | [Cloud Audits](03-cloud-audits/README.md) | ¿Cómo se audita la postura cloud? | Validado en laboratorio (documental) |
| 04 | [Defender for Cloud](04-defender-for-cloud/README.md) | ¿Cómo se detectan y priorizan riesgos cloud? | Validado en laboratorio (documental) |
| 05 | [Microsoft Defender Suite](05-defender-suite/README.md) | ¿Qué cubre cada producto de Defender y qué cuesta probarlo? | Diseño: mapa de los catorce productos; sin evidencia de ejecución |
| 06 | [Acceso privilegiado](06-identity-protection/README.md) | ¿Qué añaden Conditional Access y PIM cuando hay licencia P1/P2? | Diseño: tres controles descritos, sin ejecutar |
| 07 | [DevSecOps y gobernanza](07-devsecops/README.md) | ¿Cómo se integra seguridad en el pipeline? | Validado en CI; práctica 04 (permisos por job) parcial; OIDC con Azure y despliegue pendientes |
| 08 | [Seguridad de red en Azure](08-seguridad-red-azure/README.md) | ¿Cómo se segmenta y se aísla la carga? | Parcial: red desplegada y validada el 2026-11-26 y retirada el 2026-11-28; Private Endpoints y DNS en Diseño |
| 09 | [Microsoft Sentinel](09-microsoft-sentinel/README.md) | ¿Cómo se detecta con KQL y se automatiza? | Diseño: workspace y diagnósticos en IaC; Sentinel sin habilitar |
| 10 | [ELK Stack Security](10-elk-stack-security/README.md) | ¿Cómo se centralizan logs y se consultan? | Validado en local |
| 11 | [Hacking ético de APIs](11-hacking-etico-api/README.md) | ¿Cómo se prueban BOLA, BFLA y mass assignment? | Validado en local: BOLA; BFLA y matriz exacta de scopes/roles por endpoint (`catalog.read`, `catalog.write`, `orders.read`, `orders.write`, `mcp.read`), sin implicación, con allowlist `RS256` en el pipeline real de `JwtBearer` (token real/JWKS y CI de este lote pendientes); rate limit con SLO local medido el 2026-12-23 (120 req/min, `429` con `Retry-After` de 1–60 s y 0 `5xx` a 10 y 50 peticiones/s; sin calibrar en producción y CI de este lote pendiente); DAST autenticado baseline validado en local (escaneo activo, tenant real/JWKS y CI pendientes); límite de 16 KB validado en catálogo y pedidos; pedido inexistente `404`; auditoría con identidad validada en local y CI pendiente (sin SIEM ni almacén inmutable); agente autónomo con detección parcial; Strix en local **Parcial**: aislamiento y *tool calling* de `llama3.1:8b` validados, ejecución del 2026-12-29 con respuesta del modelo sin llamadas a herramienta, 0 hallazgos, 0 PoC y 0 cobertura OWASP |
| 12 | [Forense cloud y respuesta](12-forense-cloud-respuesta/README.md) | ¿Cómo se preserva evidencia y se responde? | Parcial: tabletop ejecutado (2026-10-22) y recolección local sintética con hash y custodia validada en local (2026-12-28); exportación real en Azure y KQL pendientes |

El orden de lectura, el glosario y los criterios de verificación están en la [guía de lectura](docs/guia-de-lectura.md).
**Criterio:** [Estados de validación](#estado-de-validación) — no se presenta un diseño como una validación.

---

## Qué leer primero

- **15 min:** [Guía de lectura](docs/guia-de-lectura.md) → [Índice de evidencias](laboratorio-final/evidencias/README.md) → tabla de estados arriba.
- **60–90 min (hilo identidad + API):** [Arquitectura](laboratorio-final/arquitectura.md) → [Módulo 01](01-seguridad-azure/README.md) → [Módulo 11](11-hacking-etico-api/README.md) + [evidencia BOLA](laboratorio-final/evidencias/2026-10-21-11-api-bola/README.md) → [Módulo 12](12-forense-cloud-respuesta/README.md) + [acta tabletop](laboratorio-final/evidencias/2026-10-22-12-tabletop/README.md).
- **Revisión técnica:** README → índice de evidencias → [módulo 11](11-hacking-etico-api/README.md) → [módulo 07](07-devsecops/README.md) → [Comicteca](https://github.com/lanuzalorenzo/comicteca) → [API reference](https://github.com/lanuzalorenzo/lab-api-local-azure).

---

## Laboratorio final

[Arquitectura](laboratorio-final/arquitectura.md) · [Plan de ejecución](laboratorio-final/plan-ejecucion.md) · [Herramientas](laboratorio-final/herramientas.md) · [Índice de evidencias](laboratorio-final/evidencias/README.md).

> Evidencias de ejecución y documentales, con fecha y resultado, en el [índice](laboratorio-final/evidencias/README.md). Fases Azure pendientes de autorización, presupuesto y resource group temporal; **no hay recursos Azure del laboratorio desplegados**.

---

## Estado de validación

| Estado | Significado |
|---|---|
| **Validado** | Ejecutado y con evidencia enlazada (de ejecución, documental o verificable). |
| **Parcial** | Implementado en código o configuración, pero sin ejecución completa o con brechas. |
| **Runbook preparado** | Pasos y comandos escritos, sin ejecutar. Se muestra como «Diseño · runbook listo». |
| **Diseño** | Arquitectura, procedimiento o IaC documentados; no desplegados. |
| **Pendiente** | Identificado y no iniciado. |

---

## Ecosistema

| Repositorio | Rol |
|---|---|
| **Portfolio** | Documentación, prácticas y narrativa (este repo) |
| **Aplicación principal** | Una aplicación de uso propio que recibe los controles ya probados —CORS, cabeceras y CSP, límite por IP, ProblemDetails, salud, Docker sin root, CodeQL y Trivy—, con la validación de tokens en verde en local y CI y la infraestructura desplegada el 28 de noviembre de 2026: web publicada en Static Web Apps, API sana y base migrada, con la sesión contra el tenant real probada el 29; su cliente Android en .NET MAUI, para la misma API y el mismo Entra ID con instalación por APK desde su canal privado, está en **Parcial** → [`comicteca`](https://github.com/lanuzalorenzo/comicteca) |
| **Banco de pruebas** | Código .NET, tests, CI y Bicep donde se estrena lo que después se aplica → [`lab-api-local-azure`](https://github.com/lanuzalorenzo/lab-api-local-azure) |
| **Aprendizaje en IA** | Guías de herramientas y agentes, experimentos medidos y criterios sobre qué datos salen de la red → [`lab-ia-aprendizaje`](https://github.com/lanuzalorenzo/lab-ia-aprendizaje) |
| **Automatización de CI** | Acciones y workflows compartidos: enlaces, anclas y compilación .NET → [`core`](https://github.com/lanuzalorenzo/core) |
| **Controles compartidos** | Paquetes NuGet con CORS, cabeceras, límite por IP, ProblemDetails y salud → [`shared-dotnet`](https://github.com/lanuzalorenzo/shared-dotnet) |
| **Plantillas de repositorio** | Esqueletos `dotnet new` con la línea base, CI y los controles compartidos → [`plantillas-dotnet`](https://github.com/lanuzalorenzo/plantillas-dotnet) |
| **Biblioteca técnica** | Apuntes propios y una práctica sobre patrones de diseño aplicados con código y pruebas → [`biblioteca-tecnica`](https://github.com/lanuzalorenzo/biblioteca-tecnica/tree/main/contenido/patrones) |
| **Perfil** | Trayectoria y stack → [`lanuzalorenzo`](https://github.com/lanuzalorenzo) |
| **Web** | Portfolio visual y contacto → [`lanuzalorenzo.github.io`](https://lanuzalorenzo.github.io) |

---

## Contacto y licencia

**Autor:** Lorenzo Lanuza Arellano — *Software Engineer & Architect \| .NET, DevSecOps & Cloud Security*  
**LinkedIn:** [linkedin.com/in/lanuzalorenzo](https://www.linkedin.com/in/lanuzalorenzo) · **GitHub:** [github.com/lanuzalorenzo](https://github.com/lanuzalorenzo) · **Email:** [lanuzalorenzo@gmail.com](mailto:lanuzalorenzo@gmail.com)

Material técnico y formativo. No acredita configuraciones de producción ni certificaciones. Distribuido bajo licencia [MIT](LICENSE).
