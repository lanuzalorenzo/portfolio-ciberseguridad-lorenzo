# Nota de vigilancia — NemesIIS e IIS2Bleed (diciembre de 2026)

> **Estado:** **Diseño** (2026-12-12). Nota de vigilancia elaborada con fuentes públicas. Las consultas de detección están propuestas y no se han ejecutado contra ningún workspace, servidor ni laboratorio; no hay evidencia propia de explotación ni de detección. El diseño se validaría ejecutando las consultas contra un IIS de laboratorio con datos sintéticos.

Un servidor web con IIS es como una oficina con varias ventanillas: cada petición entra por HTTP.sys, se entrega a un proceso de trabajo y, en las aplicaciones clásicas, se compila código en caliente. En diciembre de 2026 dos fallos distintos han puesto el foco en esa cadena: uno permite inyectar código en la compilación de ASP.NET y hacerse con el servidor; el otro, más silencioso, deja escapar por la ventanilla de HTTP.sys bytes de memoria adyacente, aunque el contenido exacto no está detallado en fuentes públicas. Esta nota separa ambos mecanismos, acota quién está expuesto y propone consultas para buscarlos; no presenta resultados porque no se han ejecutado.

**In English.** An IIS web server is like an office with several counters: each request comes in through HTTP.sys, is handed to a worker process and, in classic applications, compiles code on the fly. In December 2026, two different flaws have focused attention on that chain: one allows code injection into ASP.NET compilation and lets an attacker take over the server; the other, quieter, lets bytes of adjacent memory escape through the HTTP.sys counter, although the exact content is not detailed in public sources. This note separates both mechanisms, scopes who is exposed and proposes queries to hunt for them; it presents no results because they have not been run.

## Qué pasó

Microsoft publicó los parches de ambos fallos el **8 de diciembre de 2026**. Al día siguiente, **CISA añadió NemesIIS a su catálogo de vulnerabilidades explotadas (KEV)**. Para NemesIIS hay explotación activa confirmada; para IIS2Bleed no hay explotación activa confirmada en las fuentes consultadas.

| CVE | Componente | Tipo | CVSS | CWE | Mecanismo |
|---|---|---|---|---|---|
| **CVE-2026-142748** (NemesIIS) | .NET Framework y ASP.NET clásico | Ejecución remota de código | 9.8 | CWE-94 | Inyección de código en la compilación dinámica de ASP.NET; **no es un fallo de memoria**. |
| **CVE-2026-145705** (IIS2Bleed) | HTTP.sys | Divulgación de información | 7.5 | CWE-125 | Lectura fuera de los límites del búfer; severidad **Important** en Microsoft. |

## Mecanismo

### NemesIIS: código inyectado en la compilación

ASP.NET clásico compila en tiempo de ejecución las páginas y manejadores (`.aspx`, `.ashx`, `.asmx`) y lo hace lanzando los compiladores de .NET (`csc.exe`, `vbc.exe`). NemesIIS es una **inyección de código** en esa compilación: una entrada controlada por el atacante termina formando parte del código que se genera y se ejecuta dentro del proceso de trabajo `w3wp.exe`. El resultado es ejecución remota con la identidad del grupo de aplicaciones, no una corrupción de memoria ni un desbordamiento.

Esto importa para la detección: el rastro visible no es un *crash*, sino la aparición de compiladores y procesos hijos que no encajan con el ciclo normal de la aplicación. Un payload puede quedar en los directorios temporales de compilación y no en `wwwroot`, así que mirar solo los ficheros web es insuficiente.

### IIS2Bleed: lectura fuera de límites en HTTP.sys

HTTP.sys es el componente del kernel que recibe y encamina las peticiones HTTP antes de que lleguen a IIS. IIS2Bleed es una **lectura fuera de límites** (CWE-125): una petición manipulada puede hacer que la respuesta incluya bytes de memoria adyacente. **El dato concreto que puede filtrarse no está detallado en fuentes públicas; queda sin comprobar.**

La consecuencia depende de qué bytes se filtren, y eso no está confirmado. Si la fuga alcanzara configuración o claves de la aplicación, podría habilitar suplantación o acceso a secretos; esta nota no lo afirma. La ausencia de explotación confirmada tampoco demuestra que no se use.

## Alcance

El alcance no es el mismo para los dos fallos:

