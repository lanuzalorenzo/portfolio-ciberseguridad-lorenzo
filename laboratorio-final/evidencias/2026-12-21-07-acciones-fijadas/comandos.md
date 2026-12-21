# Comandos — acciones fijadas a SHA

Ejecutados el 2026-12-21 desde el árbol de trabajo de `feat/acciones-fijadas` en [`lab-api-local-azure`](https://github.com/lanuzalorenzo/lab-api-local-azure). La salida se reproduce redactada; no hay credenciales ni datos personales.

## 1. Rojo, antes de fijar las referencias

```bash
python3 scripts/check-workflow-pins.py .github/workflows; echo "salida=$?"
```

```text
ERROR .github/workflows/container-publish.yml:28 actions/checkout@v7 (referencia mutable; fijar a SHA completo de 40 hex)
OK .github/workflows/container-publish.yml:32 lanuzalorenzo/core/actions/container-publish@v1.11 (etiqueta de versión propia (v1.11))
OK .github/workflows/container-publish.yml:58 anchore/sbom-action@dfcb83b97731532d72be422cbc51ee64adb6fd56 (SHA completo)
...
ERROR .github/workflows/devsecops-ci.yml:228 actions/dependency-review-action@v5 (referencia mutable; fijar a SHA completo de 40 hex)
ERROR .github/workflows/servicebus-emulator.yml:41 actions/checkout@v7 (referencia mutable; fijar a SHA completo de 40 hex)
...
Resumen: 27 referencias, 5 por SHA, 8 propias por etiqueta, 0 locales, 14 hallazgos
salida=1
```

Esta primera ejecución fue anterior a las autopruebas internas y al rechazo de sintaxis no soportada; las salidas posteriores ya incluyen `Autopruebas: OK`.

Las 14 referencias mutables eran `actions/checkout@v7` (diez usos), `actions/setup-dotnet@v6` (tres usos) y `actions/dependency-review-action@v5` (uno). Los commits que resolvieron las etiquetas se consultaron con `git ls-remote`:

```bash
git ls-remote https://github.com/actions/checkout refs/tags/v7
git ls-remote https://github.com/actions/setup-dotnet refs/tags/v6
git ls-remote https://github.com/actions/dependency-review-action refs/tags/v5.0.1
```

```text
3d3c42e5aac5ba805825da76410c181273ba90b1    refs/tags/v7
0f4a354dd5547a28c70b7853dbd95d5b67886e73    refs/tags/v6
bbc44d14a204704ccc493733616cd1e93a0321ec    refs/tags/v5.0.1
```

## 2. Verde, después de fijar las referencias

```bash
python3 scripts/check-workflow-pins.py .github/workflows --report /tmp/acciones-report.md; echo "salida=$?"
```

```text
Autopruebas: OK
Resumen: 27 referencias, 19 por SHA, 8 propias por etiqueta, 0 locales, 0 hallazgos
salida=0
```

El informe Markdown quedó copiado en [`artefactos/informe-acciones.md`](artefactos/informe-acciones.md), con una fila por referencia.

## 3. Pruebas negativas y de control

```bash
mkdir -p /tmp/acciones-fixture
printf 'jobs:\n  demo:\n    steps:\n      - uses: actions/checkout@v7\n' > /tmp/acciones-fixture/mutable.yml
printf 'jobs:\n  demo:\n    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\n' > /tmp/acciones-fixture/pinned.yml
printf 'jobs:\n  demo:\n    steps:\n      - { name: flujo, uses: actions/setup-dotnet@v6 }\n' > /tmp/acciones-fixture/flow-mutable.yml
printf 'jobs:\n  demo:\n    steps:\n      - "uses": actions/checkout@v7\n' > /tmp/acciones-fixture/quoted-uses.yml
printf 'jobs:\n  demo:\n    steps:\n      - uses:\n          actions/checkout@v7\n' > /tmp/acciones-fixture/nextline-uses.yml
printf 'jobs:\n  demo:\n    steps:\n      - uses: >-\n          actions/checkout@v7\n' > /tmp/acciones-fixture/block-uses.yml
printf 'jobs:\n  demo:\n    steps:\n      - uses: ./../fuera\n' > /tmp/acciones-fixture/escape.yml
printf 'jobs:\n  demo:\n    steps:\n      - uses: lanuzalorenzo/other/action@v1\n' > /tmp/acciones-fixture/other-owner.yml
printf 'jobs:\n  demo:\n    steps:\n      - run: echo '\''{"uses": "actions/checkout@v7"}'\''\n' > /tmp/acciones-fixture/run-json.yml
for f in mutable pinned flow-mutable quoted-uses nextline-uses block-uses escape other-owner run-json; do
  echo "=== $f ==="
  python3 scripts/check-workflow-pins.py "/tmp/acciones-fixture/$f.yml"
  echo "salida=$?"
done
python3 scripts/check-workflow-pins.py /tmp/no-existe; echo "inexistente_salida=$?"
printf 'jobs:\n  demo:\n    steps:\n      - uses: actions/checkout@aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa#foo\n' > /tmp/acciones-fixture/hash.yml
python3 scripts/check-workflow-pins.py /tmp/acciones-fixture/hash.yml; echo "hash_salida=$?"
```

```text
=== mutable ===
Autopruebas: OK
ERROR /tmp/acciones-fixture/mutable.yml:4 actions/checkout@v7 (referencia mutable; fijar a SHA completo de 40 hex)
Resumen: 1 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 1 hallazgos
salida=1
=== pinned ===
Autopruebas: OK
OK /tmp/acciones-fixture/pinned.yml:4 actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 (SHA completo)
Resumen: 1 referencias, 1 por SHA, 0 propias por etiqueta, 0 locales, 0 hallazgos
salida=0
=== flow-mutable ===
Autopruebas: OK
ERROR /tmp/acciones-fixture/flow-mutable.yml:4 actions/setup-dotnet@v6 (referencia mutable; fijar a SHA completo de 40 hex)
Resumen: 1 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 1 hallazgos
salida=1
=== quoted-uses ===
Autopruebas: OK
ERROR /tmp/acciones-fixture/quoted-uses.yml:4 actions/checkout@v7 (referencia mutable; fijar a SHA completo de 40 hex)
Resumen: 1 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 1 hallazgos
salida=1
=== nextline-uses ===
Autopruebas: OK
ERROR /tmp/acciones-fixture/nextline-uses.yml:4 - uses: (`uses` sin valor en línea o sintaxis no soportada; usar una línea `uses: accion@SHA`)
Resumen: 1 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 1 hallazgos
salida=1
=== block-uses ===
Autopruebas: OK
ERROR /tmp/acciones-fixture/block-uses.yml:4 - uses: >- (`uses` en bloque escalar no soportado; usar una línea `uses: accion@SHA`)
Resumen: 1 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 1 hallazgos
salida=1
=== escape ===
Autopruebas: OK
ERROR /tmp/acciones-fixture/escape.yml:4 ./../fuera (ruta local fuera del repositorio (`..`))
Resumen: 1 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 1 hallazgos
salida=1
=== other-owner ===
Autopruebas: OK
ERROR /tmp/acciones-fixture/other-owner.yml:4 lanuzalorenzo/other/action@v1 (referencia mutable; fijar a SHA completo de 40 hex)
Resumen: 1 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 1 hallazgos
salida=1
=== run-json ===
Autopruebas: OK
Resumen: 0 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 0 hallazgos
salida=0
error: no existe: /tmp/no-existe
Autopruebas: OK
inexistente_salida=2
Autopruebas: OK
ERROR /tmp/acciones-fixture/hash.yml:4 actions/checkout@aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa#foo (referencia mutable; fijar a SHA completo de 40 hex)
Resumen: 1 referencias, 0 por SHA, 0 propias por etiqueta, 0 locales, 1 hallazgos
hash_salida=1
```

## 4. Verificación del repositorio

Los once comandos de la sección §Verificación de [`AGENTS.md` de `lab-api-local-azure`](https://github.com/lanuzalorenzo/lab-api-local-azure/blob/56feec16c48b516cd890fa4e57b2dda47072be38/AGENTS.md) (versión de `main` con la PR #106) pasaron sobre el árbol de trabajo. Resumen de la salida (las cuatro llamadas a `bicep build` van agrupadas):

```text
dotnet restore EcommerceApi.sln: correcto
dotnet build: 0 advertencias, 0 errores
dotnet test: 112 pruebas superadas (53 unitarias, 7 de arquitectura, 13 de infraestructura y 39 de integración), 0 fallos
dotnet format --verify-no-changes: sin cambios
bicep build: las cuatro plantillas compiladas
check-infra-names.py: nombres válidos
check-workflow-pins.py: autopruebas OK, 0 hallazgos
gitleaks detect: 161 commits, no leaks found
```

## 5. Limpieza

```text
/tmp/acciones-fixture/ y /tmp/acciones-report.md eliminados al cerrar la ejecución
```

## 6. Ejecución en CI

El run [50852280641](https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641) del 2026-12-21 ejecutó el commit `f656e5f` de la [PR #106](https://github.com/lanuzalorenzo/lab-api-local-azure/pull/106):

```bash
gh run view 50852280641 --job 156952210641 --log | grep -E "Autopruebas|Resumen: 27"
```

```text
Autopruebas: OK
Resumen: 27 referencias, 19 por SHA, 8 propias por etiqueta, 0 locales, 0 hallazgos
```

```bash
gh pr checks 106 --required
```

```text
Compilación, formato y pruebas (.NET 10)	pass	1m6s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210641
Detección de secretos (historial completo)	pass	5s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952209977
Hardening y escaneo de contenedor	pass	1m9s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156953020960
Revisión de dependencias (solo PR)	pass	7s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210778
SAST (CodeQL)	pass	2m52s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210571
SCA (dependencias NuGet)	pass	1m2s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210436
Seguridad de infraestructura como código (Bicep)	pass	28s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210652
```

La salida completa de la PR confirma además que los workflows de imagen y emulador de Service Bus también terminaron en verde:

```bash
gh pr checks 106
```

```text
CodeQL	pass	4s	https://github.com/lanuzalorenzo/lab-api-local-azure/runs/156954152974
Compilación, formato y pruebas (.NET 10)	pass	1m6s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210641
Composición del publicador contra el emulador	pass	1m43s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280495/job/156952210322
Construir y publicar la imagen	pass	1m19s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280551/job/156952210187
Detección de secretos (historial completo)	pass	5s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952209977
Hardening y escaneo de contenedor	pass	1m9s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156953020960
SCA (dependencias NuGet)	pass	1m2s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210436
Fusionar parches y mejoras menores	skipping	0	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280490/job/156952313277
Publicar y consumir contra el emulador	pass	1m30s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280495/job/156952209733
Revisión de dependencias (solo PR)	pass	7s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210778
SAST (CodeQL)	pass	2m52s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210571
Trivy	pass	2s	https://github.com/lanuzalorenzo/lab-api-local-azure/runs/156952460755
Firmar y atestar el artefacto	skipping	0	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280551/job/156953181405
SBOM CycloneDX del artefacto	skipping	0	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280551/job/156953179829
Seguridad de infraestructura como código (Bicep)	pass	28s	https://github.com/lanuzalorenzo/lab-api-local-azure/actions/runs/50852280641/job/156952210652
```
