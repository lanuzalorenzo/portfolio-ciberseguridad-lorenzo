# Bitácora — Vigil con llama3.1:8b: triaje local de alertas de muestra

Un analista puede tener delante un buen manual de prioridades, pero si no entiende el idioma de las alertas no puede aplicarlo. Vigil hace de capa de triaje (clasificación previa de alertas) y delega en un modelo de lenguaje la lectura de cada hallazgo. Esta prueba comprueba si un modelo local de 8.000 millones de parámetros, ejecutado sin salir del equipo, completa ese circuito sobre las alertas sintéticas de muestra y qué fallos aparecen por el camino.

**In English.** An analyst may have a good prioritisation manual in front of them, but if they do not understand the language of the alerts they cannot apply it. Vigil acts as a triage layer (an initial classification of alerts) and delegates reading each finding to a language model. This test checks whether a local 8-billion-parameter model, running without leaving the machine, completes that loop over the synthetic sample alerts and what failures appear along the way.

> **Estado:** **Parcial** (2026-12-25). El circuito de triaje se ejecutó y persistió veredicto en las 8 alertas de muestra con `llama3.1:8b` local; hubo rechazos de formato, reintentos de citas (Vigil exige que las afirmaciones se apoyen en los campos mostrados de la alerta) y un timeout (tiempo de espera agotado) de red. No se validó la calidad del veredicto ni el flujo de investigación o respuesta.

- **Versión:** Vigil v1.3.0, Apache-2.0.
- **Ámbito:** módulo 10, sobre alertas sintéticas de muestra; sin conectar Elasticsearch ni datos reales.
- **Continuación de:** [Vigil sobre alertas de muestra: arranque real y triaje sin modelo](2026-12-12-vigil-triage.md).

## Entorno

Reutilicé la instancia local de Ollama del laboratorio, disponible en `127.0.0.1:11434` con `llama3.1:8b` ya descargado y visible en `/api/tags`; en la prueba del 2026-12-12 no había un modelo local instalado. No instalé software de sistema ni usé claves de pago. Levanté la pila de Vigil en un clon temporal con `DEV_MODE=true` y los puertos de API, consola y Bifrost ligados solo a `127.0.0.1` (6987, 6988 y 18080; este último por conflicto con el 8080 del equipo).

Conecté además Bifrost a la red puente local de Docker para alcanzar el contenedor de Ollama, que no publica su puerto en esa red. El proveedor sincronizado fue `bifrost-ollama`, con `default_model` `llama3.1:8b` e `is_default: true`. Asigné el componente `triage` a ese proveedor y modelo:

```bash
curl -sS -b cj.txt -X PUT http://127.0.0.1:6987/api/ai/config/triage \
  -H "X-CSRF-Token: $TOKEN" -H 'Content-Type: application/json' \
  -d '{"provider_id":"bifrost-ollama","model_id":"llama3.1:8b"}'
```

Para la corrida de medición usé un daemon (servicio en segundo plano) y un worker (proceso que consume la cola de trabajos) con la cola aislada en la base 1 de Redis, la misma base PostgreSQL de la API y estos ajustes: `LLM_MAX_CONCURRENT=1`, `DAEMON_AUTO_ENRICH=false`, `DAEMON_ENRICH_BACKFILL=false`, `DAEMON_AUTO_RESPONSE=false`, `DAEMON_PROBES_ENABLED=false` y `DAEMON_TRIAGE_TIMEOUT=1800`. Publiqué el aviso de triaje en el canal `vigil:daemon:triage` con los ocho identificadores `sample-*`.

## Resultado observado

Al terminar, las 8 alertas de muestra tenían un veredicto persistido en `ai_enrichment.ai_triage.result`. La consulta fue:

```bash
curl -sS 'http://127.0.0.1:6987/api/v1/findings?limit=100'
```

