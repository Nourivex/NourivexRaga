"""Self-contained FastAPI wrapper around kimodo_glb.py for Nourivex Raga.

Runs kimodo_glb.py via subprocess per request so GPU VRAM is released as soon
as a generation job finishes and stays free while idle.

Features compared to upstream api.py:
- CORSMiddleware enabled for localhost browser access (configurable via KIMODO_CORS_ORIGINS)
- GET /health reports GPU/VRAM status AND whether Hugging Face model weights are cached
- POST /animate runs one-step text-to-motion -> animation-only .glb ready for Three.js
- GET /files/{filename} safely serves generated .glb/.npz artifacts inside DATA_DIR
"""

from __future__ import annotations

import asyncio
import os
from pathlib import Path
import subprocess
import sys
import time
from typing import Literal, Optional, Union

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
SCRIPT_PATH = BASE_DIR / "kimodo_glb.py"
DATA_DIR = Path(os.environ.get("DATA_DIR", str(BASE_DIR / "data"))).resolve()
HF_HOME = Path(os.environ.get("HF_HOME", str(Path.home() / ".cache" / "huggingface"))).resolve()
DEFAULT_BASE_GLB = os.environ.get("DEFAULT_BASE_GLB", "/app/base_body.glb")
SUBPROCESS_TIMEOUT_SEC = int(os.environ.get("KIMODO_TIMEOUT_SEC", "900"))

