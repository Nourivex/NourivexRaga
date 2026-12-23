# Changelog - Nourivex Raga

All modifications listed here were made by **Nourivex** on top of the original **`kblood/CharacterCreator`** repository created by **Kasper Olesen**. Original copyright notices, GPL-3.0-or-later licensing, and CC0-1.0 asset attribution are fully preserved.

---

## [Nourivex Raga] - 2026-12-23

### Rebrand & Visual Identity
- Renamed application to **Nourivex Raga** (short name: **Raga**, tagline: **"3D Character Studio"**).
- Applied the **Obsidian & Teal** studio theme (`#0d1112` base, `#2dd4bf` single accent) while keeping the 3D viewport background neutral grey (`#22252c`).
- Added geometric `R` brand badge to the HUD, updated `<title>` and panel header.
- Updated default export filenames from `character_*` to `raga_*` (`raga_<sex>_<shape>[_anim].glb`, `raga_<sex>.json`).
- Migrated browser persistence keys non-destructively from `cc_lang` / `cc_dock` to `raga_lang` / `raga_dock` (preserving legacy keys in `localStorage`).

### Added
- **Centralized Multi-Language System (`web/i18n.js`):**
  - Default language changed to **English (`en`)** instead of Danish (`da`).
  - Full UI translations added for **Bahasa Indonesia (`id`)** and **Simplified Chinese (`zh`)**, while keeping **Danish (`da`)** supported via `?lang=da`.
  - Translated all 8 hair style labels, 6 clothing slot labels, and 14 clothing item labels without requiring a Blender rebuild.
  - Added live language switching (`EN | ID | ZH`) with `localStorage` persistence (`cc_lang`).
  - Added `window.__set('lang', code)` hook for scripted testing.
- **Humanoit-Inspired Dark Studio UI (`web/ui.css`, `web/index.html`):**
  - Vertical right-edge **Icon Rail** (`58px`) paired with a clean glassmorphism **Inspector Drawer** (`300px`).
  - Six focused workspaces: `Body`, `Face`, `Style`, `Outfit`, `Pose`, `Export`.
  - **Top-Left Studio HUD** with brand badge, quick **Underwear** toggle, and **Show floor grid** toggle.
  - **Bottom Floating Toolbar** with expanded camera presets (`Front`, `3/4`, `Side`, `Back`, `Face`, `Torso`, `Legs`, `Reset`) and lighting mood presets (`Studio`, `Warm`, `Cool`).
  - **Dockable Sidebar (`⇆`):** Switch the sidebar between **right** and **left** sides with automatic HUD/toolbar mirroring and `localStorage` persistence (`cc_dock`).
  - Double-click reset on sliders and bipolar center markers (`0.00`) for `-1..+1` ranges.
- **Pose & Rig Studio (`web/pose_studio.js`):**
  - Added **Quick Poses** grid (`A-Pose`, `Relaxed`, `Contrapposto`, `Hero`, `Wave`, `Crouch`).
  - Added **Rig Adjustments** panel with 15 direct bone sliders (head, spine, arms, elbows, hips, knees) applying character-frame quaternion deltas cleanly after `animator.update()`.
  - Added **Reset pose** control.
- **Separated Bald Blender Editing Workspaces:**
  - Prepared clean, origin-centered (`0, 0, 0`), hair-free files in `build/blend/`:
    - `male_ready.blend` (male base + `Cloth_briefs` + 53-bone rig + 92 shape keys)
    - `female_ready.blend` (female base + `Cloth_panties` & `Cloth_bra` + 53-bone rig + 92 shape keys)
  - Stripped glTF importer placeholder `Icosphere` bone display meshes.
- **Professional Documentation:**
  - Updated `README.md` with clear Nourivex attribution alongside Kasper Olesen's original authorship.
  - Added `docs/USER_GUIDE.md`, `docs/BLENDER_EDITING_GUIDE.md`, and `docs/CHANGELOG_NOURIVEX.md`.

### Changed
- Updated `web/clothing.js` and `web/export/exporter.js` to consume centralized `web/i18n.js` and expose `refreshLabels()` for live language updates.
- Moved **Reset all** button into a sticky panel footer.
- Improved responsive layout for mobile viewports.

