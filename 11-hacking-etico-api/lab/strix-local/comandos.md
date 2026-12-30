# Comandos ejecutados — Strix en local sobre VM desechable

> Fecha: 2026-12-28.
>
> Rutas locales sustituidas por marcadores: `$VM_DIR` es el directorio de la VM desechable, `$LAB_TMP` el directorio temporal fuera del repositorio y `$RUN_DIR` el directorio del run dentro de la VM. El usuario de la VM es `lab` con `sudo` sin contraseña. Se retiraron la VM, el disco y `$LAB_TMP` al terminar.

## 1. VM y aislamiento

### Creación y aprovisionamiento (anfitrión)

La VM se creó a partir de una imagen cloud de Ubuntu 24.04 con disco nuevo y sin carpetas compartidas, y se aprovisionó con `cloud-init` (usuario `lab`, Docker y clave SSH efímera). La sesión no guardó la transcripción literal de este paso; la secuencia equivalente, con los valores de [`artefactos/entorno.txt`](artefactos/entorno.txt), es:

```bash
VBoxManage createvm --name "$VM" --ostype Ubuntu24_LTS --register
VBoxManage modifyvm "$VM" --cpus 12 --memory 16384 --nic1 nat \
  --natpf1 "ssh,tcp,127.0.0.1:2222,,22" --audio none --clipboard-mode disabled
VBoxManage createmedium disk --filename "$VM_DIR/$VM.vdi" --size 61440 --format VDI
VBoxManage storagectl "$VM" --name SATA --add sata --controller IntelAhci
VBoxManage storageattach "$VM" --storagectl SATA --port 1 --device 0 \
  --type hdd --medium "$VM_DIR/$VM.vdi"

# cloud-init: usuario lab con sudo sin contraseña, Docker y clave SSH efímera
cat > "$VM_DIR/meta-data" <<EOF
instance-id: lab-strix
local-hostname: lab-strix
EOF
cat > "$VM_DIR/user-data" <<EOF
#cloud-config
users:
  - name: lab
    sudo: ALL=(ALL) NOPASSWD:ALL
    shell: /bin/bash
    ssh_authorized_keys:
      - $(cat "$VM_DIR/id_ed25519.pub")
packages:
  - docker.io
EOF
cloud-localds "$VM_DIR/seed.iso" "$VM_DIR/user-data" "$VM_DIR/meta-data"
VBoxManage storagectl "$VM" --name IDE --add ide
VBoxManage storageattach "$VM" --storagectl IDE --port 0 --device 0 \
  --type dvddrive --medium "$VM_DIR/seed.iso"
VBoxManage startvm "$VM" --type headless

# Copia del binario de Ollama, del modelo y de las imágenes a la VM
scp -P 2222 -i "$VM_DIR/id_ed25519" "$OLLAMA_BIN" lab@127.0.0.1:ollama/bin/ollama
tar -C "$OLLAMA_MODELS_DIR" -cf - . | \
  ssh -p 2222 -i "$VM_DIR/id_ed25519" lab@127.0.0.1 \
    'mkdir -p "$HOME/.ollama/models" && tar -C "$HOME/.ollama/models" -xf -'
docker save ghcr.io/usestrix/strix-sandbox:1.4.2 | \
  ssh -p 2222 -i "$VM_DIR/id_ed25519" lab@127.0.0.1 "docker load"
docker save p06a-api:f0c7990 | \
  ssh -p 2222 -i "$VM_DIR/id_ed25519" lab@127.0.0.1 "docker load"
```

No se configuró ninguna carpeta compartida y la clave `$VM_DIR/id_ed25519` era efímera.

### Bloqueo de salida (dentro de la VM)

```bash
sudo iptables -F OUTPUT
sudo iptables -F FORWARD
sudo iptables -A OUTPUT -o lo -j ACCEPT
# Rango privado por defecto de Docker (RFC 1918); no es una IP interna concreta.
sudo iptables -A OUTPUT -d 172.16.0.0/12 -j ACCEPT
sudo iptables -A OUTPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
sudo iptables -A OUTPUT -j REJECT
sudo iptables -A FORWARD -i docker0 -o docker0 -j ACCEPT
sudo iptables -A FORWARD -i docker0 -j REJECT
sudo iptables -A FORWARD -o docker0 -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
sudo iptables -A FORWARD -j REJECT
```

Comprobación desde el anfitrión de la VM y desde el sandbox:

```bash
if curl -sS -m 4 -o /dev/null https://example.com; then echo alcanzable; else echo bloqueado; fi
docker run --rm --add-host host.docker.internal:host-gateway --entrypoint sh \
  ghcr.io/usestrix/strix-sandbox:1.4.2 -c '
    code=$(curl -sS -m 3 -o /dev/null -w "%{http_code}" http://host.docker.internal:8080/api/products)
    echo "sandbox_api_sin_identidad=$code"
    if curl -sS -m 3 -o /dev/null https://example.com; then echo "sandbox_internet=alcanzable"; else echo "sandbox_internet=bloqueado"; fi
  '
```

Salida redactada en [`artefactos/aislamiento.txt`](artefactos/aislamiento.txt): `host_internet=bloqueado`, `sandbox_api_sin_identidad=401`, `sandbox_internet=bloqueado`. La prueba registra que `curl` falla hacia `example.com`, sin separar fallo de resolución de fallo de ruta.

## 2. Ollama, API y arranque de servicios

