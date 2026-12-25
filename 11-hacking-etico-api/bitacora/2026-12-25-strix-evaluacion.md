# Bitácora — Strix en local: entorno y decisión

Es como preparar un simulacro de incendios en casa: solo se enciende si hay una sala aislada y la alarma responde. El 25/12 comprobé si el equipo reúne esas dos condiciones para probar Strix (un agente de pentest automático) en local, a coste cero y contra la API del módulo 11; hay con qué preparar la sala, pero la sala aislada todavía no existe y la alarma no se ha probado.

**In English.** It is like preparing a fire drill at home: it only goes ahead if there is an isolated room and the alarm responds. On 25/12 I checked whether the machine meets those two conditions to test Strix (an automated pentesting agent) locally, at zero cost and against the module 11 API; there is what is needed to prepare the room, but the isolated room does not exist yet and the alarm has not been tested.

> **Estado:** **Diseño** (2026-12-25). No se ha lanzado Strix ni ejecutado ataques; lo validaría probar *tool calling* (que el modelo invoque herramientas) con `llama3.1:8b` (modelo de lenguaje local) y preparar una VM desechable, y si falla cualquiera de las dos condiciones se descarta.

La decisión fue usar Strix solo en local, contra `EcommerceApi`, con `llama3.1:8b` y un tope de 100 000 tokens y 30 minutos por ejecución, a coste 0 €, y solo después de validar *tool calling* y con aislamiento en una VM desechable o en Docker rootless. Si falta el aislamiento o falla *tool calling*, se descarta. No he lanzado Strix ni ejecutado ataques, no he instalado nada y no presento ninguna prueba como validada.

## Qué se valoró

- Docker 29.1.3 está instalado y activo en modo rootful: el demonio usa el socket del sistema y no declara el perfil `rootless`. Docker rootless no está disponible: faltan `rootlesskit`, `slirp4netns` y `newuidmap`, y no hay socket de usuario para el demonio.
- VirtualBox 7.2.6 está instalado, con el módulo `vboxdrv` cargado, el servicio activo y tres VM preexistentes listables. La gestión funciona como usuario; no arranqué ninguna VM para no alterar ese entorno.
- Las VM existentes son de cursos y no son desechables, así que no sirven como banco para Strix. Crear una VM desechable no se hizo porque no entraba en esta comprobación.

## Por qué no se ejecuta todavía

No se confirma el supuesto de descarte por falta de aislamiento: Docker rootless no está, pero VirtualBox sí ofrece virtualización en local. Por eso no documento un descarte definitivo. La prueba queda a la espera de validar *tool calling* con `llama3.1:8b` y de preparar una VM desechable; si cualquiera de las dos cosas falla, se descartará y se dejará anotado.

## Qué no está medido y límites

- No se ha probado *tool calling* de `llama3.1:8b` con Strix, ni el consumo real de tokens, ni que la ejecución quepa en los 30 minutos.
- No se ha arrancado una VM ni comprobado el aislamiento de red de una VM nueva; tampoco se ha ejecutado Strix dentro de VirtualBox.
- No hay hallazgos ni evidencias nuevas de Strix: las pruebas del módulo siguen siendo las ya documentadas para la API, el agente con `qwen2.5:3b` y el resto de prácticas.
- VirtualBox y Docker rootful comparten el equipo anfitrión; no se usaron como aislamiento para ejecutar nada ofensivo.
