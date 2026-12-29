# Laboratorio — Strix en local con `llama3.1:8b` en una VM desechable

Strix es un agente de pentest automático que usa un modelo de lenguaje para decidir qué herramientas ejecutar contra un objetivo. Este laboratorio monta el mínimo para probarlo sin coste y sin salir del equipo: una VM desechable sin salida a Internet, la API sintética del módulo dentro de la VM, Ollama con `llama3.1:8b` en el anfitrión y Strix en un entorno virtual.

> **Estado:** **Parcial** (2026-12-29). El aislamiento de la VM, la conectividad del sandbox con la API, el *tool calling* de `llama3.1:8b` y la ejecución de Strix 1.8.1 con respuesta del modelo están validados en local, dentro del tope de 30 min y 100 000 tokens por ejecución. Strix no llegó a emitir ninguna llamada a herramienta: el prompt de sistema (107 103 caracteres, 45 herramientas y 6 habilidades) se trunca a 16 386 tokens y el modelo devuelve texto en lugar de llamar a una herramienta; no hay hallazgos, PoC ni cobertura OWASP atribuibles a Strix.
>
> **Alcance:** [Alcance y autorización del laboratorio](../../docs/alcance-y-autorizacion.md).
>
> **Bitácora:** [2026-12-28 — primer bloqueo](../../bitacora/2026-12-28-strix-local-ejecucion.md) y [2026-12-29 — ejecución con GPU y truncado](../../bitacora/2026-12-29-strix-local-ejecucion.md).
>
> **Artefactos:** [`artefactos/entorno.txt`](artefactos/entorno.txt), [`artefactos/toolcall.json`](artefactos/toolcall.json), [`artefactos/2026-12-29/`](artefactos/2026-12-29/) y [`comandos.md`](comandos.md).

## Qué se validó

| Comprobación | Resultado | Dónde |
|---|---|---|
| VM VirtualBox desechable, sin salida a Internet | PASS (2026-12-28): `curl https://example.com` falla desde el host de la VM y desde el sandbox. La VM del 2026-12-29 se creó de nuevo con la excepción `10.0.2.2:11434` y no tiene volcado de aislamiento fechado en el lote, así que ese PASS no cubre la configuración del 29 | [`artefactos/aislamiento.txt`](artefactos/aislamiento.txt) |
| Sandbox de Strix alcanza la API local | PASS: `GET /api/products` sin identidad devuelve `401` desde el sandbox; `curl https://example.com` también falla desde el sandbox | [`artefactos/aislamiento.txt`](artefactos/aislamiento.txt) |
| *Tool calling* de `llama3.1:8b` contra Ollama local | PASS (2026-12-28): una petición directa con una herramienta `ping` devuelve `tool_calls` con `{"texto":"HOLA"}` (`prompt_eval_count=167`, `eval_count=17`) | [`artefactos/toolcall.json`](artefactos/toolcall.json) |
| Ejecución de Strix 1.8.1 contra la API (2026-12-28, CPU) | **Parcial / interrumpida**: 3 intentos de `/api/chat` con error antes del primer evento útil; sin turnos completados | `artefactos/run.json`, `artefactos/strix.log` |
| Ejecución de Strix 1.8.1 contra la API (2026-12-29, GPU, `llama3.1:8b`) | **Parcial**: 5 peticiones, 81 930 tokens de entrada, 1 052 de salida y 82 982 totales en 11 min 42 s; estado `failed` por ausencia de llamada a herramienta, 0 hallazgos y cobertura 0 | [`artefactos/2026-12-29/intento-litellm-fallido/`](artefactos/2026-12-29/intento-litellm-fallido/) |

