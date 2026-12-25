#!/usr/bin/env bash
set -euo pipefail
umask 077

# Exportación de solo lectura del registro de actividad de Azure (Activity Log).
# Solo ejecuta `az monitor activity-log list` (GET): no crea, modifica ni borra
# recursos. Calcula SHA-256 del JSON exportado y deja un borrador de custodia.
#
# No contiene credenciales ni rutas locales: la sesión de Azure y el directorio
# de salida los aporta quien lo ejecuta.

MAX_EVENTS=5000

usage() {
  cat <<'EOF'
Uso:
  exportar-activity-log.sh --subscription <id> --start <UTC> --end <UTC> \
    --output-dir <dir> [--resource-group <nombre> | --resource-id <id>]

Obligatorio:
  --subscription <id>   Suscripción de Azure (GUID) que se consulta.
  --start <UTC>         Inicio de la ventana, formato YYYY-MM-DDTHH:MM:SSZ.
  --end <UTC>           Fin de la ventana, formato YYYY-MM-DDTHH:MM:SSZ.
  --output-dir <dir>    Directorio local vacío o inexistente para la evidencia.

Ámbito (opcional; por defecto toda la suscripción):
  --resource-group <nombre>   Limita la exportación a un grupo de recursos.
  --resource-id <id>          Limita la exportación a un recurso concreto.

Tope:
  Solicita como máximo 5000 eventos. Si la respuesta alcanza ese tope, el
  script falla sin guardar actividad.json: divide la ventana en tramos.

Salida:
  actividad.json            Exportación JSON del Activity Log.
  actividad.json.sha256     Huella SHA-256 del archivo anterior.
  custodia-borrador.md      Borrador local de cadena de custodia (sin publicar).

La salida de error de `az` no se imprime ni se guarda para no volcar
identificadores o credenciales. El directorio de salida debe estar vacío:
el script no sobrescribe evidencia existente.
EOF
}

fail() {
  printf 'Error: %s\n' "$1" >&2
  exit 1
}

subscription=""
start=""
end=""
output_dir=""
resource_group=""
resource_id=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    --subscription|--start|--end|--output-dir|--resource-group|--resource-id)
      [ "$#" -ge 2 ] || fail "falta el valor de $1"
      [ -n "$2" ] || fail "falta el valor de $1"
      case "$1" in
        --subscription) subscription="$2" ;;
        --start) start="$2" ;;
        --end) end="$2" ;;
        --output-dir) output_dir="$2" ;;
        --resource-group) resource_group="$2" ;;
        --resource-id) resource_id="$2" ;;
      esac
      shift 2
      ;;
    *)
      fail "argumento no reconocido: $1 (usa --help)"
      ;;
  esac
done

[ -n "$subscription" ] || fail "falta --subscription"
[ -n "$start" ] || fail "falta --start"
[ -n "$end" ] || fail "falta --end"
[ -n "$output_dir" ] || fail "falta --output-dir"
[ -z "$resource_group" ] || [ -z "$resource_id" ] || \
  fail "usa --resource-group o --resource-id, no los dos"

[[ "$subscription" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ ]] || \
  fail "--subscription debe ser un GUID"

iso_utc='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$'
[[ "$start" =~ $iso_utc ]] || fail "--start debe tener formato YYYY-MM-DDTHH:MM:SSZ"
[[ "$end" =~ $iso_utc ]] || fail "--end debe tener formato YYYY-MM-DDTHH:MM:SSZ"
date -u -d "$start" +%s >/dev/null 2>&1 || fail "--start no es una fecha válida"
date -u -d "$end" +%s >/dev/null 2>&1 || fail "--end no es una fecha válida"
[[ "$start" < "$end" ]] || fail "--start debe ser anterior a --end"

if [[ "$output_dir" =~ [[:cntrl:]] ]]; then
  fail "--output-dir contiene caracteres de control"
fi
if [[ "$output_dir" == -* ]]; then
  fail "--output-dir no puede empezar por -"