- **NemesIIS:** IIS con ASP.NET clásico y .NET Framework 3.5 y 4.6.2–4.8.1. La versión de .NET acota la exposición.
- **IIS2Bleed/HTTP.sys:** cualquier rol que use IIS; la versión de .NET Framework no acota la exposición.

Los roles que suelen exponer IIS son:

- **Exchange** (OWA, ECP, PowerShell virtual directories).
- **SharePoint**.
- **RD Web** (Remote Desktop Web Access).
- **WSUS** (Windows Server Update Services).
- **Citrix**, cuando publica aplicaciones o escritorios a través de IIS.

En NemesIIS, de esa lista solo quedan expuestos los roles que ejecutan ASP.NET clásico sobre las versiones afectadas; en IIS2Bleed, cualquiera que use IIS. **ASP.NET Core no está afectado** por estos dos CVE según los avisos. Un servidor interno también cuenta: Exchange y SharePoint ofrecen superficie autenticada y son un punto de entrada habitual para movimiento lateral.

## Explotación

- **NemesIIS:** explotación activa confirmada y en KEV desde el **9 de diciembre de 2026**. Debe tratarse como explotado.
- **IIS2Bleed:** sin explotación activa confirmada. La severidad es menor y el dato filtrado no está detallado en fuentes públicas; la falta de avistamientos no demuestra que no se use.

## Detección

Las consultas siguientes son **propuestas**. No se han ejecutado ni validado sus campos contra un workspace de Sentinel, un índice de Elastic o un servidor concreto. Para que devuelvan algo hace falta telemetría previa:

- Procesos con línea de comandos y proceso padre: Microsoft Defender for Endpoint o Sysmon/Event ID 4688 con auditoría de línea de comandos.
- Ficheros y registro del servidor web.
- Logs de IIS en formato W3C enviados a Sentinel (AMA) o a Elastic (Filebeat).
- Red: conexiones salientes desde `w3wp.exe`.

| Señal | Qué puede indicar |
|---|---|
| `w3wp.exe` lanza `csc.exe` o `vbc.exe` | Compilación legítima tras un despliegue o reciclaje, o inyección de NemesIIS. |
| `w3wp.exe` lanza `cmd.exe`, `powershell.exe`, `certutil.exe`, `whoami.exe` | Ejecución posterior a la explotación. |
| Aparición de `.aspx`, `.ashx` o `.asmx` en `wwwroot` | Webshell de persistencia. |
| Lectura de `machine.config` o `web.config` por procesos web | Señal genérica de robo de secretos; **sin comprobar** que la produzca IIS2Bleed. |
| `404` para nombres 8.3 (`~1`, `~2`) seguido de `206` | **Hipótesis a validar:** enumeración de nombres cortos y extracción por rangos; no es un patrón descrito por el aviso. |
| Salida de red desde `w3wp.exe` hacia destinos no habituales | Canal de mando o exfiltración. |

### Microsoft Sentinel (KQL)

**1. `w3wp.exe` lanzando un compilador de .NET.**

```kusto
DeviceProcessEvents
| where Timestamp > ago(7d)
| where InitiatingProcessFileName =~ "w3wp.exe"
| where FileName in~ ("csc.exe", "vbc.exe")
| project Timestamp, DeviceName, AccountName, InitiatingProcessCommandLine,
          FileName, ProcessCommandLine, FolderPath
| order by Timestamp desc
```

La compilación dinámica es normal en ASP.NET clásico, sobre todo tras desplegar o reciclar el grupo de aplicaciones. Hay que compararla con la línea base y con la ventana de despliegue; lo anómalo es un compilador lanzado fuera de ese contexto o con una línea de comandos que no apunta a los directorios temporales de ASP.NET.

**2. La misma señal desde eventos de Windows (4688).**

```kusto
SecurityEvent
| where TimeGenerated > ago(7d)
| where EventID == 4688
| where ParentProcessName endswith @"\w3wp.exe"
| where NewProcessName has_any (@"\csc.exe", @"\vbc.exe")
| project TimeGenerated, Computer, SubjectUserName, ParentProcessName,
          NewProcessName, CommandLine
| order by TimeGenerated desc
```

Requiere la directiva de auditoría «Incluir líneas de comandos en eventos de creación de procesos». Sin ella, el evento llega sin `CommandLine` y pierde casi todo su valor.

**3. Procesos hijos que no son compiladores.**

