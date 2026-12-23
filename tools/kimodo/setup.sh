#!/usr/bin/env bash
# Optional setup helper for Nourivex Raga's Kimodo Qwen (Text-to-Motion) backend.
# Checks GPU/VRAM first and asks for confirmation before building/downloading anything.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "=== Nourivex Raga: Kimodo Qwen (Optional Text-to-Motion) Setup ==="
echo

if ! command -v docker >/dev/null 2>&1; then
  echo "[ERROR] Docker tidak ditemukan. Instal Docker terlebih dahulu, atau gunakan tab Pose -> Muat GLB tanpa Kimodo."
  exit 1
fi

if command -v nvidia-smi >/dev/null 2>&1; then
  echo "[GPU terdeteksi]"
  nvidia-smi --query-gpu=name,memory.total,memory.used --format=csv,noheader
else
  echo "[PERINGATAN] nvidia-smi tidak ditemukan. Kimodo Qwen membutuhkan GPU NVIDIA (min ~1 GB VRAM pada mode Q4)."
fi

echo
echo "Ringkasan unduhan opsional:"
echo "  - Image Docker API (PyTorch + Kimodo + Qwen3-0.6B adapter)"
echo "  - Bobot model saat generasi pertama: ~1.27 GB (adapter 67 MB + Qwen3-Embedding-0.6B 1.2 GB)"
echo "  - Port API lokal: http://127.0.0.1:8001 (tidak bentrok dengan server web port 8000)"
echo "  - Base GLB otomatis ter-mount dari: $REPO_ROOT/output/base_body.glb"
echo

if [[ "${1:-}" != "--yes" && "${1:-}" != "-y" ]]; then
  read -r -p "Lanjutkan build & jalankan Kimodo Qwen opsional sekarang? [y/N] " ans
  if [[ ! "$ans" =~ ^[Yy]$ ]]; then
    echo "Dibatalkan. Nourivex Raga tetap berjalan normal tanpa Kimodo Qwen."
    exit 0
  fi
fi

echo "[1/2] Menyiapkan container Docker Kimodo Qwen di port 8001..."
docker compose -f "$SCRIPT_DIR/docker-compose.yml" up -d --build

echo "[2/2] Mengecek endpoint /health..."
sleep 2
curl -fsS http://127.0.0.1:8001/health || true
echo
echo "Selesai! Buka Nourivex Raga -> tab Pose -> klik 'Cek API'."