fi
if [ -n "$resource_group" ]; then
  [[ "$resource_group" != -* ]] || fail "--resource-group no puede empezar por -"
  [[ "$resource_group" =~ ^[A-Za-z0-9._()-]{1,90}$ ]] || \
    fail "--resource-group contiene caracteres no válidos"
fi
if [ -n "$resource_id" ]; then
  [[ "$resource_id" != -* ]] || fail "--resource-id no puede empezar por -"
  [[ "$resource_id" =~ ^/[A-Za-z0-9._/()-]+$ ]] || \
    fail "--resource-id debe empezar por / y usar caracteres de un resource ID de Azure"
fi

command -v az >/dev/null 2>&1 || fail "faltan las herramientas: az"
command -v sha256sum >/dev/null 2>&1 || fail "faltan las herramientas: sha256sum"
command -v date >/dev/null 2>&1 || fail "faltan las herramientas: date"
command -v find >/dev/null 2>&1 || fail "faltan las herramientas: find"
command -v python3 >/dev/null 2>&1 || fail "faltan las herramientas: python3"

while [[ "$output_dir" == */ && "$output_dir" != "/" ]]; do
  output_dir="${output_dir%/}"
 done
if [ -L "$output_dir" ]; then
  fail "el directorio de salida no puede ser un enlace simbólico"
fi
if [ -e "$output_dir" ] && [ ! -d "$output_dir" ]; then
  fail "el directorio de salida existe y no es un directorio"
fi
if [ -d "$output_dir" ] && [ -n "$(find "$output_dir" -mindepth 1 -maxdepth 1 -print -quit)" ]; then
  fail "el directorio de salida no está vacío; usa uno nuevo para no mezclar evidencia"
fi

mkdir -p -- "$output_dir"
chmod 700 -- "$output_dir"

data_name="actividad.json"
data_file="$output_dir/$data_name"
hash_file="$output_dir/$data_name.sha256"
custody_file="$output_dir/custodia-borrador.md"
tmp_data="$output_dir/.actividad.json.tmp"
tmp_err="$output_dir/.az-stderr.tmp"

cleanup() {
  rm -f -- "$tmp_data" "$tmp_err"
}
trap cleanup EXIT

scope_label="Suscripción completa"
scope_args=()
scope_text=""
if [ -n "$resource_group" ]; then
  scope_label="Grupo de recursos: \`$resource_group\`"
  scope_args=(--resource-group "$resource_group")
  scope_text=" --resource-group $resource_group"
elif [ -n "$resource_id" ]; then
  scope_label="Recurso: \`$resource_id\`"
  scope_args=(--resource-id "$resource_id")
  scope_text=" --resource-id $resource_id"
fi

status=0
az monitor activity-log list \
  --subscription "$subscription" \
  --start-time "$start" \
  --end-time "$end" \
  ${scope_args[@]+"${scope_args[@]}"} \
  --max-events "$MAX_EVENTS" \
  --output json >"$tmp_data" 2>"$tmp_err" || status=$?

if [ "$status" -ne 0 ]; then
  fail "az monitor activity-log list falló (código $status); revisa la sesión, la suscripción y el permiso de lectura"
fi
if [ ! -s "$tmp_data" ]; then
  fail "la exportación está vacía; no se guarda como evidencia"
fi

event_count=$(
  python3 - "$tmp_data" <<'PY'
import json
import sys

try:
    with open(sys.argv[1], encoding="utf-8") as archivo:
        data = json.load(archivo)
except Exception:
    raise SystemExit(1)
if not isinstance(data, list):
    raise SystemExit(2)
print(len(data))
PY
) || fail "la respuesta de az no es un JSON de lista válido; no se guarda como evidencia"

if [ "$event_count" -ge "$MAX_EVENTS" ]; then
  fail "la respuesta alcanza el tope de $MAX_EVENTS eventos; posible truncamiento. Divide la ventana en tramos y repite la exportación"
