#!/usr/bin/env bash
set -euo pipefail

# Verifica la integridad de una recolección local: comprueba cada huella del
# manifiesto, rechaza enlaces simbólicos y detecta archivos añadidos que no
# estén listados. No usa Azure ni red.

usage() {
  cat <<'EOF'
Uso:
  verificar-custodia.sh --destino <dir>

Comprueba que:
  - existe manifiesto.sha256;
  - cada archivo listado existe y su SHA-256 coincide;
  - no hay enlaces simbólicos en evidencia/;
  - no hay archivos en evidencia/ fuera del manifiesto.

Devuelve 0 y «OK» si todo cuadra; distinto de 0 y «FAIL» si algo falla.
EOF
}

fail() {
  printf 'FAIL: %s\n' "$1" >&2
  exit 1
}

destino=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    --destino)
      [ "$#" -ge 2 ] || fail "falta el valor de --destino"
      destino="$2"
      shift 2
      ;;
    *)
      fail "argumento no reconocido: $1 (usa --help)"
      ;;
  esac
done

[ -n "$destino" ] || fail "falta --destino"
[ -d "$destino" ] || fail "el destino no existe o no es un directorio"
[ ! -L "$destino" ] || fail "el destino no puede ser un enlace simbólico"

manifiesto="$destino/manifiesto.sha256"
[ -f "$manifiesto" ] || fail "no existe manifiesto.sha256 en el destino"

if find "$destino/evidencia" -type l -print -quit 2>/dev/null | grep -q .; then
  fail "hay enlaces simbólicos en evidencia/"
fi

if ! (
  cd "$destino"
  sha256sum --check --strict --quiet manifiesto.sha256
); then
  fail "una o más huellas SHA-256 no coinciden"
fi

listados=$(mktemp)
actuales=$(mktemp)
trap 'rm -f -- "$listados" "$actuales"' EXIT
awk '{sub(/^[* ]+/, "", $2); print $2}' "$manifiesto" | LC_ALL=C sort >"$listados"
if [ -d "$destino/evidencia" ]; then
  (cd "$destino" && find evidencia -type f -print | LC_ALL=C sort) >"$actuales"
fi
if ! diff -u "$listados" "$actuales" >/dev/null; then
  fail "hay archivos en evidencia/ que no están en el manifiesto o faltan listados"
fi

printf 'OK: %s archivos verificados con SHA-256; sin archivos añadidos\n' \
  "$(wc -l <"$listados" | tr -d '[:space:]')"