_raw_origins = os.environ.get("KIMODO_CORS_ORIGINS", "*")
CORS_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app = FastAPI(
    title="Nourivex Raga - Kimodo Qwen Adapter API",
    description="Optional subprocess-based HTTP wrapper for kimodo_glb.py (generate, bake & animate).",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Serialize GPU jobs so concurrent callers do not OOM VRAM.
_gpu_lock = asyncio.Lock()


class GenerateRequest(BaseModel):
    prompt: Union[str, list[str]] = Field(..., description="Text prompt(s) for motion generation.")
    out: Union[str, list[str]] = Field(..., description="Output .npz path(s) inside DATA_DIR.")
    adapter: str = Field(default="ubaada/kimodo-qwen3-0.6b-adapter")
    quant: Literal["bf16", "fp16", "q8", "q4"] = Field(default="q4")
    frames: int = Field(default=150, ge=1, le=900)
    steps: int = Field(default=50, ge=1, le=200)
    seed: int = Field(default=42)
    kimodo_repo: Optional[str] = Field(default=None)


class BakeRequest(BaseModel):
    glb: str = Field(..., description="Input rigged character .glb inside DATA_DIR.")
    clip: Union[str, list[str]] = Field(..., description="Input master .npz clip path(s) inside DATA_DIR.")
    out: str = Field(..., description="Output animated .glb path inside DATA_DIR.")
    bone_map: Optional[str] = Field(default=None)
    anims_only: bool = Field(default=False)


class AnimateRequest(BaseModel):
    prompt: str = Field(..., min_length=1, description="Text prompt for motion generation.")
    out: Optional[str] = Field(default=None, description="Optional output .glb filename inside DATA_DIR.")
    glb: Optional[str] = Field(default=None, description="Optional rigged character .glb filename inside DATA_DIR.")
    adapter: str = Field(default="ubaada/kimodo-qwen3-0.6b-adapter")
    quant: Literal["bf16", "fp16", "q8", "q4"] = Field(default="q4")
    frames: int = Field(default=150, ge=1, le=900)
    steps: int = Field(default=50, ge=1, le=200)
    seed: int = Field(default=42)
    anims_only: bool = Field(default=True, description="Strip mesh/textures and return lightweight animation-only GLB.")


def _as_list(value: Union[str, list[str]]) -> list[str]:
    return [value] if isinstance(value, str) else list(value)


def _resolve_data_path(raw: str) -> Path:
    p = Path(raw)
    resolved = p.resolve() if p.is_absolute() else (DATA_DIR / p).resolve()
    try:
        resolved.relative_to(DATA_DIR)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Path must be inside {DATA_DIR}: {raw}") from exc
    return resolved


def _check_model_cache() -> dict:
    """Check whether Hugging Face cache already contains Kimodo / Qwen weights (non-destructive)."""
    hub_dir = HF_HOME / "hub"
    adapter_cached = False
    qwen_cached = False
    kimodo_cached = False
    total_bytes = 0
    if hub_dir.is_dir():
        for entry in hub_dir.iterdir():
            name = entry.name.lower()
            if "kimodo-qwen" in name:
                adapter_cached = True
            if "qwen3-embedding" in name or "qwen3-0.6b" in name:
                qwen_cached = True
            if "kimodo-soma" in name or ("kimodo" in name and "qwen" not in name):
                kimodo_cached = True
        try:
            for f in hub_dir.rglob("*"):
                if f.is_file():
                    total_bytes += f.stat().st_size
        except OSError:
            pass
    return {
        "hf_home": str(HF_HOME),
        "models_cached": adapter_cached and qwen_cached,
        "adapter_cached": adapter_cached,
        "qwen_cached": qwen_cached,
        "kimodo_cached": kimodo_cached,
        "cache_size_mb": round(total_bytes / (1024 * 1024), 1),
    }


def _query_gpu() -> dict:
    try:
        res = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.used,memory.total,driver_version",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
        if res.returncode != 0 or not res.stdout.strip():
            return {"cuda_available": False, "gpus": [], "error": res.stderr.strip() or None}
        gpus = []
        for line in res.stdout.strip().splitlines():
            parts = [x.strip() for x in line.split(",")]
            if len(parts) >= 4:
                gpus.append(
                    {
                        "name": parts[0],
                        "vram_used_mb": int(parts[1]),
                        "vram_total_mb": int(parts[2]),
                        "driver_version": parts[3],
                    }
                )
        return {"cuda_available": bool(gpus), "gpus": gpus}
    except FileNotFoundError:
        return {"cuda_available": False, "gpus": [], "error": "nvidia-smi not found"}
    except Exception as exc:
        return {"cuda_available": False, "gpus": [], "error": str(exc)}


def _run_kimodo(cmd: list[str]) -> tuple[str, str, float]:
    start = time.monotonic()
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(BASE_DIR),
            capture_output=True,
            text=True,
            timeout=SUBPROCESS_TIMEOUT_SEC,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(
            status_code=504,
            detail=f"kimodo_glb.py timed out after {SUBPROCESS_TIMEOUT_SEC}s",
        ) from exc
    elapsed = round(time.monotonic() - start, 2)
    if proc.returncode != 0:
        raise HTTPException(
            status_code=500,
            detail={
                "error": "kimodo_glb.py failed",
                "returncode": proc.returncode,
                "elapsed_sec": elapsed,
                "stdout": proc.stdout[-4000:],
                "stderr": proc.stderr[-4000:],
            },
        )
    return proc.stdout, proc.stderr, elapsed


@app.get("/health")
def health() -> dict:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    gpu_info = _query_gpu()
    cache_info = _check_model_cache()
    base_glb = Path(DEFAULT_BASE_GLB)
    return {
        "status": "ok",
        "optional": True,
        "script_exists": SCRIPT_PATH.is_file(),
        "data_dir": str(DATA_DIR),
        "base_glb_available": base_glb.is_file(),
        **gpu_info,
        **cache_info,
    }


@app.get("/files/{filename}")
def get_file(filename: str):
    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Invalid filename")
    path = _resolve_data_path(filename)
    if not path.is_file():
        raise HTTPException(status_code=404, detail=f"File not found: {filename}")
    media_type = "model/gltf-binary" if path.suffix.lower() == ".glb" else "application/octet-stream"
    return FileResponse(path, media_type=media_type, filename=path.name)


@app.post("/generate")
async def generate(req: GenerateRequest) -> dict:
    prompts = _as_list(req.prompt)
    outs = _as_list(req.out)
    if not prompts:
        raise HTTPException(status_code=400, detail="prompt must not be empty")
    if len(prompts) != len(outs):
        raise HTTPException(status_code=400, detail="prompt count and out count must match")

    out_paths = [_resolve_data_path(o) for o in outs]
    for p in out_paths:
        p.parent.mkdir(parents=True, exist_ok=True)

    cmd = [sys.executable, str(SCRIPT_PATH), "generate"]
    for pr in prompts:
        cmd.extend(["--prompt", pr])
    for op in out_paths:
        cmd.extend(["--out", str(op)])
    cmd.extend(
        [
            "--adapter", req.adapter,
            "--quant", req.quant,
            "--frames", str(req.frames),
            "--steps", str(req.steps),
            "--seed", str(req.seed),
        ]
    )
    if req.kimodo_repo:
        cmd.extend(["--kimodo-repo", req.kimodo_repo])

    async with _gpu_lock:
        stdout, stderr, elapsed = await asyncio.to_thread(_run_kimodo, cmd)

    return {
        "status": "ok",
        "outputs": [str(p) for p in out_paths],
        "files": [f"/files/{p.name}" for p in out_paths if p.parent == DATA_DIR],
        "quant": req.quant,
        "frames": req.frames,
        "steps": req.steps,
        "seed": req.seed,
        "elapsed_sec": elapsed,
        "stdout": stdout.strip(),
        "stderr": stderr.strip(),
    }


@app.post("/bake")
async def bake(req: BakeRequest) -> dict:
    glb_path = _resolve_data_path(req.glb)
    if not glb_path.is_file():
        raise HTTPException(status_code=404, detail=f"Input GLB not found: {glb_path}")

    clip_paths = [_resolve_data_path(c) for c in _as_list(req.clip)]
    if not clip_paths:
        raise HTTPException(status_code=400, detail="clip must not be empty")
    for cp in clip_paths:
        if not cp.is_file():
            raise HTTPException(status_code=404, detail=f"Input clip not found: {cp}")

    out_path = _resolve_data_path(req.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    cmd = [sys.executable, str(SCRIPT_PATH), "bake", "--glb", str(glb_path)]
    for cp in clip_paths:
        cmd.extend(["--clip", str(cp)])
    cmd.extend(["--out", str(out_path)])
    if req.bone_map:
        bone_map_path = _resolve_data_path(req.bone_map)
        if not bone_map_path.is_file():
            raise HTTPException(status_code=404, detail=f"Bone map not found: {bone_map_path}")
        cmd.extend(["--bone-map", str(bone_map_path)])
    if req.anims_only:
        cmd.append("--anims-only")

    stdout, stderr, elapsed = await asyncio.to_thread(_run_kimodo, cmd)

    return {
        "status": "ok",
        "output": str(out_path),
        "glb_url": f"/files/{out_path.name}" if out_path.parent == DATA_DIR else None,
        "size_bytes": out_path.stat().st_size if out_path.is_file() else 0,
        "anims_only": req.anims_only,
        "elapsed_sec": elapsed,
        "stdout": stdout.strip(),
        "stderr": stderr.strip(),
    }


@app.post("/animate")
async def animate(req: AnimateRequest) -> dict:
    """One-step prompt -> animation-only .glb ready to play directly in Nourivex Raga."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d_%H%M%S")
    out_name = req.out or f"raga_motion_{stamp}.glb"
    out_path = _resolve_data_path(out_name)

    if req.glb:
        glb_path = _resolve_data_path(req.glb)
    else:
        glb_path = Path(DEFAULT_BASE_GLB)
    if not glb_path.is_file():
        raise HTTPException(
            status_code=404,
            detail=f"Base rigged GLB not found ({glb_path}). Mount output/base_body.glb or pass 'glb'.",
        )

    cmd = [
        sys.executable, str(SCRIPT_PATH), "animate",
        "--glb", str(glb_path),
        "--prompt", req.prompt,
        "--out", str(out_path),
        "--adapter", req.adapter,
        "--quant", req.quant,
        "--frames", str(req.frames),
        "--steps", str(req.steps),
        "--seed", str(req.seed),
    ]
    if req.anims_only:
        cmd.append("--anims-only")

    async with _gpu_lock:
        stdout, stderr, elapsed = await asyncio.to_thread(_run_kimodo, cmd)

    return {
        "status": "ok",
        "output": str(out_path),
        "glb_url": f"/files/{out_path.name}",
        "size_bytes": out_path.stat().st_size if out_path.is_file() else 0,
        "anims_only": req.anims_only,
        "quant": req.quant,
        "frames": req.frames,
        "steps": req.steps,
        "seed": req.seed,
        "elapsed_sec": elapsed,
        "stdout": stdout.strip(),
        "stderr": stderr.strip(),
    }
