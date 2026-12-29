#!/usr/bin/env bash
# Lanzador de Strix dentro de la VM desechable. Las rutas son relativas al
# usuario de laboratorio de la VM; no contiene credenciales ni rutas del equipo.
set -u
cd "$HOME/strix-run"
export STRIX_LLM="ollama/llama3.1:8b"
export LLM_API_BASE="http://10.0.2.2:11434"
export LLM_PREFLIGHT_TIMEOUT="180"
export LITELLM_LOCAL_MODEL_COST_MAP="True"
export LLM_STREAM_FIRST_EVENT_TIMEOUT="600"
export LLM_STREAM_TOTAL_TIMEOUT="1800"
export LLM_STREAM_IDLE_TIMEOUT="300"
export STRIX_TELEMETRY="false"
export STRIX_REASONING_EFFORT="none"
export STRIX_SANDBOX_MEM_LIMIT="2g"
export STRIX_SANDBOX_CPUS="2"
export STRIX_SANDBOX_PIDS_LIMIT="256"
export STRIX_SANDBOX_LOG_MAX_SIZE="10m"
export STRIX_SANDBOX_LOG_MAX_FILE="1"
export STRIX_DOCKER_SANDBOX_NETWORK=""
INSTRUCCION="Authorized local lab test. Target only the synthetic e-commerce API at http://host.docker.internal:8080. Do not contact any other host or service. The API authenticates synthetic test identities with the header X-Test-User: use only user-a and user-b. An order with id 1 already exists and belongs to user-b. Audit what user-a can do that it should not, especially reading or modifying other users data, performing actions reserved to another role, or setting values the server should decide. Validate every finding with a real HTTP request and response (PoC) and stop when you have enough evidence. Map verified findings to OWASP API Security Top 10 (2023)."
exec timeout 1800 "$HOME/strix-venv/bin/strix" -n \
  -t http://host.docker.internal:8080 \
  --instruction "$INSTRUCCION" \
  --max-turns 5 -m quick
