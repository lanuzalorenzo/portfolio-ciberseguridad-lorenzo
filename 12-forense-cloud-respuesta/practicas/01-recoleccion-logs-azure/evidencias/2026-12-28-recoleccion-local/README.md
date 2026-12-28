# Evidencia — 12 Forense cloud / Recolección local con hash y cadena de custodia

> **Identificador:** `2026-12-28-12-recoleccion-local`
>
> **Tipo:** ejecución (ruta A)
>
> **Resultado:** Validado en local: recolección de 4 artefactos sintéticos, SHA-256 por archivo y cadena de custodia fechada; la exportación real de Azure Activity Log y las consultas KQL siguen pendientes
>
> **Runbook:** [01 — Recolección de Activity Log](../../runbook.md)
>
> **Práctica relacionada:** [01 — Recolección y preservación de evidencia](../../README.md)

Guardar una prueba forense es como precintar una caja antes de que pase por varias manos: se fotografía lo que hay dentro, se anota quién la sella y se comprueba el precinto cada vez que cambia de sitio. Aquí se hizo en local y sin coste con cuatro archivos sintéticos: se copiaron a una carpeta local con permisos restringidos, se calculó su SHA-256 y se redactó la cadena de custodia con fecha, analista y transferencia. No demuestra una exportación real de Azure; demuestra que el procedimiento de copia, huella y custodia funciona antes de la ventana cloud.

**In English.** Keeping forensic evidence is like sealing a box before it passes through several hands: you photograph what is inside, note who seals it and check the seal every time it moves. Here it was done locally at no cost with four synthetic files: they were copied to a local folder with restricted permissions, their SHA-256 was computed and the chain of custody was written with date, analyst and transfer. It does not prove a real Azure export; it proves that the copy, hash and custody procedure works before the cloud window.

## 1. Contexto

- **Fecha de ejecución:** 2026-12-28.
- **Responsable:** Lorenzo Lanuza.
- **Entorno:** Ubuntu 26.04.1 LTS; `bash` y GNU coreutils `sha256sum`, todo local, sin Azure y sin red.
- **Alcance:** recolectar la muestra sintética (Activity Log, auditoría de Key Vault, accesos HTTP y estado del host), copiarla a un destino local con permisos restringidos, generar el manifiesto SHA-256, verificar la integridad, detectar alteraciones y dejar la cadena de custodia completada.
- **Datos:** sintéticos; cuentas `@example.test`, suscripción `11111111-1111-1111-1111-111111111111`, IPs de documentación `192.0.2.x`, `198.51.100.x` y `203.0.113.x`, host ficticio `vm-lab-api-01` y usuario sintético `operador-lab`. Sin datos reales ni secretos.
- **Autorización:** laboratorio local sin recursos cloud, sin coste y sin datos reales.
- **Coste:** 0 €.

## 2. Enfoque y comandos ejecutados

La muestra parte de `12-forense-cloud-respuesta/lab/recoleccion-local/muestra/`. El script `recolectar-local.sh` rechaza enlaces simbólicos, archivos especiales, destinos con contenido y orígenes y destinos que se contienen uno al otro, copia los archivos con permisos locales restringidos (`0700` directorios, `0600` archivos; Git no los conserva al publicar), escribe `manifiesto.sha256`, verifica con `sha256sum --check --strict` y genera `custodia.md`. La evidencia se generó con la v1.0; la v1.1 actual añade el rechazo de origen y destino solapados, comprobado con las pruebas negativas del apartado 8 de [comandos.md](comandos.md). La carpeta publicada es una copia sintética publicada; no es un control de acceso ni una ubicación restringida en el repositorio. La herramienta y el detalle de cada comando están en [comandos.md](comandos.md).

```bash
./12-forense-cloud-respuesta/lab/recoleccion-local/recolectar-local.sh \
  --caso INC-2026-012-LOCAL \
  --origen 12-forense-cloud-respuesta/lab/recoleccion-local/muestra \
  --destino 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia \
  --analista "Lorenzo Lanuza" \
  --fuente "Datos sintéticos locales de la muestra del laboratorio (Activity Log, Key Vault, HTTP y host)"

./12-forense-cloud-respuesta/lab/recoleccion-local/verificar-custodia.sh \
  --destino 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia

(cd 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia \
  && sha256sum -c manifiesto.sha256)
```

Salida observada de la recolección:

```text
Recolección local completada (sin Azure ni red).
Destino: 12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/artefactos/custodia
Archivos: 4 (3549 bytes)
SHA-256 manifiesto: e2f2e5cfb2c1db47bd9cc029b6d1e394ebd83337e071c49ff81b30f0a3697341
Verificación: OK (sha256sum -c)
```

## 3. Validación

