# Kimodo Qwen (Text-to-Motion) Guide

**Nourivex Raga** bundles an **optional**, self-contained **Kimodo Qwen** backend inside [`tools/kimodo/`](../tools/kimodo/). It turns plain-text motion prompts (for example, *"A person waves hello."*) into retargeted 3D animations that play directly on Raga's 53-bone skeleton.

> **100% Optional:** Nourivex Raga runs completely normally without Docker, PyTorch, or Kimodo model weights. Users who do not install Kimodo can still use all built-in procedural clips or load any animated `.glb` file via **Load GLB** in the **Pose** tab.

---

## How It Works

```mermaid
flowchart LR
    UI["Pose Tab\n(Text-to-Motion)"] -->|"GET /health"| Check{"Backend\n& Model Ready?"}
    Check -->|"Offline"| Setup["Show optional setup\nbash tools/kimodo/setup.sh"]
    Check -->|"Online, not cached"| Notice["Notify user (~1.27 GB)\nbefore first Generate"]
    Check -->|"Online & cached"| Gen["POST /animate\n(quant=q4 default)"]
    Gen --> API["tools/kimodo/api.py\n(127.0.0.1:8001, CORS)"]
    API --> Script["kimodo_glb.py\n(subprocess, frees VRAM)"]
    Script --> GLB["/files/raga_motion_*.glb\n(animation-only)"]
    GLB --> Player["web/kimodo_motion.js\n(THREE.AnimationMixer)"]
    File["Local .glb file\n(Load GLB button)"] --> Player
```

- **Zero external path dependency:** Everything lives inside `tools/kimodo/`.
- **Zero port conflict:** The API binds to **`127.0.0.1:8001`** on the host so it never clashes with the web viewer on **`http://127.0.0.1:8000/`**.
- **Built-in CORS:** `api.py` enables `CORSMiddleware` (configurable via `KIMODO_CORS_ORIGINS`).
- **On-demand VRAM usage:** `kimodo_glb.py` runs as a subprocess per request, so GPU memory is released as soon as generation finishes.
- **No secrets committed:** `HF_TOKEN` is read optionally from your environment and is never hardcoded.

---

## Hardware & Precision Matrix

| Mode (`--quant`) | Approx. Total VRAM | Quality | Recommended For |
|---|---:|---|---|
| **`q4` (default)** | **~0.85 GB** | Very high (weight-only NF4 + `bf16` compute) | Almost all NVIDIA GPUs (4 GB – 8 GB+ VRAM) |
| `bf16` | ~2.43 GB | Best speed & fidelity | GPUs with 6 GB+ free VRAM (e.g. RTX 4060) |
| `fp16` | ~2.43 GB | Similar to `bf16` | Older CUDA GPUs without native `bf16` |
| `q8` | ~1.5 GB | Lower across 50 diffusion steps | Testing only (prefer `q4` or `bf16`) |

**Model download size (first generation only):** ~**1.27 GB** total (`67 MB` Qwen3-0.6B adapter + `1.2 GB` `Qwen3-Embedding-0.6B` base), cached inside Docker volume `hf_cache`.

**Prerequisites:**
- NVIDIA GPU with up-to-date drivers
- Docker Engine + Docker Compose + [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html)

---

## Quick Setup (Optional)

Run from the root of the `NourivexRaga` repository:

```bash
bash tools/kimodo/setup.sh
```

The setup script will:
1. Check whether Docker and `nvidia-smi` are available and print your GPU / VRAM.
2. Summarize the optional download size and ports.
3. Ask for confirmation **`[y/N]`** before building the image or starting the container.
4. Start `raga-kimodo-api` on `http://127.0.0.1:8001` with `output/base_body.glb` mounted automatically (read-only).
5. Ping `http://127.0.0.1:8001/health` to verify readiness.

To skip the confirmation prompt:

```bash
bash tools/kimodo/setup.sh --yes
```

To manage the container manually with Docker Compose:

```bash
# Start in background
docker compose -f tools/kimodo/docker-compose.yml up -d

# View logs
docker compose -f tools/kimodo/docker-compose.yml logs -f

# Stop and free resources
docker compose -f tools/kimodo/docker-compose.yml down
```

---

## Using Text-to-Motion in Nourivex Raga

1. Open Nourivex Raga (`http://127.0.0.1:8000/`) and switch to the **Pose** tab.
2. Expand **Text-to-Motion (Kimodo Qwen)**.
3. Click **Check API** (`Cek API`):
   - **Backend offline:** Shows a neutral status (`Optional backend not running`) and the exact `bash tools/kimodo/setup.sh` command with a **Copy command** button.
   - **Backend online, weights not cached:** Shows GPU info and notifies you that ~1.27 GB will be downloaded on your first **Generate**.
   - **Backend online & ready:** Displays `Model ready` along with your GPU name and free VRAM.
