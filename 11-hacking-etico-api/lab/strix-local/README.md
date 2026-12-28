# Laboratorio — Strix en local con `llama3.1:8b` en una VM desechable

Strix es un agente de pentest automático que usa un modelo de lenguaje para decidir qué herramientas ejecutar contra un objetivo. Este laboratorio monta el mínimo para probarlo sin coste y sin salir del equipo: una VM desechable sin salida a Internet, la API sintética del módulo dentro de la VM, Ollama con `llama3.1:8b` en CPU y Strix en un entorno virtual.

> **Estado:** **Parcial** (2026-12-28). El aislamiento de la VM, la conectividad del sandbox con la API y el *tool calling* (capacidad del modelo para pedir que se ejecute una herramienta) de `llama3.1:8b` están validados en local. La ejecución completa de Strix no llegó a producir ninguna respuesta: el prompt inicial superó el contexto disponible y el primer evento del modelo no llegó antes del timeout de 120 s. No hay hallazgos ni PoC atribuibles a Strix.
>
> **Alcance:** [Alcance y autorización del laboratorio](../../docs/alcance-y-autorizacion.md).
>
> **Bitácora:** [2026-12-28 — Strix en local: ejecución y bloqueo](../../bitacora/2026-12-28-strix-local-ejecucion.md).
>
> **Artefactos:** [`artefactos/entorno.txt`](artefactos/entorno.txt), [`artefactos/toolcall.json`](artefactos/toolcall.json) y [`comandos.md`](comandos.md).

## Qué se validó

| Comprobación | Resultado | Dónde |
|---|---|---|
| VM VirtualBox desechable, sin salida a Internet | PASS: `curl https://example.com` falla desde el host de la VM y desde el sandbox; el artefacto registra el bloqueo sin separar fallo de resolución de fallo de ruta | [`artefactos/aislamiento.txt`](artefactos/aislamiento.txt) |
| Sandbox de Strix alcanza la API local | PASS: `GET /api/products` sin identidad devuelve `401` desde el sandbox; `curl https://example.com` también falla desde el sandbox | [`artefactos/aislamiento.txt`](artefactos/aislamiento.txt) |
| *Tool calling* de `llama3.1:8b` contra Ollama local | PASS: una petición directa con una herramienta `ping` devuelve `tool_calls` con `{"texto":"HOLA"}` en 12,03 s (167 tokens de entrada, 17 de salida), probada a las 17:30:32 UTC tras interrumpir Strix y antes de apagar la VM | [`artefactos/toolcall.json`](artefactos/toolcall.json) |
| Ejecución de Strix 1.8.1 contra la API | **Parcial / interrumpida**: 3 intentos de `/api/chat` con error antes del primer evento útil; sin turnos completados | [`artefactos/run.json`](artefactos/run.json), [`artefactos/strix.log`](artefactos/strix.log) |

Strix registró en su resumen `requests=0`, `input_tokens=0`, `output_tokens=0`, `cost=0.0` y `findings_filed=0`. La cobertura muestra `surfaces_reviewed=0` y `gaps=1`, con estado `interrupted`: no se puede presentar como escaneo terminado ni como cobertura OWASP verificada.

## Por qué se bloqueó

El prompt de sistema de Strix 1.8.1 con el modo `quick` midió **55 020 tokens** (107 103 caracteres, 45 herramientas y 6 habilidades cargadas). Ollama lo truncó a **16 386 tokens** (`truncating input prompt limit=16386 prompt=55020`) y aun así tardaba unos 39–48 s por cada 1 024 tokens en CPU (21–26 tokens/s de evaluación de prompt). Strix corta la espera con `stream_first_event_timeout` a los 120 s, antes de que el modelo complete ni el prompt truncado. Se necesitan al menos una de estas salidas: reducir el prompt/contexto de Strix, un modelo servido con más velocidad (GPU) o subir el timeout; ninguna se aplicó en esta ejecución.

## Cómo se monta

La máquina anfitriona prepara una VM VirtualBox desechable (Ubuntu 24.04 cloud, 12 vCPU, 16 GiB) y copia dentro el binario de Ollama, el modelo `llama3.1:8b`, la imagen sandbox de Strix y la imagen de la API. Las variables locales se sustituyen por marcadores en [`comandos.md`](comandos.md).

Dentro de la VM:

1. Ollama escucha solo en `127.0.0.1:11434` con el modelo `llama3.1:8b`.
2. La API sintética (`p06a-api:f0c7990`, con `P06A_TEST_AUTH=1`) escucha en `0.0.0.0:8080`; `host.docker.internal` se resuelve al host de la VM para el sandbox.
3. `iptables` bloquea toda salida salvo loopback y la red interna de Docker (rango privado por defecto `172.16.0.0/12`, RFC 1918; no es una IP interna concreta), y descarta el reenvío desde `docker0` hacia fuera.
4. Strix se ejecuta dentro de un entorno virtual con el lanzador [`lanzamiento.sh`](lanzamiento.sh), que apunta a la API local y limita la instrucción a `user-a`/`user-b`.

## Límites

- No es un pentest: no hay cliente, contrato ni sistemas de terceros. La única salida de red permitida es la API sintética local.
- La API de este intento es una imagen histórica vulnerable usada como banco; no se ha tocado `main` ni el laboratorio desplegado. El análisis de sus fallos ya está documentado en las prácticas del módulo.
- No hay cobertura OWASP ni PoC generados por Strix: los 0 hallazgos reflejan una ejecución que no llegó a razonar, no ausencia de vulnerabilidades.
- El coste fue 0 € porque el modelo corre en local; el consumo de cómputo fue real aunque Strix no contabilizara tokens.
- La VM, los medios temporales y las claves se retiraron al terminar; no quedan procesos ni ficheros de laboratorio en el equipo.

## Referencias

- [Strix](https://github.com/usestrix/strix) y su imagen sandbox `ghcr.io/usestrix/strix-sandbox:1.4.2`.
- [Ollama](https://ollama.com/) y [Llama 3.1](https://ollama.com/library/llama3.1).
- [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x00-header/).
