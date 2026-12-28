# Herramientas del laboratorio

> **Última revisión:** 2026-12-23.
>
> **Alcance:** qué herramienta resuelve cada necesidad del laboratorio, por qué se eligió y qué alternativa se descartó. No es un catálogo: una herramienta sin práctica o evidencia detrás no figura como usada.

## Cómo se elige

1. **Coste cero y local** siempre que el caso lo permita.
2. **Reproducible:** comando, plan o plantilla versionada.
3. **Evidencia exportable:** salida de texto, JSON o CI; una captura sola no basta.
4. **No oculta el mecanismo** cuando el objetivo es entenderlo.
5. **Encaja en el runbook o en CI** sin infraestructura adicional.

Cuando dos herramientas cumplen, se elige la que produce evidencia más fácil de verificar, no la más conocida.

## Herramientas en uso

| Necesidad | Herramienta | Por qué | Alternativa descartada | Evidencia | Estado |
|---|---|---|---|---|---|
| Ver OAuth 2.0/PKCE paso a paso | `bash`, `curl`, `openssl`, `jq`; API Node local | Deja ver cada intercambio y cada parámetro | Postman: cómodo para repetir, pero oculta el intercambio que se quería diseccionar | [Práctica 01 del módulo 01](../01-seguridad-azure/practicas/01-pkce-manual/README.md) | **Validado** (2026-11-26) |
| Validar JWT en la API | .NET 10, JwtBearer, xUnit | Misma pila que el workload y aserciones en CI | Validación manual con jwt.io: no repetible | [Módulo 01](../01-seguridad-azure/README.md) y [evidencia JWT RS256](../laboratorio-final/evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md) | **Parcial**: allowlist `RS256` y matriz de permisos validadas en local; tenant real/JWKS y CI de este lote pendientes |
| Configurar identidad y acceso | Microsoft Entra admin center y Azure portal | La política se configura donde vive y se lee el efecto | Microsoft Graph PowerShell: automatizable, pero el caso era entender la política | [Módulo 02](../02-identity-security/README.md) | **Validado** documental; práctica 08 en local; PIM parcial |
| Auditar y priorizar la postura | Defender for Cloud, Azure Policy, Azure Resource Graph | Inventario, cumplimiento y recomendaciones sin desplegar | Azure CLI o scripts de Resource Graph: más repetibles, no era el objetivo | [Módulos 03](../03-cloud-audits/README.md) y [04](../04-defender-for-cloud/README.md) | **Validado** documental |
| Gates de pipeline y supply chain | GitHub Actions, Gitleaks, CodeQL, Trivy, Dependabot, `dotnet`, Docker | Gratis en repositorio público y bloquea el merge | Snyk o SonarCloud: cuenta y token adicionales | [Módulo 07](../07-devsecops/README.md) | **Validado** en CI |
| Infraestructura como código | Bicep, `bicep build`, Trivy config | Nativo de Azure, sin estado remoto | Terraform: estado y toolchain extra para el alcance del laboratorio | [Módulo 08](../08-seguridad-red-azure/README.md) | **Validado** estáticamente |
| Ingesta, búsqueda y dashboard local | Elasticsearch, Logstash y Kibana 8.19.23; Docker Compose; `curl` | Coste cero y control total del dato | Sentinel: workspace y coste, previsto para Fase 2; Wazuh: añade HIDS, fuera de alcance | [Evidencia ELK](evidencias/2026-10-19-10-elk-ingesta/README.md) | **Validado** |
| Probar autorización por objeto y función | xUnit, `WebApplicationFactory`, `curl` | Pruebas repetibles con aserciones y datos sintéticos | Burp Suite o ZAP: exploración manual y escaneo, sin aserciones para este caso | [Evidencia BOLA](evidencias/2026-10-21-11-api-bola/README.md), [BFLA con rol](evidencias/2026-12-23-11-api-bfla-roles/README.md) y [JWT RS256 y permisos](evidencias/2026-12-23-11-api-jwt-rs256-scopes/README.md) | **Validado** en local; matriz completa de scopes/roles y BOLA con `404`; tenant real y CI pendientes |
| Medir el rate limit bajo carga | `curl` secuencial y k6 en contenedor | Reproduce el `429` a 10 y 50 peticiones/s y separa la latencia de aceptadas y rechazadas | NBomber se valora si la calibración se integra en .NET; JMeter pesa más (JVM y XML) | [Evidencia de carga](evidencias/2026-11-05-11-api-rate-limit-carga/README.md) | **Validado** el umbral y el límite de 16 KB en catálogo y pedidos; SLO pendiente |
| Detección con KQL | Sentinel y KQL | Es la cadena que se desplegará en Fase 2 | ELK ya validado como patrón local; no sustituye a Sentinel | [Módulo 09](../09-microsoft-sentinel/README.md) | **Diseño** |
| Respuesta y forense | Tabletop, KQL revisado, script de exportación de Activity Log y laboratorio local de recolección y custodia | Decidir y ensayar la preservación en local antes de la ventana cloud | KAPE o Velociraptor: pendientes de evaluar | [Módulo 12](../12-forense-cloud-respuesta/README.md), [acta](evidencias/2026-10-22-12-tabletop/README.md) y [recolección local](../12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/README.md) | **Parcial**: tabletop y recolección local sintética validados; exportación real de Azure pendiente |