```kusto
DeviceProcessEvents
| where Timestamp > ago(7d)
| where InitiatingProcessFileName =~ "w3wp.exe"
| where FileName !in~ ("csc.exe", "vbc.exe", "conhost.exe")
| summarize n = count() by DeviceName, AccountName, FileName,
            ProcessCommandLine, InitiatingProcessCommandLine
| order by n desc
```

El resultado se compara con la línea base de procesos hijos por grupo de aplicaciones y servidor. Un hijo habitual —monitorización, copia de seguridad o antivirus— no es señal por sí solo; lo que se busca es una novedad o un proceso que no aparece en la línea base.

**4. Webshells y ficheros escritos por el proceso de trabajo.**

```kusto
DeviceFileEvents
| where Timestamp > ago(7d)
| where InitiatingProcessFileName =~ "w3wp.exe"
| where ActionType in ("FileCreated", "FileModified", "FileRenamed")
| where FolderPath has_any (@"\wwwroot\", @"\inetpub\", @"\Temporary ASP.NET Files\")
| where FileName has_any (".aspx", ".ashx", ".asmx", ".soap", ".config")
| project Timestamp, DeviceName, ActionType, FolderPath, FileName, SHA256,
          InitiatingProcessCommandLine
| order by Timestamp desc
```

**5. Acceso a la configuración del servidor web (señal condicionada).**

```kusto
DeviceFileEvents
| where Timestamp > ago(7d)
| where FileName in~ ("machine.config", "web.config")
| where FolderPath has_any (@"\Microsoft.NET\", @"\inetpub\", @"\wwwroot\")
| where InitiatingProcessFileName in~ ("w3wp.exe", "csc.exe", "vbc.exe",
          "powershell.exe", "cmd.exe")
| project Timestamp, DeviceName, AccountName, InitiatingProcessFileName,
          FolderPath, FileName, ActionType
| order by Timestamp desc
```

La lectura de ficheros no siempre se registra en el EDR. Si el sensor solo recoge escrituras, esta consulta no verá el robo y habrá que apoyarse en auditoría de objetos, registro o telemetría de red. Esta consulta no afirma que IIS2Bleed filtre `machineKey`; solo busca un acceso anómalo que habría que confirmar por otra vía.

**6. Hipótesis de enumeración 8.3 y respuesta `206` en los logs de IIS (IIS2Bleed).**

El aviso consultado no describe este patrón. Se propone como **hipótesis a validar** porque una extracción por rangos podría combinarse con la enumeración de nombres cortos; no debe presentarse como técnica confirmada de IIS2Bleed.

```kusto
let enumeracion = W3CIISLog
| where TimeGenerated > ago(24h)
| where scStatus == "404"
| where csUriStem matches regex @"~[0-9]"
| project cIp, EnumTime = TimeGenerated, NombreCorto = csUriStem;
W3CIISLog
| where TimeGenerated > ago(24h)
| where scStatus == "206"
| join kind=inner enumeracion on cIp
| where TimeGenerated between (EnumTime .. EnumTime + 10m)
| project TimeGenerated, cIp, csUriStem, scStatus, csUri, scBytes,
          NombreCorto, EnumTime
| order by TimeGenerated desc
```

Si la hipótesis se sostiene, el patrón es una secuencia y no un evento suelto: primero se prueban nombres cortos y se obtienen `404`, y después se piden rangos del recurso válido con `206`. Conviene ajustar la ventana y el umbral con el tráfico real para no convertir la consulta en ruido.

### Elastic (KQL y EQL)

```text
# Procesos: w3wp.exe lanzando un compilador
event.category:process and process.parent.name:"w3wp.exe"
  and process.name:(csc.exe or vbc.exe)

# Webshell: fichero web creado o modificado por el proceso de trabajo
event.category:file and event.action:(creation or modification or rename)
  and process.name:"w3wp.exe" and file.path:*\\wwwroot\\*
  and file.extension:(aspx or ashx or asmx or config)

# Configuración (solo si se confirma fuga de configuración):
# acceso a machine.config o web.config
event.category:file and file.name:(machine.config or web.config)
  and process.name:(w3wp.exe or csc.exe or vbc.exe or powershell.exe)
```

