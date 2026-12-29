# Alcance y autorización del laboratorio

> **Alcance:** documentado. Define las condiciones con las que se ejecutan las pruebas del módulo 11. No es una autorización para probar sistemas de terceros.
>
> **Última revisión:** 2026-12-28, para añadir la ejecución de Strix en una VM desechable aislada.

## Para qué existe este documento

Una prueba ofensiva se clasifica por quién autoriza, sobre qué activos y con qué límites, no por la herramienta que usa. Este documento fija esas tres cosas para el módulo 11: qué se prueba, qué queda fuera y qué se hace si algo se sale de lo previsto.

En el laboratorio no hay cliente ni contrato: el titular de los sistemas es el propio autor. Por eso la declaración de alcance sustituye a la carta de autorización y cumple la misma función: dejar por escrito, antes de ejecutar, dónde se puede llegar.

## Activos incluidos

| Activo | Qué se prueba | Dónde vive |
|---|---|---|
| `EcommerceApi` en ejecución local | Endpoints de pedidos y productos, validación de entrada, límites | `lab-api-local-azure` |
| Pruebas de integración | Identidades de test A y B, recursos cruzados y regresión | `tests/EcommerceApi.Tests/` |
| Configuración JWT | Validación de emisor, audiencia, firma y claims | Configuración de la API |
| Agente en contenedor | Peticiones HTTP a la API desde un contenedor sin salida, con identidades de test | Red Docker interna; evidencia `2026-11-22-11-api-agente` |
| Strix en VM desechable | Agente de pentest local con `llama3.1:8b` contra la API sintética, sin salida a Internet; ejecución fechada 2026-12-29 dentro de 30 min y 100 000 tokens por ejecución, con cobertura OWASP 0 y sin PoC por truncado del prompt | VM VirtualBox propia y desechable; [laboratorio](../lab/strix-local/README.md) |

## Fuera de alcance

- Cualquier sistema que no sea una instancia local arrancada desde el repositorio propio.
- Redes locales, corporativas o domésticas ajenas al laboratorio y cualquier equipo distinto de la instancia de prueba.
- Tenants, suscripciones, dominios, APIs y datos de terceros.
- Tokens, credenciales o datos de clientes reales.
- Denegación de servicio, persistencia, movimiento lateral y pruebas sobre personas.
- Un despliegue de Azure/APIM sin autorización explícita, presupuesto, grupo de recursos temporal y plan de limpieza.

El entorno se limita a la API levantada en local, con pruebas de integración (`WebApplicationFactory`) o en un contenedor conectado solo a una red interna sin salida. El módulo no prueba Azure, APIM, WAF ni una instancia compartida. Si una prueba necesitara Azure, se describe como pendiente hasta que exista un entorno autorizado.

## Condiciones de ejecución

| Condición | Regla del módulo |
|---|---|
| Origen | Máquina local del autor; sin salida hacia redes ajenas |
| Datos | Sintéticos, creados por las propias pruebas |
| Identidades | Dos identidades de test; nunca cuentas reales |
| Técnicas | Peticiones HTTP, análisis de configuración y lectura de código |
| Ritmo | El de la suite de pruebas; sin escaneo masivo ni fuzzing sostenido |
| Ventana | La de la sesión de trabajo, sin necesidad de franja horaria |
| Registro | Cada prueba documentada deja hipótesis, resultado observado y estado |
| Contenedor | Red interna sin puerta de enlace, sin credenciales y sin socket de Docker; el objetivo se sirve en local |
| Strix en VM | VM desechable propia sin carpetas compartidas; salida bloqueada por `iptables` salvo loopback y red interna de Docker; objetivo limitado a la API sintética local con identidades `user-a`/`user-b` |

Cualquier ampliación, como ejecutar contra Azure o añadir una técnica nueva, exige actualizar este documento y su fecha de revisión antes de actuar.

### Criterios de parada

- La API deja de responder o la suite entra en un estado que no se puede explicar.
- Aparece un dato que no es sintético o una credencial real.
- Una prueba empieza a afectar a un proceso o servicio fuera del repositorio.
- El comportamiento observado no coincide con el documentado y no hay forma de acotarlo.

Ante cualquiera de estos casos: detener la ejecución, anotar el estado, restaurar el entorno y revisar el alcance antes de continuar.

## Evidencias y retirada

- La evidencia se limita a salidas de test, configuración redactada y extractos de código. No se guardan tokens, cabeceras de autorización ni identificadores reales.
- Los pedidos y productos creados por las pruebas viven en el almacén en memoria y desaparecen al reiniciar la API; no se generan cuentas, ficheros ni tareas persistentes.
- Si una prueba necesitara crear un artefacto duradero, se registraría aquí y se retiraría al terminar.
- Los hallazgos se documentan aunque no se puedan remediar en el momento; el estado (`Validado`, `Parcial`, `Pendiente`) refleja lo ejecutado, no lo deseado.
- La VM desechable de Strix, su disco, las claves efectivas y los temporales se eliminan al terminar; solo se conservan artefactos saneados sin rutas locales ni secretos.

## Límites de esta declaración

- No cubre un pentest real: no hay cliente, contrato, reglas de enfrentamiento pactadas ni seguro de responsabilidad.
- No cubre un despliegue en Azure, ni APIM, ni WAF, ni un tenant con usuarios delegados.
- No convierte el módulo en una auditoría de cumplimiento: no hay certificación ni mapeo formal a marcos, solo prácticas y evidencia.
- El modelo de fases usado en el módulo es una herramienta de organización del trabajo, no una metodología certificada.

## Referencias

- [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x00-header/): criterio de clasificación de los hallazgos del módulo.
- [OWASP Web Security Testing Guide](https://owasp.org/www-project-web-security-testing-guide/): guía de pruebas de aplicación.
- [NIST SP 800-115](https://csrc.nist.gov/pubs/sp/800/115/final): planificación, descubrimiento, ataque e informe.
- [PTES](http://www.pentest-standard.org/): estructura de un proyecto de pruebas de penetración.