### Verified
- `node --check` passed on `web/i18n.js`, `web/pose_studio.js`, `web/main.js`, `web/clothing.js`, and `web/export/exporter.js`.
- i18n key parity check: `0` missing keys across `id`, `zh`, and `da`.
- `npm test`: `229 pass`, `0 fail`, `1 skipped`, `2 todo` (known upstream faults in `tests/visual_probes.test.mjs`).
- `tests/clothing.test.mjs`: `14 pass`, `0 fail`.

---

## [Nourivex Raga] - 2026-12-23 (Kimodo Qwen Text-to-Motion Integration)

### Added
- **Kimodo Qwen Text-to-Motion client & GLB clip player (`web/kimodo_motion.js`):**
  - Added **Text-to-Motion (Kimodo Qwen)** section inside the `Pose` tab (`web/main.js`, `web/ui.css`).
  - Supports local `kimodo-qwen-adapter` (`api.py`) health check (`GET /health`) and generation (`POST /generate`) with configurable API URL (default `http://127.0.0.1:8001` to avoid conflicting with the static server on port `8000`, saved under `localStorage` key `raga_kimodo_url`).
  - Supports precision selector (`q4` default, `bf16`, `fp16`, `q8`) and frame count (`30..600`, 30 fps).
  - Supports loading baked animated `.glb` clips (`raga_*.glb` or `kimodo_glb.py bake --anims-only`) directly onto the live 53-bone skeleton via `THREE.AnimationMixer` with automatic track retargeting (`retargetClipToRig`).
  - Playback controls for custom clips: `Play`/`Pause`, `Loop`, and `Stop` with **Undo** support (toast + `undoStack` snapshot).
  - Clear offline/CORS error handling with automatic **CLI fallback command** (`python kimodo_glb.py animate ...` / `bake ...`) and one-click `Copy CLI`.
- **i18n parity (`web/i18n.js`):**
  - Added 21 new keys for Kimodo Qwen across `en`, `id`, `zh`, and `da`.
- **Clothing variants committed (`f70697f`):**
  - `tshirt_raga`, `tshirt_plain`, `bra_plunge_smooth`, `bra_ribbed_full`, `panty_ribbed_full`, `panty_smooth_low`, plus `{ cache: 'no-store' }` catalog fetches in `web/main.js`.

### Environment Evaluation (Kimodo Qwen)
- Local GPU: **NVIDIA GeForce RTX 4060** (8188 MiB VRAM total, ~7.1 GB free) — ready for `--quant q4` (< 1 GB VRAM) and `bf16` (~2.43 GB VRAM).
- Docker image `kimodo-qwen-adapter-kimodo-api:latest` is already built locally.
- Note: `~/Tools/kimodo-qwen-adapter/docker-compose.yml` binds port `8000` by default; map it to `8001` when running alongside the Nourivex Raga static server (`http://localhost:8000/`).

### Self-Contained Optional Bundle (`tools/kimodo/`)
- Bundled optional Kimodo Qwen backend directly inside the repository (`tools/kimodo/`) with zero external `~/Tools/` path dependency and zero hardcoded tokens (`HF_TOKEN` read from env).
- Upgraded `tools/kimodo/api.py`: built-in `CORSMiddleware`, `GET /health` with Hugging Face cache detection (`models_cached`, `adapter_cached`, `qwen_cached`, `cache_size_mb`), one-step `POST /animate` returning playable animation-only `glb_url`, and safe `GET /files/{filename}` serving.
- Added `tools/kimodo/docker-compose.yml` (port `127.0.0.1:8001:8000`, auto-mounts `output/base_body.glb`), interactive `tools/kimodo/setup.sh` (checks GPU/VRAM and asks confirmation before building/downloading), and `tools/kimodo/README.md` (Apache-2.0 attribution).
- Updated `web/kimodo_motion.js`, `web/main.js`, and `web/i18n.js` to check model readiness first: clearly distinguishes offline optional backend (`bash tools/kimodo/setup.sh`), backend online without cached weights (~1.27 GB notice), and ready state with automatic `/animate` playback.
