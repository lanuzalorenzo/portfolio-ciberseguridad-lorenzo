# Bitácora — Strix en local con GPU: respuesta real y sin llamadas a herramienta

Es como poner el coche en una pista más rápida: el motor ya arranca y completa una vuelta, pero el copiloto no llega a tocar los mandos. El 2026-12-29 repetí la ejecución del 28/12 con Ollama y `llama3.1:8b` en el anfitrión con GPU y la VM aislada, añadí timeouts y probé rutas compatibles con OpenAI; Strix llegó a completar turnos del modelo, pero no emitió ninguna llamada a herramienta y acabó en `failed` antes de producir hallazgos o PoC.

**In English.** It is like putting the car on a faster track: the engine starts and completes a lap, but the co-driver never touches the controls. On 2026-12-29 I repeated the 28/12 run with Ollama and `llama3.1:8b` on the GPU host and the isolated VM, added timeouts and tried OpenAI-compatible routes; Strix completed model turns but never emitted a tool call and ended `failed` before producing findings or PoCs.

> **Estado:** **Parcial** (2026-12-29). Ejecución fechada con `llama3.1:8b`, 82 982 tokens en la ejecución principal (81 930 de entrada y 1 052 de salida), 11 min 42 s, coste 0 €; cobertura OWASP 0 superficies, `gaps=1`, 0 hallazgos y 0 PoC. Falta que Strix ejecute herramientas y produzca hallazgos verificables. No se declara Validado.

## Qué hice, en orden

1. Preparé de nuevo la VM desechable `lab-strix` con `p06a-api:f0c7990` y el sandbox `ghcr.io/usestrix/strix-sandbox:1.4.2`, y dejé Ollama con `llama3.1:8b` en el anfitrión con GPU, accesible en `10.0.2.2:11434`. La VM llevaba el bloqueo de salida por `iptables` con la excepción de `10.0.2.2:11434`; el volcado fechado de aislamiento y conectividad es del 2026-12-28 ([`aislamiento.txt`](../lab/strix-local/artefactos/aislamiento.txt)) y del 2026-12-29 no se guardó un volcado nuevo, así que la configuración exacta del 29 no queda verificada por artefacto en el lote. El entorno del anfitrión del 2026-12-29 queda en [`entorno-anfitrion.txt`](../lab/strix-local/artefactos/2026-12-29/entorno-anfitrion.txt).
2. En el lanzador añadí `LLM_PREFLIGHT_TIMEOUT=180`, `LITELLM_LOCAL_MODEL_COST_MAP=True`, `LLM_STREAM_FIRST_EVENT_TIMEOUT=600`, `LLM_STREAM_TOTAL_TIMEOUT=1800`, `LLM_STREAM_IDLE_TIMEOUT=300` y `--max-turns 5`, con `timeout 1800`.
3. Lancé Strix contra la API sintética con `-m quick` a las 13:29:31 UTC (el `run.json` registra el inicio a las 13:29:35.4). El prompt renderizado midió 107 103 caracteres (45 herramientas y 6 habilidades) y las peticiones llegaron con 16 386 tokens de entrada. El primer turno terminó a las 13:35:40 UTC con 526 tokens de salida y `duration_ms=363911`: el modelo devolvió un script Python en texto, sin `tool_calls`. Strix forzó cuatro continuaciones más; el agente quedó `failed` a las 13:41:15 UTC y el run cerró a las 13:41:17.6 UTC con 5 peticiones, 81 930 tokens de entrada, 1 052 de salida y 82 982 totales.
4. Probé después rutas compatibles OpenAI contra `/v1/chat/completions`: `openai/llama3.1:8b` sin forzar `tool_choice` se interrumpió con 1 petición y 16 883 tokens; `litellm/openai/llama3.1:8b` sin `LLM_EXTRA_BODY` acabó en `failed` con 4 peticiones y 65 934 tokens; y `litellm/openai/llama3.1:8b` con `STRIX_FORCE_REQUIRED_TOOL_CHOICE=true` y `LLM_EXTRA_BODY={"tool_choice":"required"}` se interrumpió a los ~3 min 24 s sin contabilizar peticiones. Las configuraciones están en [`comandos-intentos.txt`](../lab/strix-local/artefactos/2026-12-29/comandos-intentos.txt). La prueba directa de *tool calling* con Ollama del 2026-12-28 sí devolvió `tool_calls` (`ping`, `{"texto":"HOLA"}`), fuera de Strix.
5. Recogí los artefactos saneados y eliminé la VM, su disco, las imágenes y el modelo temporal al terminar; después retiré también los temporales del anfitrión.

