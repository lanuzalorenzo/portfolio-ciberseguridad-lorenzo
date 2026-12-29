# Guía de lectura — cómo entender este portfolio

> **Para quién es:** para quien abre el repositorio por primera vez y no sabe por dónde empezar. No hace falta ser experto en ciberseguridad, pero ayuda entender qué es una API y qué es un token.
>
> **Qué vas a encontrar:** el orden recomendado, un glosario mínimo y el enlace al mapa de los doce módulos. La guía no sustituye a la documentación de cada módulo: la ordena.
>
> **Última revisión:** 2026-12-29. Ver [mantenimiento](#10-mantenimiento).

## 1. La idea en cinco líneas

Este portfolio no es una colección de herramientas. Es un **modelo de defensa en profundidad** aplicado a dos cargas con papeles distintos: la aplicación principal **Comicteca**, que recibe los controles compartidos cuando ya están probados, y el banco de pruebas **EcommerceApi**, donde se estrena y se mide cada control. En Comicteca están validados los controles por defecto y la validación de tokens va en verde en local y CI; su despliegue —infraestructura y red— quedó **Validado** el 28 de noviembre de 2026 y la sesión con Entra ID se probó contra el tenant real el 29 de noviembre. Quedan en **Diseño** los avisos de novedades, y el cliente Android, escrito en .NET MAUI para consumir la misma API y el mismo Entra ID, está en **Parcial**.

- El banco de pruebas EcommerceApi recorre identidad, código, red, entrega, detección y respuesta; la aplicación principal Comicteca aplica los controles ya probados.
- Cada módulo estudia una capa y declara qué está probado y qué no.
- El hilo conductor es siempre la misma pregunta: **¿qué control protege qué, y cómo lo demuestro?**
- El estado de cada control importa tanto como el control: no es lo mismo un diseño que una evidencia.
- El objetivo del portfolio es mostrar criterio técnico y trabajo real, no acumular documentación.

Si solo lees una frase, que sea esta: **cada módulo es una capa de la misma API, no un tema suelto.**

## 2. Qué no es este portfolio

- **No es un curso.** No enseña ciberseguridad desde cero; documenta trabajo técnico y su evidencia.
- **No es producción.** Los laboratorios son locales o de diseño; no hay recursos Azure del laboratorio desplegados.
- **No es un pentest de terceros.** Todo se limita a un laboratorio propio y a datos sintéticos.
- **No está todo validado.** Hay módulos validados, parciales, en diseño y pendientes. La [tabla de estado](../README.md#módulos-y-estado) lo dice.
- **No contiene secretos ni datos reales.** Los identificadores y credenciales están redactados.
- **No es una declaración de cumplimiento.** El trabajo se puede leer contra los marcos habituales de seguridad cloud —Microsoft Cloud Security Benchmark, NIS2, Esquema Nacional de Seguridad, controles CIS e ISO 27001, además del OWASP API Top 10—, pero no se publica un mapeo fino ni se reclama certificación. Si necesitas ese mapeo para un puesto o un encargo concreto, se prepara para ese marco.

## 3. Cómo se lee un módulo

Cada módulo sigue el mismo patrón, con las piezas que tenga: hay módulos sin prácticas ni runbook, y su `README.md` lo dice. No hace falta leerlo entero la primera vez:

| Parte | Pregunta que responde |
|---|---|
| `README.md` | ¿Por qué existe, qué alcance tiene y en qué estado está? |
| `docs/` | ¿Cómo funciona, explicado y con diagramas? |
| `practicas/` | ¿Qué se hizo y con qué controles? |
| `runbook.md` | ¿Cómo se reproduce, paso a paso? |
| `evidencias/` | ¿Qué se observó realmente? |
| `lab/` | ¿Con qué código se ejecuta? |
| `bitacora/` | ¿Qué se aprendió, qué falló y qué queda pendiente? |

**Orden para una primera lectura:** README → práctica → evidencia. En un módulo sin prácticas, el README es la página entera. El runbook y la bitácora se leen cuando quieres reproducir o entender las decisiones.

## 4. Glosario mínimo

| Término | En una línea |
|---|---|
| **API** | Contrato entre sistemas: un conjunto de endpoints para leer o modificar datos. |
| **Endpoint** | Una URL y un método HTTP (`GET /api/orders`, `POST /api/products`). |
| **APK** | Paquete instalable de Android: el cliente se distribuirá por este medio, sin Google Play. |
| **.NET MAUI** | Marco de .NET para aplicaciones multiplataforma; con él se ha escrito el cliente Android. |
| **Token** | Credencial que el cliente presenta para acceder a la API. |
| **SLO** | Objetivo de nivel de servicio: la latencia o disponibilidad que se promete medir y comparar. |
| **Jitter** | Espera aleatoria añadida a un reintento para que muchos clientes no vuelvan a la vez. |
| **CVSS** | Sistema común de puntuación de vulnerabilidades; el vector y la puntuación resumen impacto y explotabilidad. |
| **JWT** | Formato de token firmado: `header.payload.signature`. Está codificado, no cifrado. |
| **OAuth 2.0** | Marco de autorización para que una aplicación acceda a una API en nombre de un usuario. |
| **PKCE** | Extensión de OAuth para clientes públicos: ata el código de autorización a quien lo pidió. |
| **RBAC** | Permisos asignados por rol, no por usuario individual. |
| **NSG** | Cortafuegos de Azure por subred o tarjeta de red: filtra IP, puerto y protocolo. |
| **Private Endpoint** | Dirección privada para acceder a un servicio PaaS sin salir a Internet. |
| **SIEM** | Sistema que centraliza logs y permite detectar y correlacionar eventos. |
| **IaC** | Infraestructura como código: la red y los recursos se declaran en Bicep u otra plantilla. |
| **SAST / SCA** | Análisis estático del código / análisis de dependencias y vulnerabilidades. |
| **DAST** | Análisis dinámico de aplicaciones: probar la aplicación en ejecución con un escáner o como un usuario. |
| **BOLA / BFLA** | Fallos de autorización a nivel de objeto / de función: acceder a lo ajeno o a una operación privilegiada. |
| **IDOR** | Acceder a un objeto ajeno cambiando su identificador; en APIs se llama BOLA. |
| **APIM (API Management)** | Puerta de entrada gestionada para APIs: cuotas, claves, políticas y registro. |
| **Outbox** | Bandeja donde el aviso se guarda en la misma transacción que el dato, para no perderlo. |
| **Idempotencia** | Propiedad por la que repetir la misma operación no duplica su efecto. |
| **DLQ (*dead-letter queue*)** | Cola donde se apartan los mensajes que no se han podido procesar tras los reintentos. |
| **Claims** | Datos que viajan dentro del token: quién, para qué y hasta cuándo. |
| **JWKS** | Juego de claves públicas con el que se comprueba la firma de un token. |
| **STRIDE** | Seis familias de amenaza: suplantación, manipulación, repudio, fuga, denegación y elevación. |
| **DPoP / mTLS** | Formas de atar el token a un cliente concreto: clave por petición o certificado mutuo. |
| **Cold start** | Arranque en frío: latencia extra cuando una función lleva tiempo sin ejecutarse. |
| **Flex Consumption** | Plan de Azure Functions que escala a cero y permite red privada. |
| **p95** | Valor por debajo del cual cae el 95 % de las mediciones; mide la cola lenta, no la media. |
| **Ruleset** | Reglas de GitHub que protegen una rama; sustituyen a la protección clásica. |
| **Bypass** | Excepción que permite a una cuenta saltarse una regla del repositorio. |
| **Squash** | Fusión que convierte todos los commits del pull request en uno solo. |
| **`traceId`** | Identificador de una traza W3C: agrupa los registros de una misma petición para correlacionarlos en el log. |
| **`traceparent`** | Cabecera W3C que propaga el contexto de traza entre servicios; la API toma de ella el `traceId` cuando es válida. |
| **Tool calling** | Capacidad de un modelo de lenguaje para pedir que se ejecute una herramienta externa y recibir su resultado. |

## 5. Cuatro rutas de lectura

### Ruta 0 — 15 minutos: entender qué es esto

1. [`README.md`](../README.md) del portfolio.
2. Esta guía.
3. [Índice de evidencias](../laboratorio-final/evidencias/README.md).
4. Tabla de estados del README.

**Al terminar:** sabrás qué cargas se protegen, qué capas existen y qué está demostrado.

### Ruta 1 — 60–90 minutos: el hilo identidad + API

1. [Arquitectura de referencia](../laboratorio-final/arquitectura.md).
2. [Módulo 01 — OAuth 2.0, PKCE y JWT](../01-seguridad-azure/README.md): documentos 01, 02 y 03.
3. [Módulo 11 — Hacking ético de APIs](../11-hacking-etico-api/README.md): práctica 01 y sus evidencias [BOLA](../laboratorio-final/evidencias/2026-10-21-11-api-bola/README.md), [BFLA con rol](../laboratorio-final/evidencias/2026-12-23-11-api-bfla-roles/README.md), [JWT RS256 y permisos](../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md) y [auditoría de peticiones con identidad](../laboratorio-final/evidencias/2026-12-24-11-api-audit-identity/README.md), práctica 03 con sus evidencias [secuencial](../laboratorio-final/evidencias/2026-11-05-11-api-rate-limit/README.md), [de carga](../laboratorio-final/evidencias/2026-11-05-11-api-rate-limit-carga/README.md), [SLO local y `Retry-After`](../laboratorio-final/evidencias/2026-12-23-11-api-rate-limit-slo/README.md) y [límite de cuerpo en catálogo](../laboratorio-final/evidencias/2026-11-12-11-api-body-limit/README.md), [límites en pedidos](../laboratorio-final/evidencias/2026-12-23-11-api-orders-limits/README.md), el [baseline DAST](../laboratorio-final/evidencias/2026-11-08-11-api-dast/README.md), el [DAST autenticado](../laboratorio-final/evidencias/2026-12-23-11-api-dast-autenticado/README.md), el [laboratorio de inclusión de ficheros](../11-hacking-etico-api/lab/upload-progress-include/README.md), el [agente autónomo contra la API](../laboratorio-final/evidencias/2026-11-22-11-api-agente/README.md) y el [laboratorio Strix en VM aislada](../11-hacking-etico-api/lab/strix-local/README.md) (Parcial: aislamiento y *tool calling* validados; ejecución del 2026-12-29 con respuesta del modelo pero sin llamadas a herramienta, 82 982 tokens, 0 hallazgos, 0 PoC y 0 cobertura OWASP).
4. [Módulo 12 — Forense y respuesta](../12-forense-cloud-respuesta/README.md): el playbook, el runbook, su [acta de tabletop](../laboratorio-final/evidencias/2026-10-22-12-tabletop/README.md) y la [recolección local sintética con hash y custodia](../12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/README.md).

**Al terminar:** entenderás cómo se autentica una petición, cómo se autoriza por propietario y qué se puede demostrar con una prueba local.

### Ruta 2 — 3–4 horas: recorrido por capas

1. **AppSec e identidad:** módulos [01](../01-seguridad-azure/README.md) y [11](../11-hacking-etico-api/README.md).
2. **Entrega segura:** módulo [07](../07-devsecops/README.md).
3. **Red:** módulo [08](../08-seguridad-red-azure/README.md).
4. **Detección:** módulos [10](../10-elk-stack-security/README.md) y [09](../09-microsoft-sentinel/README.md).
5. **Respuesta:** módulo [12](../12-forense-cloud-respuesta/README.md).
6. **Cierre:** [laboratorio final](../laboratorio-final/README.md) y su [índice de evidencias](../laboratorio-final/evidencias/README.md).

**Al terminar:** tendrás el mapa completo y sabrás qué capas están validadas y cuáles son diseño.

### Ruta 3 — 20 minutos: revisión técnica o reclutamiento

1. README del portfolio.
2. Índice de evidencias.
3. Evidencia local de BOLA/BFLA y módulo 11.
4. Módulo 07: pipeline y controles de supply chain.
5. [Herramientas del laboratorio](../laboratorio-final/herramientas.md): qué se usa, por qué y qué se descartó.
6. Repositorio de la API: tests, CI y Bicep.

**Al terminar:** sabrás qué se ha ejecutado, qué se ha documentado y qué queda pendiente, sin leer los doce módulos.

## 6. Mapa de módulos

La tabla de los doce módulos —la pregunta que responde cada uno y su estado— vive en el [README del portfolio](../README.md#módulos-y-estado), no aquí. Una sola tabla, para que no haya dos versiones del mismo estado. Los enlaces de cada fila llevan al módulo.

## 7. Cómo verificar sin confiar en la narrativa

El portfolio distingue explícitamente entre **Diseño**, **Runbook preparado**, **Parcial**, **Validado** y **Pendiente**. Clasifica la evidencia de lo validado como **de ejecución**, **documental** o **verificable**. Para comprobarlo:

- [Índice de evidencias](../laboratorio-final/evidencias/README.md): qué se ejecutó, cuándo y con qué resultado.
- **Runbooks:** cada comando no ejecutado está marcado como tal; no se inventan salidas.
- **Tests y CI:** en el repositorio [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure).
- **Bicep:** la infraestructura está validada estáticamente y el despliegue de Comicteca se ejecutó y quedó **Validado** el 28 de noviembre de 2026; lo que no se ha desplegado se marca como tal.
- **Datos:** sintéticos, sin secretos ni identificadores reales.

Si una afirmación no apunta a una evidencia, trátala como hipótesis o diseño.

## 8. Preguntas para comprobar que lo has entendido

1. ¿Qué papeles tienen Comicteca y EcommerceApi, y por qué se prueba antes en una API?
2. ¿Dónde se valida un JWT y qué se comprueba?
3. ¿Por qué un acceso a un objeto ajeno devuelve `404` y no `403`?
4. ¿Qué diferencia hay entre **validado**, **parcial** y **diseño**?
5. Si un NSG permite SSH desde `0.0.0.0/0`, ¿qué harías y qué capturarías antes?

Si puedes responderlas sin mirar, ya tienes el hilo. Si no, vuelve a la Ruta 1.

## 9. Siguiente paso

- Si te interesa la **identidad**: empieza por el [módulo 01](../01-seguridad-azure/README.md).
- Si te interesa la **API**: ve al [módulo 11](../11-hacking-etico-api/README.md) y su evidencia.
- Si te interesa la **operación**: sigue por [detección](../09-microsoft-sentinel/README.md) y [respuesta](../12-forense-cloud-respuesta/README.md).
- Si te interesa **cómo se coordina el trabajo de varias sesiones de agente sobre los mismos repositorios**: lee el [caso de estudio](../casos/2026-11-coordinacion-sesiones/README.md).
- Si te interesa el **diseño de código**, la biblioteca técnica reúne una práctica sobre [patrones de diseño aplicados](https://github.com/lanuzalorenzo/biblioteca-tecnica/tree/main/contenido/patrones) con código y pruebas propios.
- Si quieres ver **qué está probado**: abre el [índice de evidencias](../laboratorio-final/evidencias/README.md).

## 10. Mantenimiento

- **Última revisión:** 2026-12-29.
- **Actualizar cuando:** cambie el estado de un módulo, se añada o retire una evidencia o un caso de estudio, cambie la estructura de módulos o enlaces, o se añada una ruta de lectura.
- **No actualizar por:** cambios internos que no afecten a lo que el lector necesita para orientarse.
- **Fuente única:** el mapa y los estados están en el README; esta guía es la referencia para leerlos, y la web y el perfil resumen y enlazan.
- **Checklist rápida:** enlaces locales, estados del README, fecha y rutas.

---

**Licencia:** el contenido se distribuye bajo licencia MIT. No acredita configuraciones de producción ni certificaciones.