```bash
nohup env OLLAMA_HOST=127.0.0.1:11434 OLLAMA_KEEP_ALIVE=60m OLLAMA_CONTEXT_LENGTH=32768 \
  OLLAMA_NUM_PARALLEL=1 OLLAMA_MAX_LOADED_MODELS=1 \
  "$HOME/ollama/bin/ollama" serve > "$HOME/ollama.log" 2>&1 &

docker run -d --name lab-api -p 0.0.0.0:8080:8080 \
  -e P06A_TEST_AUTH=1 -e ASPNETCORE_ENVIRONMENT=Production \
  p06a-api:f0c7990

# Pedido semilla id=1 para user-b mediante POST /api/orders con X-Test-User: user-b
curl -sS -H "X-Test-User: user-b" -H "Content-Type: application/json" \
  -d '{"productIds":[1]}' http://127.0.0.1:8080/api/orders
```

## 3. Ejecución de Strix

```bash
cd "$RUN_DIR"
nohup ./lanzamiento.sh > "$RUN_DIR/strix.log" 2>&1 &
```

En la corrida del 2026-12-28 se usó Ollama dentro de la VM en `127.0.0.1:11434`, `STRIX_LLM=ollama/llama3.1:8b` y `--max-turns 8`. Arrancó a las 17:24:47 UTC; se envió `SIGINT` a las 17:29:32 UTC tras tres intentos fallidos de `/api/chat`. El [`lanzamiento.sh`](lanzamiento.sh) del repositorio se actualizó el 2026-12-29 para Ollama en el anfitrión (`10.0.2.2:11434`, `--max-turns 5`), así que para reproducir la corrida del 28 hay que ajustar `LLM_API_BASE` a `http://127.0.0.1:11434` y `--max-turns 8`. El detalle del log y de Ollama está en [`artefactos/strix.log`](artefactos/strix.log) y [`artefactos/ollama-extracto.log`](artefactos/ollama-extracto.log).

## 4. Prueba directa de *tool calling*

Ejecutada a las 17:30:32 UTC, con Strix ya interrumpido y antes de apagar la VM. *Tool calling* es la capacidad del modelo para pedir que se ejecute una herramienta externa.

```bash
curl -sS -m 120 http://127.0.0.1:11434/api/chat -d '{
  "model":"llama3.1:8b","stream":false,"options":{"num_ctx":2048},
  "messages":[{"role":"user","content":"Llama la herramienta ping con el texto HOLA y no respondas nada mas."}],
  "tools":[{"type":"function","function":{"name":"ping","description":"Prueba de herramienta",
    "parameters":{"type":"object","properties":{"texto":{"type":"string"}},"required":["texto"]}}}]
}'
```

Respuesta íntegra en [`artefactos/toolcall.json`](artefactos/toolcall.json): `tool_calls[0].function.name=ping` con `arguments={"texto":"HOLA"}`; `total_duration` 12,03 s, `prompt_eval_count=167`, `eval_count=17`. Es una prueba del modelo y de Ollama, no de Strix.

## 5. Limpieza

```bash
sudo poweroff
VBoxManage unregistervm "$VM" --delete
rm -rf "$VM_DIR" "$LAB_TMP"
```


## Ejecución 2026-12-29 (GPU en el anfitrión)

Ollama se quedó en el anfitrión con GPU y el modelo `llama3.1:8b`; se creó de nuevo la VM `lab-strix` con el bloqueo de salida salvo `10.0.2.2:11434` y la red interna de Docker (sin volcado de `iptables` fechado del 2026-12-29 en el lote). El lanzador base quedó con `STRIX_LLM=ollama/llama3.1:8b`, `LLM_API_BASE=http://10.0.2.2:11434`, `LLM_PREFLIGHT_TIMEOUT=180`, `LITELLM_LOCAL_MODEL_COST_MAP=True`, `LLM_STREAM_FIRST_EVENT_TIMEOUT=600`, `LLM_STREAM_TOTAL_TIMEOUT=1800`, `LLM_STREAM_IDLE_TIMEOUT=300` y `--max-turns 5` dentro de `timeout 1800`.

El primer intento (lanzado a las 13:29:31 UTC; `run.json` de 13:29:35 a 13:41:17) terminó en `failed`: 5 peticiones, 81 930 tokens de entrada, 1 052 de salida y 82 982 totales, con `coverage.json` en 0 superficies y `findings.sarif` con 0 resultados. Después se probaron rutas compatibles OpenAI contra `/v1/chat/completions`: `openai/llama3.1:8b` sin forzar `tool_choice` se interrumpió con 16 883 tokens (1 petición, `max_turns=4`); `litellm/openai/llama3.1:8b` sin `LLM_EXTRA_BODY` acabó en `failed` con 65 934 tokens (4 peticiones, `max_turns=4`); y `litellm/openai/llama3.1:8b` con `STRIX_FORCE_REQUIRED_TOOL_CHOICE=true` y `LLM_EXTRA_BODY={"tool_choice":"required"}` se interrumpió a los ~3 min 24 s sin contabilizar peticiones (`max_turns=3`). Las configuraciones exactas están en [`artefactos/2026-12-29/comandos-intentos.txt`](artefactos/2026-12-29/comandos-intentos.txt) y los logs y reportes en [`artefactos/2026-12-29/`](artefactos/2026-12-29/). La prueba directa de *tool calling* con Ollama del 2026-12-28 (`ping` devuelve `tool_calls`) está en la sección 4; del 2026-12-29 no se guardó una respuesta directa de `/v1/chat/completions`.
