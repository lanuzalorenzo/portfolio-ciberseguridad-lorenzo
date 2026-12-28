#!/usr/bin/env bash
set -euo pipefail
umask 077

# Recolección forense local con datos sintéticos: copia los artefactos de un
# directorio de origen a un directorio local con permisos restringidos,
# calcula SHA-256, verifica la integridad y genera la cadena de custodia.
# No usa Azure, red ni credenciales; no modifica el origen.

VERSION="1.1"

usage() {
  cat <<'EOF'
Uso:
  recolectar-local.sh --caso <id> --origen <dir> --destino <dir> --analista <id> \
    [--fuente <texto>]

Obligatorio:
  --caso <id>         Identificador del incidente o caso (letras, números, . _ -).
  --origen <dir>      Directorio con los artefactos sintéticos que se recolectan.
  --destino <dir>     Directorio nuevo o vacío para la copia, hash y custodia.
  --analista <id>     Nombre o identificador profesional del analista responsable.

Opcional:
  --fuente <texto>    Descripción de la fuente (por defecto, datos sintéticos
                      locales de la muestra del laboratorio).

Salida en el directorio de destino:
  evidencia/          Copia exacta de los archivos del origen.
  manifiesto.sha256   Huella SHA-256 de cada archivo, con rutas relativas.
  custodia.md         Cadena de custodia fechada con integridad y traspaso local.

Las rutas de origen y destino se registran en la custodia tal como se pasan.
Para publicar la evidencia, ejecuta el script desde la raíz del clon con rutas
relativas; no uses rutas locales del equipo en la evidencia publicada. El
destino debe estar vacío y no sobrescribe evidencia existente.

--analista y --fuente se insertan en una tabla Markdown: no pueden contener
el carácter «|» ni caracteres de control.
EOF
}

fail() {
  printf 'Error: %s\n' "$1" >&2
  exit 1
}

caso=""
origen=""
destino=""
analista=""
fuente="Datos sintéticos locales (muestra del laboratorio)"

while [ "$#" -gt 0 ]; do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    --caso|--origen|--destino|--analista|--fuente)
      [ "$#" -ge 2 ] || fail "falta el valor de $1"
      [ -n "$2" ] || fail "falta el valor de $1"
      case "$1" in
        --caso) caso="$2" ;;
        --origen) origen="$2" ;;
        --destino) destino="$2" ;;
        --analista) analista="$2" ;;
        --fuente) fuente="$2" ;;
      esac
      shift 2
      ;;
    *)
      fail "argumento no reconocido: $1 (usa --help)"
      ;;
  esac
done

[ -n "$caso" ] || fail "falta --caso"
[ -n "$origen" ] || fail "falta --origen"
[ -n "$destino" ] || fail "falta --destino"
[ -n "$analista" ] || fail "falta --analista"

[[ "$caso" =~ ^[A-Za-z0-9._-]{3,64}$ ]] || \
  fail "--caso debe tener entre 3 y 64 caracteres de letras, números, . _ -"
for value in "$origen" "$destino" "$analista" "$fuente"; do
  if [[ "$value" =~ [[:cntrl:]] ]]; then
    fail "un argumento contiene caracteres de control"
  fi
done
[[ "$analista" =~ ^[^[:space:]].*$ ]] || fail "--analista no puede estar vacío"
[[ "$analista" != *"|"* ]] || fail "--analista no puede contener el carácter |"
[[ "$fuente" != *"|"* ]] || fail "--fuente no puede contener el carácter |"
[[ "$destino" != -* ]] || fail "--destino no puede empezar por -"
[[ "$origen" != -* ]] || fail "--origen no puede empezar por -"
[ "${#analista}" -le 80 ] || fail "--analista no puede superar 80 caracteres"
[ "${#fuente}" -le 160 ] || fail "--fuente no puede superar 160 caracteres"

command -v sha256sum >/dev/null 2>&1 || fail "faltan las herramientas: sha256sum"
command -v find >/dev/null 2>&1 || fail "faltan las herramientas: find"
command -v sort >/dev/null 2>&1 || fail "faltan las herramientas: sort"
command -v date >/dev/null 2>&1 || fail "faltan las herramientas: date"
command -v realpath >/dev/null 2>&1 || fail "faltan las herramientas: realpath"

[ -d "$origen" ] || fail "el origen no existe o no es un directorio"
[ ! -L "$origen" ] || fail "el origen no puede ser un enlace simbólico"
origen_real=$(realpath -m -- "$origen")
destino_real=$(realpath -m -- "$destino")
if [ "$destino_real" = "$origen_real" ] \
  || [[ "$destino_real" == "$origen_real"/* ]] \
  || [[ "$origen_real" == "$destino_real"/* ]]; then
  fail "el origen y el destino no pueden ser iguales ni contener uno al otro"
fi
if find "$origen" -type l -print -quit | grep -q .; then
  fail "el origen contiene enlaces simbólicos; no se recolectan"
fi
if find "$origen" ! -type d ! -type f -print -quit | grep -q .; then
  fail "el origen contiene archivos especiales; no se recolectan"
fi

archivos=()
while IFS= read -r rel; do
  archivos+=("$rel")
done < <(cd "$origen" && find . -type f -print | LC_ALL=C sort)
[ "${#archivos[@]}" -gt 0 ] || fail "el origen no contiene archivos para recolectar"

while [[ "$destino" == */ && "$destino" != "/" ]]; do
  destino="${destino%/}"
done
if [ -L "$destino" ]; then
  fail "el destino no puede ser un enlace simbólico"
fi
if [ -e "$destino" ] && [ ! -d "$destino" ]; then
  fail "el destino existe y no es un directorio"
