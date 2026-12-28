# Bitácora — Strix en local: ejecución real y bloqueo por contexto

Es como probar un coche en un circuito cerrado: la pista y la gasolinera funcionan, pero el navegador tarda tanto en arrancar que se agota el tiempo antes de salir. El 28/12 monté la sala aislada que faltaba el 25/12 y ejecuté Strix contra la API del módulo 11 con `llama3.1:8b`; el aislamiento y el *tool calling* (capacidad del modelo para pedir que se ejecute una herramienta) respondieron, pero el agente no llegó a completar ni su primera respuesta.

**In English.** It is like testing a car on a closed track: the track and fuel pump work, but the navigation system takes so long to boot that time runs out before leaving. On 28/12 I set up the isolated room that was missing on 25/12 and ran Strix against the module 11 API with `llama3.1:8b`; isolation and tool calling worked, but the agent did not complete even its first reply.

> **Estado:** **Parcial** (2026-12-28). Infraestructura aislada y *tool calling* de `llama3.1:8b` validados en local; ejecución de Strix 1.8.1 interrumpida sin turnos completados, 0 hallazgos, 0 tokens contabilizados y 0 € de coste. No se declara Validado.

## Qué hice, en orden

1. Descarté Docker rootless en el anfitrión (faltan `rootlesskit`, `slirp4netns` y `newuidmap`, y los *user namespaces* sin privilegios están restringidos). Como alternativa creé una VM VirtualBox desechable con Ubuntu 24.04, sin carpetas compartidas.
2. Dentro de la VM instalé Ollama 0.40.18 con `llama3.1:8b` (digest `46e0c10c039e`), la API histórica `p06a-api:f0c7990` en el puerto 8080 con autenticación de prueba y un pedido semilla `id=1` de `user-b`, y Strix 1.8.1 con la imagen sandbox `ghcr.io/usestrix/strix-sandbox:1.4.2`.
3. Bloqueé las salidas con `iptables`: solo loopback y red interna de Docker; `FORWARD` desde `docker0` rechazado. Comprobé que `curl https://example.com` falla tanto desde el host de la VM como desde el sandbox, y que el sandbox sí llega a `http://host.docker.internal:8080/api/products` y recibe `401` sin identidad.
4. A las 17:24:47 UTC lancé Strix con `-n`, `--max-turns 8`, `-m quick` y una instrucción que limitaba el objetivo a la API sintética, exigía PoC HTTP y pedía mapear solo hallazgos verificados a OWASP API Security Top 10 (2023).
5. A las 17:29:32 UTC envié `SIGINT` y cerré el run con estado `interrupted`.
6. Con Strix ya detenido y antes de apagar la VM, a las 17:30:32 UTC probé *tool calling* directo contra Ollama: una herramienta `ping` devolvió `{"texto":"HOLA"}` en 12,03 s con 167 tokens de prompt y 17 de salida.
7. A continuación apagué y eliminé la VM junto con los temporales.

## Hechos observados

| Hora UTC | Hecho |
|---|---|
| 17:24:47 | Strix resuelve `ollama/llama3.1:8b`, crea el sandbox y genera el prompt de sistema: 107 103 caracteres, 45 herramientas y 6 habilidades |
| 17:24:48 | Ollama registra `truncating input prompt limit=16386 prompt=55020`; el prompt real tiene 55 020 tokens y se recorta a 16 386 |
| 17:24:48–17:26:48 | El primer `/api/chat` procesa prompt a 21–26 tokens/s; a los 120 s Strix lo aborta con `stream_first_event_timeout` y Ollama devuelve `500` |
| 17:26:50–17:28:50 | Se repite el mismo patrón: truncado a 16 386 y segundo timeout de 120 s con `500` |
| 17:29:32 | Tercer intento cancelado por la interrupción del operador (`CancelledError`) |
| 17:29:32 | `run.json`: `status=interrupted`, `requests=0`, `input_tokens=0`, `output_tokens=0`, `cost=0.0` |
| 17:29:33 | `coverage.json`: `surfaces_reviewed=0`, `findings_filed=0`, `gaps=1`, `complete=false`; `findings.sarif` con 0 resultados y `executionSuccessful=false` |
| 17:30:32 | Prueba directa de *tool calling* con `ping`: `created_at` del artefacto `toolcall.json`, respuesta con `{"texto":"HOLA"}` antes de apagar la VM |

El prompt truncado de 16 386 tokens tampoco cabía en 120 s a 21–26 tokens/s: el procesamiento completo habría necesitado unos 10–13 minutos por turno, y los 55 020 tokens originales, más de 35. El límite de 16 386 tokens aplicado por Ollama coincide con el máximo por defecto del servidor, por debajo de los 32 768 configurados por variable de entorno.

## Decisión

No se declara Validado ni se presentan hallazgos, PoC ni cobertura OWASP de Strix: no hubo ninguna respuesta del modelo dentro de la ejecución y `coverage.json` refleja 0 superficies revisadas. El estado queda en **Parcial** porque el aislamiento, la conectividad y el *tool calling* sí se validaron (este último tras interrumpir Strix y antes de apagar la VM); falta que Strix complete un turno.

Para desbloquearlo hace falta una de estas tres cosas, que no se probaron en esta sesión: reducir el prompt/contexto que Strix envía al modelo, servir el modelo con más velocidad (GPU) o aumentar el timeout de primer evento por encima del tiempo de procesamiento. Hasta entonces, la ejecución no cabe en el presupuesto de 30 minutos ni en el límite de 100 000 tokens planificado el 25/12.

## Evidencia y retirada

- [Laboratorio](../lab/strix-local/README.md) y [comandos reproducibles](../lab/strix-local/comandos.md).
- Artefactos saneados: [`run.json`](../lab/strix-local/artefactos/run.json), [`coverage.json`](../lab/strix-local/artefactos/coverage.json), [`findings.sarif`](../lab/strix-local/artefactos/findings.sarif), [`strix.log`](../lab/strix-local/artefactos/strix.log), [`ollama-extracto.log`](../lab/strix-local/artefactos/ollama-extracto.log), [`aislamiento.txt`](../lab/strix-local/artefactos/aislamiento.txt), [`entorno.txt`](../lab/strix-local/artefactos/entorno.txt) y [`toolcall.json`](../lab/strix-local/artefactos/toolcall.json).
- La VM desechable, el disco, las claves SSH efímeras y los temporales se eliminaron al terminar. Los artefactos conservados sustituyen rutas locales por marcadores y no contienen secretos, identidades reales ni IPs internas concretas; sí incluyen el rango privado por defecto de Docker (`172.16.0.0/12`, RFC 1918) como configuración del aislamiento. El volcado de entorno y el aviso de SSH están en `entorno.txt`; `toolcall.json` contiene solo la respuesta JSON de Ollama.