## Hechos observados

| Hora UTC | Hecho |
|---|---|
| 13:29:31 | Lanzamiento del proceso de Strix con `ollama/llama3.1:8b`, `LLM_PREFLIGHT_TIMEOUT=180` y `--max-turns 5`; `run.json` marca `start_time=13:29:35.4` |
| 13:29:36 | `strix.log`: `render_system_prompt` con `prompt_len=107103`, 45 herramientas y 6 habilidades; las peticiones registran `in=16386` |
| 13:35:40 | Primer turno completo: `finish=stop`, 16 386 tokens de entrada, 526 de salida, `duration_ms=363911` (6 min 4 s); sin `tool_calls`; Strix fuerza continuación 1/5 |
| 13:38:41 | Continuación 2/5 con 229 tokens de salida (`out=229`) |
| 13:39:25 | Continuación 3/5 con 85 tokens de salida (`out=85`) |
| 13:40:21 | Continuación 4/5 con 109 tokens de salida (`out=109`) |
| 13:41:15 | Continuación 5/5 con 103 tokens de salida (`out=103`); agente `failed` sin llamada a herramienta; el run cierra a las 13:41:17.6 |
| 13:41:55–13:46:09 | Intento con ruta `openai/llama3.1:8b` sin forzar: interrumpido con 1 petición y 16 883 tokens (`out=497`) |
| 13:46:26–13:49:45 | Intento `litellm/openai/llama3.1:8b` sin `tool_choice` en extra body: 4 peticiones, 65 544 de entrada, 390 de salida y 65 934 totales; `failed` |
| 13:50:51–13:54:15 | Intento `litellm/openai/llama3.1:8b` con `LLM_EXTRA_BODY={"tool_choice":"required"}`: interrumpido antes de contabilizar peticiones (0 tokens) |

La cobertura queda en `surfaces_reviewed=0`, `findings_filed=0`, `gaps=1`, `complete=false`; `findings.sarif` con 0 resultados y `executionSuccessful=false`. El `run.json` de la ejecución principal registra `status=failed`, `requests=5`, `input_tokens=81930`, `output_tokens=1052`, `total_tokens=82982` y `cost=0.0`.

## Decisión

P-58 se documenta con la ejecución fechada, el coste en tokens y la cobertura OWASP observada (0 superficies revisadas), sin PoC porque no hubo ninguna llamada a herramienta. El estado del laboratorio sigue en **Parcial**: el aislamiento, la conectividad, el *tool calling* directo y la respuesta del modelo dentro de Strix están validados; falta que Strix ejecute herramientas y produzca hallazgos verificables. No se inventan hallazgos ni cobertura.

Para desbloquearlo hace falta reducir el prompt/contexto que Strix envía al modelo, servir el modelo con más contexto y VRAM, o usar un modelo que respete `tool_calls` con el prompt truncado. Las tres quedan como trabajo siguiente; esta ejecución no supera los topes de 30 min ni de 100 000 tokens por ejecución.

## Evidencia y retirada

- Artefactos de la ejecución principal: [`artefactos/2026-12-29/intento-litellm-fallido/`](../lab/strix-local/artefactos/2026-12-29/intento-litellm-fallido/).
- Intentos con ruta OpenAI: [`intento-openai-sin-forzar/`](../lab/strix-local/artefactos/2026-12-29/intento-openai-sin-forzar/), [`intento-litellm-openai-sin-toolchoice/`](../lab/strix-local/artefactos/2026-12-29/intento-litellm-openai-sin-toolchoice/) e [`intento-extra-body-interrumpido/`](../lab/strix-local/artefactos/2026-12-29/intento-extra-body-interrumpido/).
- Configuraciones y entorno: [`comandos-intentos.txt`](../lab/strix-local/artefactos/2026-12-29/comandos-intentos.txt) y [`entorno-anfitrion.txt`](../lab/strix-local/artefactos/2026-12-29/entorno-anfitrion.txt).
- La VM desechable, su disco, las imágenes, la clave efímera y los modelos temporales se retiran al cerrar la sesión; solo quedan estos artefactos saneados sin rutas locales del equipo ni secretos.