fi

mv -- "$tmp_data" "$data_file"
: >"$tmp_err"

(
  cd "$output_dir"
  sha256sum -- "$data_name" >"$data_name.sha256"
)

if ! (
  cd "$output_dir"
  sha256sum --check --status "$data_name.sha256"
); then
  rm -f -- "$data_file" "$hash_file"
  fail "la verificación SHA-256 no ha pasado; se descarta la exportación"
fi

hash=$(awk 'NR==1 {print $1}' "$hash_file")
size_bytes=$(wc -c <"$data_file" | tr -d '[:space:]')
generated_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)

query_display="az monitor activity-log list --subscription $subscription --start-time $start --end-time $end${scope_text} --max-events $MAX_EVENTS --output json"

cat >"$custody_file" <<EOF
# Cadena de custodia — borrador local

> Generado por \`exportar-activity-log.sh\` a partir de la misma estructura que la plantilla de custodia. No publicar sin redactar identificadores reales y completar los campos entre corchetes.

## 1. Identificación del artefacto

| Campo | Valor |
|---|---|
| Incidente | \`[INC-YYYY-MM-DD-001]\` |
| Analista responsable | \`[nombre o identificador profesional]\` |
| Fecha y hora UTC de la exportación | \`$generated_at\` |
| Fuente | \`Azure Activity Log\` |
| Suscripción | \`$subscription\` |
| Tenant | \`[completar desde el contexto de la ventana]\` |
| Ámbito | $scope_label |
| Rango temporal consultado | \`$start\` a \`$end\` (UTC) |
| Consulta o comando exacto | \`$query_display\` |
| Herramienta y versión | \`[completar: az version]\` |
| Archivo exportado | \`$data_name\` |
| Tamaño en bytes | \`$size_bytes\` |
| Número de eventos | \`$event_count\` |
| Tope de eventos alcanzado | \`no\` (tope solicitado: $MAX_EVENTS; si se alcanza, el script no guarda evidencia) |
| SHA-256 del archivo | \`$hash\` |
| Verificación | \`sha256sum -c $data_name.sha256\`: \`OK\` |
| Ubicación restringida del original | \`$output_dir\` |
| Acceso restringido a | \`[roles o personas]\` |
| Observaciones | \`[huecos, descartes, redacciones aplicadas]\` |

## 2. Integridad y manejo

- El original no se edita ni se renombra después de hashearlo; los análisis se hacen sobre copias.
- Cada tramo de una ventana dividida tiene su propio archivo, hash y ficha.
- El hash se calcula sobre los bytes exactos descargados, antes de redactar.
- La versión publicada en el repositorio es un extracto redactado; el original permanece en acceso restringido.
- Si un archivo no pasa \`sha256sum -c\`, se marca como no íntegro y no se usa como evidencia.

## 3. Registro de transferencias

| Fecha y hora UTC | Entrega | Recibe | Motivo | Estado del hash |
|---|---|---|---|---|
| \`[pendiente]\` | \`[pendiente]\` | \`[pendiente]\` | \`[pendiente]\` | \`[OK/FAIL]\` |

## 4. Cierre

| Campo | Valor |
|---|---|
| Evidencia pública enlazada | \`[ruta relativa al README de evidencia, o pendiente]\` |
| Limitaciones | \`[lo no cubierto o no ejecutado]\` |
| Fecha de cierre UTC | \`[pendiente]\` |
EOF

printf 'Exportación completada (solo lectura).\n'
printf 'Directorio: %s\n' "$output_dir"
printf 'Archivo: %s (%s bytes)\n' "$data_name" "$size_bytes"
printf 'Eventos: %s (tope %s)\n' "$event_count" "$MAX_EVENTS"
printf 'SHA-256: %s\n' "$hash"
printf 'Verificación: OK (sha256sum -c)\n'
printf 'Borrador de custodia: %s\n' "$custody_file"
