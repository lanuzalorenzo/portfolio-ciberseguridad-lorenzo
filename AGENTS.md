# Guía del repositorio

Portfolio público de documentación y laboratorios de ciberseguridad cloud (Azure, Entra ID, Defender, DevSecOps). Describe trabajo documentado, no producción. La arquitectura del lab final, los runbooks y el índice de evidencias viven aquí; el código y la IaC, en [lab-api-local-azure](https://github.com/lanuzalorenzo/lab-api-local-azure), que es el banco de pruebas, y en [comicteca](https://github.com/lanuzalorenzo/comicteca), la aplicación principal donde se aplican los controles ya probados.

Entrada pública: `docs/guia-de-lectura.md`. Este archivo es el contrato de trabajo y la referencia editorial de los repos públicos de la familia.

## Contrato editorial

- Español claro y directo, sin épica ni rótulos de registro («En fácil», «TL;DR», «En resumen»). Nombres oficiales de productos y controles.
- **Resumen en inglés:** tras la apertura, un párrafo `**In English.**` que la traduce fielmente. No añade afirmaciones, cifras ni estados que el texto español no tenga, y no se traduce el resto del documento.
- Estados: **Validado**, **Parcial**, **Runbook preparado**, **Diseño**, **Pendiente**. Un diseño o runbook sin ejecutar no es validación.
- Distingue ejecutado, observado, recomendado y planificado. No inventes evidencias; un hallazgo no es un PASS.
- Sin secretos, datos de terceros, IPs internas ni identificadores reales. Los datos profesionales propios van al perfil y al CV, no a este repositorio. Sin rutas locales del equipo (prefijos de directorio personal o `~`) ni menciones o enlaces a repositorios privados en archivos nuevos, modificados o commits nuevos; la exposición histórica se documenta y se sanea en el árbol actual, sin reescribir para ocultar errores. Explica con una analogía antes del detalle técnico.
- **Apertura llana:** el documento de más de 80 líneas abre con dos o tres frases que se entiendan sin ser del oficio —qué problema resuelve, con una comparación cotidiana— y después entra en el detalle. La analogía abre la puerta, no sustituye el rigor: si el lector técnico solo leyera ese párrafo, no debe salir con una idea falsa. Sin rótulos del tipo «En fácil» ni «Resumen».
- **Jerga en su primera aparición:** el término se conserva y se aclara entre paréntesis en una frase. Si no cabe, no se aclara a medias: se añade al glosario de `docs/guia-de-lectura.md`, que es el único.
- **La claridad no cambia lo que se afirma:** estados, cifras, comandos, tablas y evidencias se conservan; lo que suena seguro y no está probado se marca **Parcial** o **Pendiente**, no se reescribe para que suene mejor.
- **Se reescribe en tandas de cinco documentos**, con visto bueno antes de commitear, y no se tocan bloques de código, comandos ni tablas de datos.

## Reglas de trabajo

- Comprueba el árbol y los documentos relacionados antes de crear o enlazar; el estado actual del repo es la referencia.
- Conserva la organización y sigue el patrón del módulo cercano. No crees carpetas vacías, documentos de relleno ni reestructuraciones por uniformidad.
- No abras módulos nuevos hasta consolidar los existentes.
- Mantén el estado coherente entre la puerta del módulo, la guía de lectura, el índice y la web/perfil.
- **Definición de módulo cerrado:** 0 enlaces internos rotos (rutas y anclas relativas, con la acción compartida de [`core`](https://github.com/lanuzalorenzo/core)); estado coherente; sin duplicados página-informe; sin restos de plantilla; los checks del pipeline en verde (secretos, enlaces, laboratorio PKCE y documentación).
- `main` exige PR, los checks del pipeline y rama actualizada; solo el propietario fusiona, salvo las PRs de Dependabot de parche y minor, que fusiona el flujo automático si pasan los checks. La línea base pública se aplica sin excepción: Gitleaks sobre el historial completo, Dependabot con auto-merge de parche y minor, política de eventos para `pull_request_target`, permisos mínimos y `main` protegida.

## Estructura y formatos

- **Puerta del módulo** (`README.md`): 250–500 palabras; problema en prosa, piezas con estado, ejecutado frente a recomendado.
- **Práctica** (`practicas/<caso>/`): 240–310 palabras; problema, referencias (MCSB/CIS/NIST), tabla de hallazgos, 2–3 lecciones y enlaces. Sigue `plantillas/README-practica-template.md`.
- **Caso de estudio** (`casos/<caso>/`): 1.200–1.800 palabras; situación concreta, invariantes, mecanismos, modos de fallo, verificación con estado propio y lecciones. Enlaza la evidencia en el repositorio que la posee y no hereda el estado de un módulo.
- **Informe** (`informe.md`, junto a la práctica): solo catálogo, configuración, matriz o verificación; no repite la página.
- **Runbook** (`runbook.md` + `evidencias/`): solo prácticas reejecutables, con el contrato de abajo.
- **Bitácora** (`bitacora/`): solo hechos que no estén en página ni informe (decisión tomada y su resultado, fallo, fecha, limitación). Primera persona, fechas, paneles y mensajes de error tal cual. No es un registro paralelo de decisiones. Puede no existir; si extraña, la puerta lo explica en una frase. Sin epígrafes vacíos ni índices de tareas.
- **Docs del módulo** (`docs/`): conceptos y arquitectura compartidos. **Lab** (`lab/`): artefactos locales. **Lab final** (`laboratorio-final/`): arquitectura, plan de ejecución e índice de evidencias. **Plantillas** (`plantillas/`): índice y plantillas.

## Cómo se trabaja un módulo

Lee y cuenta → cuéntalo antes de tocarlo → inventaría (único, repetido o vacío) → propón qué queda, se fusiona o se retira y a qué estado pasa, confirmando borrados y cambios → aplica → verifica y cierra.

## Runbooks y evidencias

Responsabilidades: `README.md` (por qué, alcance, estado y enlaces), `runbook.md` (cómo), `evidencias/` (salidas reales fechadas y redactadas) y `bitacora/` (qué ocurrió).

Contrato mínimo del runbook: prerrequisitos y permisos; variables y nombres; comandos copiables; resultado esperado; evidencia a capturar; prueba negativa o de control; limpieza y restauración; coste y tiempo; limitaciones y lo no ejecutado.

Reglas: un comando no ejecutado se marca como tal; cada evidencia lleva fecha, runbook, entorno, resultado y enlaces; sin secretos, IPs internas, IDs reales, datos personales, rutas locales del equipo ni menciones a repositorios privados; los comandos usan rutas relativas al clon o variables. Un despliegue de laboratorio requiere autorización, suscripción de lab, presupuesto, grupo de recursos temporal, datos sintéticos y plan de limpieza.

## Guía de lectura

`docs/guia-de-lectura.md` es la puerta pública: rutas, glosario y criterios de verificación. El mapa de los doce módulos, con su estado, vive solo en la tabla del [README](README.md#módulos-y-estado); la guía la enlaza y no la repite. Mantenla alineada al cambiar estados, evidencias, orden o enlaces. No dupliques su contenido en la web ni en el perfil.

## Commits

Formato: `type(scope): imperative summary in English`. Tipos: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`. Scopes: código o módulo (`01-azure`, `02-identity`, …, `compliance`), `lab`, `deps`, `repo`. Asunto imperativo, conciso y en inglés. El título de la PR y el commit de squash siguen el mismo formato; Dependabot se normaliza a `chore(deps): bump ...`.