| Prueba | Método | Resultado esperado | Resultado observado | Veredicto |
|---|---|---|---|---|
| Positiva: hashes | `verificar-custodia.sh --destino …` y `sha256sum -c manifiesto.sha256` | 4 archivos `OK` | `OK: 4 archivos verificados con SHA-256; sin archivos añadidos`; los 4 `OK` | PASS |
| Negativa: archivo alterado | Añadir un byte a una copia en `/tmp` y verificar | `FAIL` y código distinto de 0 | `evidencia/http-accesos.log: FAILED`; `FAIL: una o más huellas SHA-256 no coinciden`; código 1 | PASS |
| Negativa: archivo añadido | Añadir `evidencia/no-listado.txt` a una copia y verificar | `FAIL` y código distinto de 0 | `FAIL: hay archivos en evidencia/ que no están en el manifiesto o faltan listados`; código 1 | PASS |
| Control: destino ocupado | Repetir la recolección sobre la misma carpeta | Se detiene sin sobrescribir | `Error: el destino no está vacío`; código 1; manifiesto intacto | PASS |
| Prueba real en Azure | Exportar Activity Log con `exportar-activity-log.sh` | `actividad.json`, hash y custodia | No ejecutado; requiere suscripción y ventana Azure | Pendiente |

## 4. Artefactos e integridad

La copia custodiada y su cadena de custodia están en [`artefactos/custodia/`](artefactos/custodia/custodia.md):

| Archivo | Bytes | SHA-256 |
|---|---:|---|
| `evidencia/activity-log.json` | 1841 | `179d74cb6f87077bbc9853660744c56f71b330f37a83cef9bbb03338cc4feffe` |
| `evidencia/host-procesos.txt` | 540 | `d5a79e81b5eacbccd6ea6add8d5698c8bb6c8078c671f350705773c660387c94` |
| `evidencia/http-accesos.log` | 417 | `849b60a5fcb6d4bc1dd942f80bec99175fdd4458ba28d70c501308220b0760e2` |
| `evidencia/keyvault-audit.json` | 751 | `4339c5780343b7629da1b00aabe9f5d459ae3548d5da4c657fe127045be48a3a` |

- [Cadena de custodia](artefactos/custodia/custodia.md): caso `INC-2026-012-LOCAL`, analista, fecha UTC, huellas, transferencia local y cierre; la verificación posterior con `verificar-custodia.sh` y el cierre se completaron a mano al publicar (documentado en [comandos.md](comandos.md)).
- [Manifiesto SHA-256](artefactos/custodia/manifiesto.sha256): verificación con `cd artefactos/custodia && sha256sum -c manifiesto.sha256`.
- Salidas observadas: [`recoleccion.txt`](artefactos/recoleccion.txt), [`verificacion.txt`](artefactos/verificacion.txt), [`sha256sum-check.txt`](artefactos/sha256sum-check.txt), [`prueba-negativa-alterado.txt`](artefactos/prueba-negativa-alterado.txt), [`prueba-negativa-extra.txt`](artefactos/prueba-negativa-extra.txt) y [`prueba-control-destino-ocupado.txt`](artefactos/prueba-control-destino-ocupado.txt).

## 5. Limpieza

- **Recursos creados:** solo archivos locales de la evidencia y copias temporales en `/tmp` para las pruebas negativas.
- **Recursos eliminados:** las copias temporales de las pruebas se borraron al terminar.
- **Verificación:** `git status` dentro del worktree muestra solo los archivos previstos; no hay recursos cloud ni procesos en marcha.
- **Coste real:** 0 €.

## 6. Conclusiones

El procedimiento local de recolección, hash SHA-256 y cadena de custodia se ejecutó de principio a fin con datos sintéticos y sin Azure. Las pruebas negativas confirman que una modificación o un archivo añadido rompen la verificación; el control confirma que el script no sobrescribe una custodia existente.

No demuestra que la exportación real de Activity Log funcione en un tenant, ni valida retención, permisos o coste de Log Analytics; eso queda en el [runbook de Azure](../../runbook.md) como pendiente.

## 7. Limitaciones y lo no ejecutado

- Los datos son sintéticos y de bajo volumen (cuatro archivos, 3549 bytes); no hay volumen ni latencia reales.
- No se ha ejecutado `az monitor activity-log list` ni se ha contactado con Azure.
- La cadena de custodia registra una transferencia local en el mismo equipo; no hay segundo custodio ni sello de tiempo externo.
- Los hashes prueban integridad de la copia, no autenticidad de quien la creó.
- Las consultas KQL de la práctica 02 y la variante de laboratorio del tabletop siguen pendientes.

## 8. Revisión de redacción

- [x] Sin secretos ni tokens.
- [x] Sin IPs internas ni nombres de máquinas reales; solo rangos reservados y nombres ficticios.
- [x] Sin identificadores reales ni datos personales.
- [x] Sin rutas locales del equipo; las rutas son relativas al clon.
- [x] Enlaces comprobados.