4. Enter a motion prompt (English prompts generally give the best results, e.g. *"A person walks forward and waves hello."*).
5. Choose **Precision** (`Q4` default) and **Frames (30 fps)** (`30–600`, where `150` = 5 seconds).
6. Click **Generate** (`Buat Gerakan`). The backend runs `POST /animate`, bakes a lightweight animation-only `.glb`, and Nourivex Raga **automatically retargets and plays it** in the viewport.
7. Use **Play / Pause**, **Loop**, or **Stop** (clearing a clip pushes an entry onto the **Undo** stack with a toast notification).

### Loading a `.glb` Clip Without Running the API

You can always click **Load GLB** (`Muat GLB`) to play any humanoid animated `.glb` directly in the viewport:
- Exported from `kimodo_glb.py animate` or `kimodo_glb.py bake --anims-only`
- Any compatible animation `.glb` matching Raga's 53-bone names (`pelvis`, `spine_01..03`, `upperarm_l/r`, `thigh_l/r`, etc.)

---

## CLI Usage (Without Browser API)

If you prefer generating animations from the terminal (for batch pipelines or headless runs):

```bash
# One-step: animate an exported character GLB
python tools/kimodo/kimodo_glb.py animate \
  --glb raga_male.glb \
  --prompt "A person waves hello." \
  --out raga_motion_male.glb \
  --quant q4 --frames 150 --steps 50 --seed 42

# Two-step: generate reusable .npz motion once, bake onto any character later
python tools/kimodo/kimodo_glb.py generate \
  --prompt "A person walks forward confidently." \
  --out walk.npz --quant q4 --frames 150

python tools/kimodo/kimodo_glb.py bake \
  --glb raga_female.glb \
  --clip walk.npz \
  --out raga_female_walk.glb \
  --anims-only
```

Generated artifacts placed in `tools/kimodo/data/*.glb` and `*.npz` are git-ignored automatically.

---

## API Reference (`tools/kimodo/api.py`)

Default base URL: `http://127.0.0.1:8001` (configurable in the Pose tab and persisted under `localStorage` key `raga_kimodo_url`).

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Returns server status, GPU/VRAM info, and Hugging Face cache state (`models_cached`, `adapter_cached`, `qwen_cached`, `cache_size_mb`). |
| `POST` | `/animate` | One-step text-to-motion -> animation-only `.glb`. Returns `glb_url: "/files/<name>.glb"`, elapsed time, and file size. |
| `POST` | `/generate` | Generates raw `.npz` motion clip(s) into `DATA_DIR`. |
| `POST` | `/bake` | Bakes `.npz` clip(s) onto a rigged `.glb` (supports `anims_only: true` and optional `bone_map`). |
| `GET` | `/files/{filename}` | Safely serves generated `.glb` / `.npz` files inside `DATA_DIR` (blocks path traversal). |

Example `/animate` request:

```bash
curl -X POST http://127.0.0.1:8001/animate \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "A person waves hello.",
    "quant": "q4",
    "frames": 150,
    "steps": 50,
    "seed": 42,
    "anims_only": true
  }'
```

---

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `DATA_DIR` | `./data` (`/data` in Docker) | Directory where generated `.glb` and `.npz` clips are stored. |
| `HF_HOME` | `~/.cache/huggingface` | Hugging Face cache location checked by `GET /health`. |
| `HF_TOKEN` | *(empty)* | Optional token for gated Hugging Face downloads (never committed). |
| `DEFAULT_BASE_GLB` | `/app/base_body.glb` | Default rigged base GLB used by `POST /animate`. |
| `KIMODO_CORS_ORIGINS` | `*` | Comma-separated allowed CORS origins. |
| `KIMODO_TIMEOUT_SEC` | `900` | Subprocess timeout in seconds per generation job. |

---

## Troubleshooting

- **`Optional backend not running`:** Start the container with `bash tools/kimodo/setup.sh` or `docker compose -f tools/kimodo/docker-compose.yml up -d`.
- **Port `8001` already in use:** Change the host mapping in `tools/kimodo/docker-compose.yml` (e.g. `"127.0.0.1:8002:8000"`) and update the **API URL** input inside the **Pose** tab.
- **`Base rigged GLB not found`:** Make sure `output/base_body.glb` exists in your repo root before running Docker Compose.
- **No matching skeleton bones:** Ensure the `.glb` was exported from Nourivex Raga or uses compatible bone names.
- **Slow first generation:** Normal — Hugging Face downloads the ~1.27 GB Qwen3-Embedding-0.6B + adapter weights once and caches them in the `hf_cache` volume.

---

## Attribution & License

- **Kimodo Qwen adapter (`tools/kimodo/`):** Based on [`ubaada/kimodo-qwen-adapter`](https://github.com/ubaada/kimodo-qwen-adapter), licensed under **Apache-2.0**.
- **Base motion model:** Frozen [`nvidia/Kimodo-SOMA-RP-v1.2`](https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1.2) (downloaded optionally at runtime, never stored in this repo).
- **Nourivex Raga web integration (`web/kimodo_motion.js`):** Licensed under **GPL-3.0-or-later** alongside the rest of Nourivex Raga.