```eql
/* Hipótesis: secuencia 404 de nombre 8.3 seguida de 206 desde la misma IP.
   No es un patrón descrito por el aviso. Requiere ajustar el mapeo de campos
   del pipeline de logs de IIS. */
sequence by source.ip with maxspan=10m
  [any where event.dataset == "iis.access" and http.response.status_code == 404
     and url.path : "*~*"]
  [any where event.dataset == "iis.access" and http.response.status_code == 206]
```

## Respuesta

1. **Parchear ambos fallos.** Aplicar las actualizaciones del 8 de diciembre en todos los servidores IIS, con prioridad en los expuestos a Internet y en Exchange, SharePoint, RD Web, WSUS y Citrix. En NemesIIS, el foco son los que ejecutan ASP.NET clásico sobre las versiones afectadas; en IIS2Bleed, cualquier rol IIS. Verificar la versión real de .NET Framework en el registro (`HKLM\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full`, valor `Release`) y el build del sistema para HTTP.sys; no basta con `dotnet --list-runtimes`, que no describe .NET Framework. Reiniciar o reciclar lo que corresponda: el parche de HTTP.sys exige reinicio.
2. **Rotar `machineKey` y secretos solo si se confirma la fuga.** El aviso no detalla qué datos se filtran; por defecto no hay base para rotar `machineKey` como medida general. Si un análisis confirma que la respuesta incluyó configuración o claves, generar claves nuevas, desplegarlas en todos los nodos de la granja y asumir que las cookies de autenticación y el ViewState anteriores dejan de ser válidos. Rotar también cadenas de conexión, credenciales de grupos de aplicaciones y certificados si hay indicios. La rotación cierra sesiones y rompe ViewState: hay que planificarla con una ventana y un aviso.
3. **Cazar webshells.** Comparar `wwwroot` con una copia conocida, revisar altas recientes de `.aspx`, `.ashx`, `.asmx` y `.dll`, mirar los directorios temporales de compilación, tareas programadas, servicios y cuentas locales nuevas. Un escaneo con el EDR no sustituye la comparación con la línea base.
4. **Reducir la enumeración de nombres 8.3 (relevante solo si se confirma la hipótesis).** Revisar la generación de nombres 8.3: `fsutil 8dot3name set <volumen> 1` impide crear nombres nuevos y `fsutil 8dot3name strip <ruta>` elimina los ya creados en esa ruta; ninguna de las dos mitiga el CVE ni sustituye al parche. Restringir la salida de red de los servidores IIS y segmentar los roles que no necesiten hablar con Internet.
5. **Preservar antes de contener.** Exportar logs de IIS, telemetría del EDR y, si se sospecha ejecución, la memoria del proceso, con hash y cadena de custodia. Contener sin capturar destruye la traza; rotar sin cortar la identidad deja viva la sesión del atacante.

## Qué falta para pasar de Diseño a Validado

- Un servidor IIS de laboratorio con ASP.NET clásico y datos sintéticos.
- Las consultas ejecutadas contra ese entorno, con resultado y tasa de falsos positivos.
- Una prueba de control: compilación legítima tras un despliegue y una petición normal que no dispare la regla.
- Verificar que las tablas y campos existen en el conector real y que la hipótesis `404`/`206` no se dispara con el tráfico habitual.

Sin eso, esta nota describe un mecanismo y unas consultas, no una detección probada.

## Fuentes

- Microsoft Security Update Guide — [CVE-2026-142748](https://msrc.microsoft.com/update-guide/vulnerability/CVE-2026-142748) y [CVE-2026-145705](https://msrc.microsoft.com/update-guide/vulnerability/CVE-2026-145705).
- NVD — [CVE-2026-142748](https://nvd.nist.gov/vuln/detail/CVE-2026-142748) y [CVE-2026-145705](https://nvd.nist.gov/vuln/detail/CVE-2026-145705).
- CISA — [Known Exploited Vulnerabilities Catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog).
- Microsoft Learn — [`fsutil 8dot3name`](https://learn.microsoft.com/windows-server/administration/windows-commands/fsutil-8dot3name).

---

[← Módulo 12](../README.md) · [Consultas KQL del módulo](../practicas/02-timeline-kql/README.md) · [Playbook de respuesta](../practicas/03-playbook-respuesta/README.md) · [Mapa de módulos](../../README.md#módulos-y-estado)

[Glosario de términos](../../docs/guia-de-lectura.md#4-glosario-mínimo)