| Alerta | Veredicto | Gravedad | Acción | Confianza | Persistido (UTC) |
|---|---|---|---|---|---:|---|
| `sample-large-upload` | `suspicious` | `medium` | `investigate` | 0.8 | 22:04:33 |
| `sample-failed-logins` | `suspicious` | `medium` | `investigate` | 0.8 | 22:02:12 |
| `sample-vuln-scan` | `benign` | `low` | `dismiss` | 0.9 | 22:09:05 |
| `sample-backup-admin-share` | `benign` | `low` | `dismiss` | 0.9 | 22:08:06 |
| `sample-encoded-powershell` | `suspicious` | `high` | `investigate` | 0.8 | 22:05:57 |
| `sample-inbox-rule` | `suspicious` | `medium` | `investigate` | 0.8 | 22:11:07 |
| `sample-impossible-travel` | `undetermined` | `medium` | `investigate` | 0.8 | 22:01:11 |
| `sample-phish-click` | `benign` | `medium` | `dismiss` | 0.8 | 22:12:25 |

Los ocho resultados figuraban con `grounded: true` (respuesta anclada a las fuentes mostradas en la alerta). Las llamadas correctas al modelo tardaron entre 31 y 84 segundos, en CPU; observé el modelo al 100 % de CPU en Ollama. Para persistir las ocho alertas quedaron registradas **13 llamadas** de triaje en el registro de interacciones `llm_interaction_logs`: hubo respuestas rechazadas y repetidas, además de una primera alerta que quedó temporalmente sin veredicto tras un fallo de red y se completó en el reintento.

## Fallos y límites observados

- **Formato no siempre parseable.** En el primer intento de `sample-inbox-rule` vi que el modelo respondió con Markdown (`**VERDICT:** benign…`) y Vigil guardó el error literal `reply had no parseable verdict, action or severity`. Un reintento posterior, con respuesta en formato plano, sí se persistió.
- **Reintentos que cambian el veredicto.** El modelo no fue determinista entre llamadas. En `sample-encoded-powershell` la primera respuesta visible fue `VERDICT: malicious` (`high`) y el veredicto persistido tras el reintento fue `suspicious` (`high`). En `sample-phish-click`, la primera respuesta de la segunda tanda fue `suspicious` (`medium`) y el valor final persistido fue `benign` (`medium`, `dismiss`). Sin etiqueta de referencia no medí acierto; el caso de `sample-phish-click`, descrito como clic en una URL reportada como phishing, muestra que el circuito guarda la salida del modelo, no una validación independiente.
- **Timeout de red y límite del worker.** Tras reiniciar la pila, Bifrost devolvió `504` al no alcanzar el contenedor de Ollama hasta reconectar la red puente; el daemon registró `timed out after 181s` para `sample-phish-click`. En el código del worker leí un límite interno de 180 s por trabajo (`JOB_TIMEOUT`, `core/llm/gateway/gateway.py`) y en el registro vi un `TimeoutError` a los 180,03 s. Con la red corregida y el modelo caliente, la misma alerta se completó en 46 y 31 segundos.
- **Concurrencia.** Ollama atiende el modelo en serie. Leí en `env.example` que `LLM_MAX_CONCURRENT` vale 5 por defecto y lo fijé a 1 para evitar que varios trabajos esperasen en la cola HTTP; no medí el comportamiento con el valor por defecto.
- **Sin validación de investigación ni respuesta.** No probé el flujo `incident-response` con el modelo local ni aprobé acciones. La prueba comprueba la ejecución y la persistencia del triaje, no la exactitud de las decisiones ni la contención.
- **Datos sintéticos y autenticación desactivada.** Usé `DEV_MODE=true` en loopback (interfaz local) y las alertas de muestra del repositorio; no conecté el Elasticsearch del módulo ni usé datos reales. El coste de la prueba fue cero: solo Ollama local y contenedores temporales.

## Limpieza y referencias

Al terminar la medición detuve el daemon y el worker de la prueba y vacié la base 1 de Redis usada para la cola. Eliminé la pila temporal y sus volúmenes al cerrar la prueba; no toqué los contenedores del laboratorio ELK ni el resto de servicios del equipo.

- Repositorio: [`Vigil-SOC/vigil`](https://github.com/Vigil-SOC/vigil), versión v1.3.0, Apache-2.0.
- Documentación: [vigilsoc.org](https://vigilsoc.org/docs/).
- Prueba anterior sin modelo: [Vigil sobre alertas de muestra](2026-12-12-vigil-triage.md).
- Módulo relacionado: [ELK Stack Security](../README.md).
