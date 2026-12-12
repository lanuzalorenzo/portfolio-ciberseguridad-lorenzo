# Bitácora — El sandbox de AiSOC: el embudo de investigación sin montar la pila

Un simulador de vuelo no certifica a un piloto, pero permite ver cómo se mueve el avión antes de alquilarlo. El sandbox de AiSOC hace eso con un SOC (centro de operaciones de seguridad) asistido por agentes: reproduce el recorrido de una alerta por cuatro etapas —detección, triaje, caza y respuesta— sin Docker, sin modelo de lenguaje y sin red. Sirve para entender el diseño; no demuestra que las detecciones funcionen.

**In English.** A flight simulator does not certify a pilot, but it shows how the aircraft moves before you rent it. AiSOC's sandbox does the same for an agent-assisted SOC: it replays one alert through four stages — detect, triage, hunt, respond — with no Docker, no language model and no network. It shows the design; it does not prove the detections work.

> **Estado:** **Diseño** (2026-12-12). La demo del sandbox se ejecutó; la pila de 16 servicios no se montó, así que la nota no asciende: lo validaría montar el stack y ejecutar un flujo con un modelo real.

- **Ámbito:** módulo 10, comparación con Vigil.

## Qué se ejecutó

Entorno: Ubuntu 26.04.1, Python 3.14.4, sin Docker para esta prueba. Se creó un entorno virtual en `$TMPDIR/aisoc` y se instaló el paquete desde PyPI:

```bash
uv venv $TMPDIR/aisoc/venv
uv pip install --python $TMPDIR/aisoc/venv/bin/python aisoc-sandbox
$TMPDIR/aisoc/venv/bin/aisoc-sandbox --version
$TMPDIR/aisoc/venv/bin/aisoc-sandbox scenarios
$TMPDIR/aisoc/venv/bin/aisoc-sandbox demo
```

Resultado: `aisoc-sandbox 0.1.0`, cinco escenarios incluidos (`aws-credential-exfil`, `github-token-theft`, `kubernetes-privesc`, `lateral-movement`, `phishing-payload`). La demo por defecto ejecutó el escenario `lateral-movement` (inicio de sesión Okta imposible: Nueva York y San Petersburgo con ocho minutos de diferencia, T1078 y T1078.004) en cuatro pasos y 0 ms medidos por la herramienta. El proceso completo tardó 0,09 s y usó 22,6 MB de memoria residente.

La salida es un *Investigation Ledger* (registro de investigación) con el mismo formato en cada paso: acción, razonamiento, campos de evidencia, llamadas que *haría* y decisión.

| Paso | Agente | Decisión registrada |
|---|---|---|
| 0 Detección | `DetectAgent` | Abre alerta de severidad alta; 2 eventos, técnicas T1078 y T1078.004 |
| 1 Triaje | `TriageAgent` | Confianza 83/100; tres casos relacionados en 30 días; riesgo por entidad |
| 2 Caza | `HuntAgent` | Pivota (salta de una entidad a las relacionadas) por usuario, dos IP y tenant; 24 h de búsqueda; ninguna entidad nueva |
| 3 Respuesta | `RespondAgent` | Cuatro acciones propuestas, incluida revocación de sesiones; espera aprobación humana (L1) |

## Qué enseña

- El orden del embudo y qué evidencia pasa de una etapa a la siguiente: entidades, técnicas MITRE, confianza y decisiones.
- Que la respuesta se propone, no se ejecuta: el paso final queda en `human_approval_required` y el nivel de madurez declarado es L1 (solo recomendaciones).
- El coste de entrada: un paquete de menos de 50 KB, sin dependencias de ejecución, que se instala y se ejecuta en segundos.
- El vocabulario que luego aparece en la pila real: *ledger* (registro de la investigación), *blast radius* (radio de impacto), *pivot* (salto de una entidad a las relacionadas) y *warm tier* (capa de datos de acceso menos frecuente que la caliente).

## Qué no hace

- **No razona con un modelo.** El «LLM» es `DeterministicReasoner`, una plantilla que devuelve textos fijos a partir de las técnicas del escenario. La latencia de 0 ms lo delata.
- **No ejecuta reglas ni consultas.** Cada herramienta aparece como `would-call` (`rules.match`, `lake.query`, `qdrant.semantic_search`): se describe la llamada, no se hace. Los valores como `rule_count: 800+` son decorativos.
- **No usa telemetría real ni red.** Los escenarios son cinco *fixtures* (datos de prueba) sintéticos; no se puede cargar una alerta propia salvo con `--file`, que sigue el mismo razonador determinista.
- **No es la pila de AiSOC.** Los 16 servicios (Postgres, Kafka, Redis, API, agentes, interfaz) no se levantaron; no hay evidencia de que el stack funcione en este equipo.

## Licencia y coste

El repositorio de AiSOC pasó a **AGPL-3.0** el 2026-11-29. El paquete publicado en PyPI es anterior: `aisoc-sandbox 0.1.0` se subió el 2026-10-05 y su metadata declara **MIT**. Esa diferencia hay que resolverla antes de reutilizar o redistribuir el paquete; la licencia del repositorio es la que gobierna el código actual.

Coste observado del sandbox: instalación de un paquete y menos de un segundo de ejecución. La pila completa declara un mínimo de 16 servicios, 8 GB de RAM y 20 GB de disco, más un proveedor de modelo; ese mínimo cabe en este equipo (30 GiB y 209 GB libres), así que el hardware no es el impedimento. La decisión de no montarla responde al alcance del módulo —una comparación, no un despliegue de 16 servicios— y a la ausencia de proveedor de modelo.

## Comparación con Vigil

| | Vigil | AiSOC |
|---|---|---|
| Licencia | Apache-2.0 | AGPL-3.0 (paquete de la demo: metadata MIT) |
| Qué aporta | Triaje e investigación sobre *findings* (hallazgos) de herramientas conectadas por MCP; 14 agentes | Pila SOC completa con detección, correlación y respuesta |
| Qué no hace | No ingiere telemetría cruda ni ejecuta reglas | La demo no razona ni consulta nada: simula |
| Coste de prueba | Docker, Postgres, Redis y un proveedor LLM | La demo, sin Docker; el stack, mínimo declarado de 8 GB de RAM |
| Papel en este módulo | Capa de triaje sobre el ELK ya montado | Referencia de arquitectura, no componente |

Vigil encaja como capa de triaje porque el módulo 10 ya tiene eventos normalizados y consultables; AiSOC se queda como referencia de cómo se organiza un SOC completo. Ninguno de los dos sustituye al SIEM.

## Límites y no ejecutado

- No se montaron los 16 servicios de AiSOC ni se ejecutó `pnpm aisoc:demo`; no hay evidencia de su comportamiento real en este equipo.
- No se probó con una alerta propia ni con un modelo local. La demo no admite otra cosa que sus fixtures o un fichero con el mismo esquema.
- No se revisó el código de la pila completa, solo el del paquete `aisoc_sandbox` (779 líneas) y su metadata.
- No se usó Docker para esta prueba; los contenedores de la demo no existen.

## Referencias

- Repositorio: [`beenuar/AiSOC`](https://github.com/beenuar/AiSOC), AGPL-3.0 desde el 2026-11-29.
- Paquete: [`aisoc-sandbox` en PyPI](https://pypi.org/project/aisoc-sandbox/), versión 0.1.0, subida el 2026-10-05.
- Documentación: [beenuar.github.io/AiSOC](https://beenuar.github.io/AiSOC/).
- Prueba relacionada: [Vigil con alertas de muestra](2026-12-12-vigil-triage.md).