La cobertura de OWASP API Security Top 10 (2023) queda registrada como **0 superficies revisadas** y `gaps=1` en `coverage.json`; `findings.sarif` tiene 0 resultados y `executionSuccessful=false`. No se puede presentar como escaneo terminado ni como cobertura OWASP verificada. El coste local es 0 €; el coste en tokens de las tres ejecuciones contabilizadas del 2026-12-29 suma 165 799 tokens (82 982 + 16 883 + 65 934), siempre por debajo de 100 000 por ejecución (la cuarta quedó interrumpida antes de contabilizar peticiones).

## Por qué se bloqueó (2026-12-29)

Strix 1.8.1 en modo `quick` construye un prompt de sistema de **107 103 caracteres** (45 herramientas y 6 habilidades, según `strix.log`), y las peticiones registran **16 386 tokens de entrada**: Ollama, con contexto 32 768, lo trunca a ese límite. El anfitrión usa una GPU RTX 3050 de 4 GiB ([volcado de entorno](artefactos/2026-12-29/entorno-anfitrion.txt)); con `LLM_PREFLIGHT_TIMEOUT=180` y `LLM_STREAM_FIRST_EVENT_TIMEOUT=600` el primer turno sí termina (526 tokens de salida en 6 min 4 s, según `duration_ms=363911`). Pero el modelo devuelve texto y código en vez de una llamada a herramienta; Strix fuerza cuatro continuaciones más y acaba en `failed` con 5 peticiones. Se probaron además las rutas `openai/` y `litellm/openai/` contra `/v1/chat/completions` sin forzar `tool_choice`: un intento se interrumpió con 16 883 tokens y otro acabó en `failed` con 65 934. Un cuarto intento con `STRIX_FORCE_REQUIRED_TOOL_CHOICE=true` y `LLM_EXTRA_BODY={"tool_choice":"required"}` se interrumpió a los ~3 min 24 s sin contabilizar peticiones. En todos los casos el prompt truncado siguió produciendo texto. Las configuraciones exactas y el mapeo de carpetas y logs de consola están en [`artefactos/2026-12-29/comandos-intentos.txt`](artefactos/2026-12-29/comandos-intentos.txt).

Se necesita una de estas salidas antes de repetir: reducir el prompt/contexto que Strix envía al modelo (menos herramientas o modo sin skills), un modelo servido con contexto suficiente (64k) y más VRAM, o un modelo que obedezca `tool_calls` con el prompt truncado. Ninguna se aplicó en esta ejecución.

## Cómo se monta

La máquina anfitriona prepara una VM VirtualBox desechable (Ubuntu 24.04 cloud, 12 vCPU, 16 GiB) y copia dentro las imágenes de la API y el sandbox de Strix. En esta ejecución Ollama se quedó en el anfitrión con GPU (`10.0.2.2:11434`) para evitar mover 4,6 GiB de modelo; la VM solo alcanza esa IP y el rango interno de Docker.

Dentro de la VM:

1. La API sintética (`p06a-api:f0c7990`, con `P06A_TEST_AUTH=1`) escucha en `0.0.0.0:8080`; `host.docker.internal` se resuelve al host de la VM para el sandbox.
2. `iptables` bloquea toda salida salvo loopback, `10.0.2.2:11434` y la red interna de Docker (rango privado por defecto `172.16.0.0/12`, RFC 1918; no es una IP interna concreta), y descarta el reenvío desde `docker0` hacia fuera.
3. Strix se ejecuta dentro de un entorno virtual con el lanzador [`lanzamiento.sh`](lanzamiento.sh), que apunta a la API local y limita la instrucción a `user-a`/`user-b`.

## Límites

- No es un pentest: no hay cliente, contrato ni sistemas de terceros. La única salida de red permitida es la API sintética local y el Ollama del anfitrión.
- La API de este intento es una imagen histórica vulnerable usada como banco; no se ha tocado `main` ni el laboratorio desplegado. El análisis de sus fallos ya está documentado en las prácticas del módulo.
- Los artefactos se sanean: sin claves efímeras, credenciales ni rutas locales del equipo; la VM y su disco se eliminan al terminar.