fi
if [ -d "$destino" ] && [ -n "$(find "$destino" -mindepth 1 -maxdepth 1 -print -quit)" ]; then
  fail "el destino no está vacío; usa uno nuevo para no mezclar evidencia"
fi

mkdir -p -- "$destino"
chmod 700 -- "$destino"

evidencia_dir="$destino/evidencia"
mkdir -p -- "$evidencia_dir"
chmod 700 -- "$evidencia_dir"

for rel in "${archivos[@]}"; do
  rel_limpio="${rel#./}"
  mkdir -p -- "$(dirname "$evidencia_dir/$rel_limpio")"
  chmod 700 -- "$(dirname "$evidencia_dir/$rel_limpio")"
  cp -- "$origen/$rel_limpio" "$evidencia_dir/$rel_limpio"
  chmod 600 -- "$evidencia_dir/$rel_limpio"
done

manifiesto="$destino/manifiesto.sha256"
: >"$manifiesto"
for rel in "${archivos[@]}"; do
  rel_limpio="${rel#./}"
  (
    cd "$destino"
    sha256sum -- "evidencia/$rel_limpio"
  ) >>"$manifiesto"
done
chmod 600 -- "$manifiesto"

if ! (
  cd "$destino"
  sha256sum --check --strict --status manifiesto.sha256
); then
  rm -rf -- "$evidencia_dir" "$manifiesto"
  fail "la verificación SHA-256 no ha pasado; se descarta la recolección"
fi

generated_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
total_bytes=0
filas=""
for rel in "${archivos[@]}"; do
  rel_limpio="${rel#./}"
  bytes=$(wc -c <"$evidencia_dir/$rel_limpio" | tr -d '[:space:]')
  total_bytes=$((total_bytes + bytes))
  hash=$(cd "$destino" && sha256sum -- "evidencia/$rel_limpio" | awk '{print $1}')
  filas+="| \`evidencia/$rel_limpio\` | $bytes | \`$hash\` |"$'\n'
done
manifiesto_hash=$(sha256sum -- "$manifiesto" | awk '{print $1}')
file_count="${#archivos[@]}"
custodia="$destino/custodia.md"

cat >"$custodia" <<EOF
# Cadena de custodia — recolección local sintética

> Generada por \`recolectar-local.sh\` v$VERSION. Recolección local sin Azure, sin red y con datos sintéticos. Los campos entre corchetes se completan al publicar la evidencia; completarlos a mano no cambia los hashes. No publicar campos sin completar.

## 1. Identificación del artefacto

| Campo | Valor |
|---|---|
| Incidente o caso | \`$caso\` |
| Analista responsable | $analista |
| Fecha y hora UTC de la recolección | \`$generated_at\` |
| Fuente | $fuente |
| Origen | \`$origen\` |
| Ámbito | Recolección local de artefactos sintéticos; sin Azure ni red |
| Rango temporal de los datos | Fijado en los propios artefactos sintéticos |
| Herramienta y versión | \`recolectar-local.sh\` v$VERSION; GNU coreutils \`sha256sum\` |
| Archivos recolectados | $file_count archivos; $total_bytes bytes en total |
| Manifiesto de hashes | \`manifiesto.sha256\` (SHA-256 del manifiesto: \`$manifiesto_hash\`) |
| Verificación al generar | \`sha256sum --check --strict manifiesto.sha256\`: \`OK\` (ejecutada por el script) |
| Verificación posterior | \`[pendiente: ejecutar verificar-custodia.sh tras la recolección]\` |
| Ubicación de la copia | \`$destino\` (permisos 0700 en el directorio y 0600 en los archivos mientras está en disco; Git no conserva esos permisos) |
| Custodia publicada | Si esta carpeta se publica en un repositorio público, es una copia sintética publicada; el original restringido de una recolección real se queda fuera del repositorio |
| Observaciones | Datos sintéticos de una muestra versionada del laboratorio; el origen no se modificó |

## 2. Integridad y manejo

- El origen no se edita ni se mueve; la recolección trabaja sobre copias exactas.
- El original lógico es el directorio de origen; la copia en custodia y su hash se calculan antes de cualquier análisis.
- Los análisis posteriores se hacen sobre copias; no se edita ningún archivo listado en \`manifiesto.sha256\`.
- Si un archivo no pasa \`sha256sum -c\`, se marca como no íntegro y no se usa como evidencia.

## 3. Huellas por archivo

| Archivo | Bytes | SHA-256 |
|---|---:|---|
$filas
## 4. Registro de transferencias

| Fecha y hora UTC | Entrega | Recibe | Motivo | Estado del hash |
|---|---|---|---|---|
| \`$generated_at\` | \`recolectar-local.sh\` v$VERSION | $analista | Captura y copia local inicial | \`OK\` |
| \`$generated_at\` | $analista | Custodia local del laboratorio | Puesta en custodia local sin red | \`OK\` |

## 5. Cierre

| Campo | Valor |
|---|---|
| Evidencia pública enlazada | \`[completar al publicar la evidencia]\` |
| Limitaciones | Recolección local con datos sintéticos; no sustituye a la exportación real de Azure Activity Log |
| Fecha de cierre UTC | \`[pendiente]\` |
EOF
chmod 600 -- "$custodia"

printf 'Recolección local completada (sin Azure ni red).\n'
printf 'Destino: %s\n' "$destino"
printf 'Archivos: %s (%s bytes)\n' "$file_count" "$total_bytes"
printf 'Manifiesto: %s\n' "$manifiesto"
printf 'SHA-256 manifiesto: %s\n' "$manifiesto_hash"
printf 'Verificación: OK (sha256sum -c)\n'
printf 'Cadena de custodia: %s\n' "$custodia"
