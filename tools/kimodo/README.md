# Kimodo Qwen (Optional Text-to-Motion Backend)

Addon **opsional** di dalam repositori **Nourivex Raga** untuk menghasilkan animasi 3D dari teks (Text-to-Motion) langsung ke kerangka 53 tulang Raga.

> **Penting:** Fitur ini sepenuhnya **opsional**. Nourivex Raga berjalan normal tanpa mengunduh Kimodo maupun PyTorch. Pengguna tetap bisa memakai animasi prosedural bawaan atau tombol **Muat GLB** di tab **Pose**.

## Kredit & Lisensi
- Berbasis [ubaada/kimodo-qwen-adapter](https://github.com/ubaada/kimodo-qwen-adapter) (Apache-2.0) dengan model gerak beku [`nvidia/Kimodo-SOMA-RP-v1.2`](https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1.2).
- Tidak ada token rahasia atau bobot model yang disimpan di repositori ini. Bobot diunduh secara opsional saat pertama kali dijalankan.

## Kebutuhan Minimum
- GPU NVIDIA + NVIDIA Container Toolkit
- Mode default `--quant q4`: **~0.85 GB VRAM** (bobot adapter ~67 MB + Qwen3-Embedding-0.6B ~1.2 GB)
- Mode `bf16`: **~2.43 GB VRAM**

## Cara Menjalankan (Opsional)
Jalankan dari root repositori:

```bash
bash tools/kimodo/setup.sh
```

Atau langsung dengan Docker Compose (memakai port **`8001`** agar tidak bentrok dengan server web **`8000`**):

```bash
docker compose -f tools/kimodo/docker-compose.yml up -d
```

Setelah aktif, buka **Nourivex Raga → tab Pose → Text-to-Motion (Kimodo Qwen) → Cek API**.
Jika bobot model belum terunduh di cache Hugging Face, UI akan memberi tahu terlebih dahulu sebelum generasi pertama dimulai.

## Endpoint
- `GET /health` — status server, GPU/VRAM, dan apakah bobot model sudah terunduh (`models_cached`).
- `POST /animate` — satu langkah *prompt → `.glb` animasi ringan* (`glb_url: /files/<nama>.glb`) siap diputar langsung di viewport.
- `POST /generate` — menghasilkan file `.npz` mentah.
- `POST /bake` — menempelkan `.npz` ke `.glb` karakter.
- `GET /files/{filename}` — mengunduh artifact `.glb` / `.npz` dari `data/`.
