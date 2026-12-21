# Evidencia — Acciones de terceros fijadas a SHA en los workflows de EcommerceApi

> **Identificador:** `2026-12-21-07-acciones-fijadas`
>
> **Tipo:** ejecución (ruta A)
>
> **Resultado:** Validado (local y CI): 14 referencias mutables corregidas, auditoría sin hallazgos y paso en verde en el run 50852280641 (PR #106)
>
> **Runbook:** no aplica; es una auditoría y remediación de cadena de suministro.

Una acción de GitHub referenciada por etiqueta es como dejar la llave colgada de la puerta: parece cerrada, pero quien pueda cambiar la etiqueta entra con otra llave. Este trabajo fija las acciones de terceros a un commit concreto y añade una comprobación que falla si vuelve una etiqueta o rama mutable.

**In English.** A GitHub Action referenced by tag is like leaving the key hanging on the door: it looks locked, but whoever can move the tag gets in with another key. This work pins third-party actions to a specific commit and adds a check that fails if a mutable tag or branch comes back.

## 1. Contexto

- **Fecha:** 2026-12-21.
- **Responsable:** autor del repositorio.
- **Entorno local:** Ubuntu 26.04.1 LTS, Python 3.14.4, Git 2.53.0 y .NET SDK 10.0.404.
- **Repositorio:** [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure), rama `feat/acciones-fijadas` sobre `5a6da2e`; commit `f656e5f` en la [PR #106](https://github.com/lanuzalorenzo/lab-api-local-azure/pull/106), con ejecución de CI del 2026-12-21.
- **Alcance:** referencias `uses:` de `.github/workflows/*.yml`. Las acciones de terceros deben usar un SHA completo de 40 hex; las propias `lanuzalorenzo/core` pueden usar etiqueta de versión y las rutas locales no salen del repositorio.
- **Datos:** sin datos personales, credenciales ni secretos.

## 2. Comandos ejecutados

Antes de corregir las referencias:

```bash
python3 scripts/check-workflow-pins.py .github/workflows; echo "salida=$?"
```

```text
ERROR .github/workflows/container-publish.yml:28 actions/checkout@v7 (referencia mutable; fijar a SHA completo de 40 hex)
...
ERROR .github/workflows/devsecops-ci.yml:228 actions/dependency-review-action@v5 (referencia mutable; fijar a SHA completo de 40 hex)
...
Resumen: 27 referencias, 5 por SHA, 8 propias por etiqueta, 0 locales, 14 hallazgos
salida=1
```

Después de fijar las 14 referencias a los commits de `actions/checkout@v7`, `actions/setup-dotnet@v6` y `actions/dependency-review-action@v5.0.1`, y añadir el paso al job `build-and-test`:

```bash
python3 scripts/check-workflow-pins.py .github/workflows; echo "salida=$?"
```

```text
Resumen: 27 referencias, 19 por SHA, 8 propias por etiqueta, 0 locales, 0 hallazgos
salida=0
```

La salida resumida y las pruebas de los casos negativos están en [`comandos.md`](comandos.md); el informe completo por referencia está en [`artefactos/informe-acciones.md`](artefactos/informe-acciones.md).

## 3. Validación

| Prueba | Resultado esperado | Resultado observado | Veredicto |
|---|---|---|---|
| Auditoría inicial | Detectar referencias mutables | 14 hallazgos, salida 1 | Detección esperada |
| Auditoría tras la corrección | Sin hallazgos | 27 referencias, 0 hallazgos, salida 0 | PASS |
| Fixture con `actions/checkout@v7` | Salida 1 | 1 hallazgo, salida 1 | Detección esperada |
| Fixture con SHA de 40 hex | Salida 0 | 0 hallazgos, salida 0 | PASS |
| Ruta inexistente | Salida 2 | `error: no existe`, salida 2 | Error esperado |
| Mapa de flujo con `actions/setup-dotnet@v6` | Salida 1 | 1 hallazgo, salida 1 | Detección esperada |
| Clave `"uses"` citada con `actions/checkout@v7` | Salida 1 | 1 hallazgo, salida 1 | Detección esperada |
| `uses:` sin valor en línea | Salida 1 | 1 hallazgo por sintaxis no soportada, salida 1 | Detección esperada |
| Valor con `#` pegado al SHA (`actions/checkout@<40hex>#foo`) | Salida 1 | 1 hallazgo, salida 1 | Detección esperada |
| `uses` en bloque escalar | Salida 1 | 1 hallazgo por sintaxis no soportada, salida 1 | Detección esperada |
| Ruta local `./../fuera` | Salida 1 | 1 hallazgo, salida 1 | Detección esperada |
| Acción de otro repo bajo `lanuzalorenzo` | Salida 1 | 1 hallazgo, salida 1 | Detección esperada |
| `run` con JSON que contiene `"uses"` | Salida 0 | 0 referencias, 0 hallazgos, salida 0 | PASS (control) |
| Ejecución en CI (PR #106) | Siete checks obligatorios en verde | [run 50852280641](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641): siete checks `pass`; log del job `build-and-test` con `Autopruebas: OK` y 0 hallazgos | PASS |

Las pruebas negativas confirman que el detector falla cuando debe; no son un PASS de la auditoría. Las autopruebas internas del script se ejecutan en cada llamada y deben dar `Autopruebas: OK`.

En GitHub Actions, el [run 50852280641](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641) del 2026-12-21 ejecutó el paso nuevo en el job `build-and-test` sobre el commit `f656e5f`: registró `Autopruebas: OK` y `Resumen: 27 referencias, 19 por SHA, 8 propias por etiqueta, 0 locales, 0 hallazgos`. Los siete checks obligatorios de la [PR #106](https://github.com/lanuzalorenzo/lab-api-local-azure/pull/106) quedaron en verde, así como los workflows de imagen y emulador de Service Bus. Las salidas están en [`comandos.md`](comandos.md).

## 4. Artefactos

- [Comandos y salidas redactadas](comandos.md)
- [Informe Markdown generado por el script](artefactos/informe-acciones.md)
- Script `scripts/check-workflow-pins.py`, workflows fijados a SHA y documentos actualizados en `lab-api-local-azure`.

## 5. Limpieza

- **Recursos creados:** fixtures temporales en `/tmp/acciones-fixture/` y el informe `/tmp/acciones-report.md`.
- **Recursos eliminados:** fixtures y copia temporal retirados al cerrar la ejecución; el informe queda como artefacto de esta evidencia.
- **Verificación:** ejecución completa del repositorio en el árbol de trabajo, sin recursos cloud.

## 6. Coste

- **Estimado:** 0.
- **Real:** 0.

## 7. Conclusiones

La auditoría encontró 14 referencias mutables a acciones de terceros y las corrigió a commit fijo. El mismo script queda como paso del job de compilación, ya requerido por el ruleset, de modo que una etiqueta o rama mutable vuelve a tumbar la entrega sin añadir un octavo check. En local, el paso pasa con 0 hallazgos y las pruebas negativas devuelven 1 o 2 según el caso. En CI, el run [50852280641](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641) lo ejecutó dentro de `build-and-test` y los siete checks obligatorios de la [PR #106](https://github.com/lanuzalorenzo/lab-api-local-azure/pull/106) quedaron en verde.

## 8. Limitaciones y lo no ejecutado

- La PR #106 se fusionó con squash; la validación en CI cubre el run del paso en la PR ([50852280641](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641)) y los runs de `main` tras la fusión (CI [50853189544](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50853189544) e imagen [50853189534](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50853189534)). No se ha ejecutado ningún despliegue.
- La comprobación lee las líneas `uses:` (también con la clave entre comillas), los mapas de flujo y rechaza `uses` en bloque escalar o sin valor en línea; omite el contenido de `run` y de otros bloques escalares. No interpreta YAML completo ni verifica que el SHA exista o que corresponda a una etiqueta concreta.
- Las acciones propias de `lanuzalorenzo/core` siguen por etiqueta de versión, conforme a la convención de la plataforma; el dueño de esa etiqueta controla su contenido.
- Queda fuera la auditoría de imágenes base, secretos y dependencias NuGet, que ya cubren Trivy, Gitleaks y Dependabot.

## 10. Revisión de redacción

- [x] Sin secretos ni tokens.
- [x] Sin IPs internas ni nombres de máquinas.
- [x] Sin identificadores reales ni datos personales.
- [x] Sin capturas fuera de alcance.
- [x] Enlaces comprobados.
- [x] Lo no ejecutado está marcado como tal.