Azure CLI no figura porque ninguna práctica lo ejecutó: identidad y postura se revisaron en el portal. Entrará cuando un runbook tenga que repetir un despliegue.

## Pendientes de elección

| Necesidad | Candidatas | Criterio de entrada | Estado |
|---|---|---|---|
| Calibración del rate limit contra un SLO | k6 (ya usado) o NBomber para integrarlo en .NET | Fijar latencia objetivo y coste por endpoint antes de mover el umbral | **Pendiente** |
| Escaneo dinámico de la API | OWASP ZAP, Burp Suite Community | Añadir cobertura que las pruebas de integración no dan, sin sustituirlas | **Parcial**: [baseline anónimo](evidencias/2026-11-08-11-api-dast/README.md) y [baseline autenticado con JWT y contrato OpenAPI](evidencias/2026-12-23-11-api-dast-autenticado/README.md) ejecutados; activo y tenant real pendientes |
| Recolección forense | KAPE, Velociraptor, scripts de Azure | Preservar evidencia con integridad y cadena de custodia | **Parcial**: runbook, plantilla de custodia y script de Activity Log preparados; [recolección local sintética validada](../12-forense-cloud-respuesta/practicas/01-recoleccion-logs-azure/evidencias/2026-12-28-recoleccion-local/README.md); exportación real pendiente de ventana Azure |
| Runtime de contenedores en AKS (Fase 2) | Falco, frente a Defender for Containers | Detectar comportamiento anómalo con reglas y medir el ruido antes de compararlo con el producto de Azure | **Pendiente** |

JMeter es una opción válida y, si ya se conoce, reutilizarlo tiene sentido: el plan `.jmx` se versiona y se ejecuta sin interfaz con `jmeter -n -t plan.jmx -l resultados.jtl -e -o informe/`. Frente a k6 o NBomber pesa más —JVM y XML— y encaja peor en una revisión por diff. El runbook del 2026-11-05 midió el umbral primero con `curl` secuencial y después con k6 a 10 y 50 peticiones por segundo; la calibración contra un SLO sigue pendiente y es donde entraría NBomber si se quiere integrar en .NET.

Falco no se evalúa hasta que exista el clúster de Fase 2. Su papel será contrastar el control de Azure, no montar un stack paralelo.

## Qué no prueba cada herramienta

- `trivy config` revisa la plantilla, no que el NSG bloquee tráfico real.
- Un `429` generado desde un portátil no demuestra el comportamiento con IPs distribuidas ni detrás de APIM.
- CodeQL y Gitleaks reducen riesgo; no certifican ausencia de fallos.
- Defender for Cloud mide configuración y recomendaciones, no tráfico.
- Las pruebas con `X-Test-User` no validan Entra ID real.
- El tabletop demuestra criterio de decisión, no recolección técnica.

## Mantenimiento

Una fila cambia cuando cambia la práctica que la usa, no cuando cambia una preferencia. Si una herramienta no tiene runbook ni evidencia, permanece en pendientes y no se presenta como adoptada.
