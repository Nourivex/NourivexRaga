<div align="center">

# Nourivex Raga

**3D Character Studio** — realistic, engine-agnostic 3D character creator powered by Blender, glTF 2.0, and Three.js.

[![License: GPL-3.0-or-later](https://img.shields.io/badge/Code-GPL--3.0--or--later-2dd4bf?style=flat-square&labelColor=0d1112)](LICENSE)
[![Assets: CC0-1.0](https://img.shields.io/badge/Output_Assets-CC0--1.0-2dd4bf?style=flat-square&labelColor=0d1112)](LICENSE-NOTES.md)
[![Runtime: Three.js](https://img.shields.io/badge/Runtime-Three.js-edf3f2?style=flat-square&labelColor=0d1112)](web/)
[![Blender: 5.2 LTS](https://img.shields.io/badge/Build-Blender_5.2_LTS-edf3f2?style=flat-square&labelColor=0d1112)](docs/BLENDER_WORKFLOW.md)
[![Languages: EN | ID | ZH | DA](https://img.shields.io/badge/i18n-EN_%7C_ID_%7C_ZH_%7C_DA-edf3f2?style=flat-square&labelColor=0d1112)](web/i18n.js)
[![Kimodo Qwen: Optional](https://img.shields.io/badge/Text--to--Motion-Kimodo_Qwen_(Optional)-2dd4bf?style=flat-square&labelColor=0d1112)](docs/KIMODO_QWEN.md)

[Quick Start](#quick-start) • [Features](#features) • [Kimodo Qwen](#text-to-motion-kimodo-qwen-optional) • [Agent Control (MCP)](#agent-control-mcp) • [Documentation](#documentation) • [License](#license)

</div>

---

**Nourivex Raga** generates rigged, morph-driven 3D human characters in headless **Blender** (MPFB/MakeHuman) and exports clean **glTF 2.0 (`.glb`)** files paired with a JSON joint-offset sidecar. The included **Three.js Studio** drives body/face sliders, layered clothing, XPBD cloth physics, procedural animations, direct bone posing, optional **Kimodo Qwen** text-to-motion, and engine-ready exports right in the browser.

> **Attribution:** Original project created by **Kasper Olesen** ([`kblood/CharacterCreator`](https://github.com/kblood/CharacterCreator)). Studio UI, Obsidian & Teal identity (`#0d1112` / `#2dd4bf`), localization, Pose & Rig Studio, Studio Plus/MCP, clothing variants, and optional Kimodo Qwen integration by **Nourivex** (2026). See [docs/CHANGELOG_NOURIVEX.md](docs/CHANGELOG_NOURIVEX.md).

---

## Features

| Area | Highlights |
|---|---|
| **Studio UI (Obsidian & Teal)** | Glassmorphism inspector drawer (`300px`), vertical icon rail (`Body`, `Face`, `Style`, `Outfit`, `Pose`, `Export`), dockable left/right sidebar (`⇆`), live `EN \| ID \| ZH` switcher (`?lang=da` supported), search (`/`), Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`), saved characters, and toast notifications. |
| **Body & Face Morphs** | 53-bone humanoid rig (`game_engine`), 92 morph targets incl. 32 corrective morphs, male/female switch, 16 macro + 5 bipolar body sliders, 13 bipolar face sliders, female chest sliders + damped-spring physics, random blinking, and gaze tracking. |
| **Appearance & Hair** | Runtime PBR skin/iris/brow/lash/hair tinting (`KHR`/extras `tint.gain` contract), custom SSS skin shader in the viewer, and 8 swappable CC0 hair styles with optional shoulder collision. |
| **Layered Clothing & Cloth Physics** | On-demand garment catalog (t-shirts incl. **Raga Tee** & **Plain T-shirt**, jeans, shorts, skirt, shirt, hoodie, dress, jacket, trench coat, boots, shoes, briefs, panties & bra variants) with body-zone skin hiding and a 60 Hz XPBD cloth solver (Web Worker + sync fallback). |
| **Pose & Rig Studio** | 6 quick pose presets (`A-Pose`, `Relaxed`, `Contrapposto`, `Hero`, `Wave`, `Crouch`), 15 direct bone sliders (character-frame quaternion deltas), and procedural animation playback (`idle` + 3 variants, `walk`, `run`, `walk_back`, `strafe_left/right`, `jump`, `fall`, `land`). |
| **Text-to-Motion (Optional)** | Self-contained **Kimodo Qwen** addon in [`tools/kimodo/`](tools/kimodo/) with GPU/VRAM & model-cache detection, CORS-enabled FastAPI backend on port `8001`, one-step `.glb` generation, and local **Load GLB** clip playback with Undo. |
| **Engine-Ready Export & MCP** | Export baked or morph-target `.glb` (`raga_<sex>_<shape>[_anim].glb`), settings JSON, share links (`?character=`), and built-in zero-dependency **MCP server** (`npm run studio`). |

---

## Quick Start

Requires **HTTP** (not `file://`) because the studio loads ES modules and `.glb` assets.

### Linux / macOS

```bash
mkdir -p build/site
cp -r web/* build/site/
cp output/*.glb output/*.json build/site/
python3 -m http.server 8000 --directory build/site --bind 127.0.0.1
```

### Windows (PowerShell)

```powershell
New-Item -ItemType Directory -Force build\site | Out-Null
Copy-Item web\* build\site -Recurse -Force
Copy-Item output\*.glb, output\*.json build\site -Force
python -m http.server -d build\site 8000
```

Open **`http://127.0.0.1:8000/`** in your browser.

---

## Text-to-Motion: Kimodo Qwen (Optional)

Kimodo Qwen is bundled cleanly inside [`tools/kimodo/`](tools/kimodo/) and is **100% optional** — Nourivex Raga works fully without downloading Docker images, PyTorch, or model weights.

```bash
# Checks GPU/VRAM and asks for confirmation before building/downloading (~1.27 GB model weights)
bash tools/kimodo/setup.sh
```

Once started (port **`8001`**, no conflict with port `8000`), open **Pose → Text-to-Motion (Kimodo Qwen) → Check API** to inspect GPU/model readiness, generate animations from text, or load any `.glb` clip directly with **Load GLB**.

> Read the complete guide (architecture, VRAM table, API reference, CLI fallback, troubleshooting): **[docs/KIMODO_QWEN.md](docs/KIMODO_QWEN.md)**

---

## Agent Control (MCP)

Run the built-in zero-dependency studio server to let AI agents inspect, style, pose, screenshot, and export characters live:

```bash
npm run studio   # App + MCP endpoint at http://127.0.0.1:8765/ (override via RAGA_PORT)
```

Open **Settings** (gear icon in the icon rail) to copy the ready-to-use HTTP or stdio MCP configuration. The server binds to `127.0.0.1` only, checks `Host`/`Origin`, requires the token in `build/mcp-token`, and enforces child-age clothing rules.

**Available tools:** `raga_get_state`, `raga_list_options`, `raga_set_body`, `raga_set_appearance`, `raga_set_outfit`, `raga_apply_preset`, `raga_set_pose`, `raga_play_animation`, `raga_set_view`, `raga_screenshot`, `raga_export`, `raga_load_character`, `raga_undo`, `raga_reset`.

---

## Build Assets from Blender

Requires **Blender 5.2 LTS** with the **MPFB 2** extension installed (see [docs/BLENDER_WORKFLOW.md](docs/BLENDER_WORKFLOW.md)).

```bash
python3 blender/tools/fetch_mh_assets.py                    # Once: MakeHuman CC0 pack (~280 MB) -> build/mh_assets
blender -b --python blender/build_base.py -- output/base_body.glb
python3 blender/tools/check_glb.py                          # Must end with CHECK OK
node tools/make_colliders.mjs                               # Writes output/body_colliders.json
```

Optional verification & baking tools:

```bash
npm test                                                    # Run Node >= 22 test suite
node tools/sample_clips.mjs                                 # Sample procedural clips -> output/animations/*.json
node tools/check_anim_glb.mjs                               # Validate baked animated GLB
node tools/check_garment.mjs <id|path.glb> --bodies all     # Validate one garment against all rules
node tools/cloth_sim.mjs trenchcoat skirt                   # Headless cloth simulation report
node tools/cloth_integrity.mjs                              # Visible layer penetration audit (~12 min)
```

---

## Repository Structure

| Path | Description |
|---|---|
| `web/` | Three.js Studio UI, `character.js` morph/skeleton mapper, `humanoid.js` + `animation/`, `cloth/`, `pose_studio.js`, `kimodo_motion.js`, `i18n.js`, `studio_plus.js`. |
| `output/` | Built runtime assets (`base_body.glb`, `base_body.joints.json`, `hair_*.glb`, `clothing_*.glb`, `body_colliders.json`, `base_body_anim.glb`, JSON manifests). |
| `blender/` | Headless bpy build & baking scripts (`build_base.py`, `bake_clips.py`, `make_bras.py`, `make_panties.py`, `tools/`). |
| `tools/` | Node validation & cloth scripts, plus optional self-contained **`tools/kimodo/`** backend. |
| `mcp/` | Built-in zero-dependency MCP HTTP/stdio server (`npm run studio`). |
| `tests/` | Automated `node --test` suite (rig, morphs, animations, clothing, cloth physics, breast physics, MCP). |
| `docs/` | Complete user, Blender, Kimodo Qwen, export, clothing, and changelog documentation. |
| `build/` | Generated & git-ignored (`build/site/`, `build/blend/`, `build/mh_assets/`, `build/exports/`). |

---

## Documentation

| Guide | Contents |
|---|---|
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Studio UI walkthrough: tabs, languages, dockable sidebar, Pose Studio, camera/lighting, export. |
| [docs/KIMODO_QWEN.md](docs/KIMODO_QWEN.md) | **Complete Kimodo Qwen (Text-to-Motion) guide:** optional setup, VRAM matrix, API reference, CLI fallback, troubleshooting. |
| [docs/BLENDER_EDITING_GUIDE.md](docs/BLENDER_EDITING_GUIDE.md) | Editing separated bald `male_ready.blend` & `female_ready.blend` files in Blender 5.2 LTS. |
| [docs/BLENDER_WORKFLOW.md](docs/BLENDER_WORKFLOW.md) | Headless Blender + MPFB 2 build pipeline and troubleshooting. |
| [docs/EXPORT.md](docs/EXPORT.md) | glTF 2.0 export format, extras, tint contract, and engine import notes. |
| [docs/CLOTHING_GUIDE.md](docs/CLOTHING_GUIDE.md) | Building and validating new garments (`check_garment.mjs`). |
| [docs/CLOTH_SPEC.md](docs/CLOTH_SPEC.md) · [docs/CLOTH_RUNTIME.md](docs/CLOTH_RUNTIME.md) | Cloth data specification and 60 Hz XPBD runtime solver. |
| [docs/BREAST_PHYSICS.md](docs/BREAST_PHYSICS.md) | Sex switch, chest morph sliders, and damped-spring physics. |
| [docs/ANIMATION_PLAN.md](docs/ANIMATION_PLAN.md) · [docs/ANIMATION_CLIPS.md](docs/ANIMATION_CLIPS.md) | Canonical rig convention, procedural clips, and baking rules. |
| [docs/CHANGELOG_NOURIVEX.md](docs/CHANGELOG_NOURIVEX.md) | Full changelog of Nourivex modifications on top of upstream. |
| [docs/STATUS.md](docs/STATUS.md) | Technical status and baseline notes. |

---

## Colour Tint Contract

Tintable materials (`Skin`, `Iris`, `Eyebrow`, `Eyelash`, `Hair_*`) carry glTF material extras `{"tint": {"gain": g, "default": "#rrggbb"}}`. Textures are normalized at build time so setting `baseColor = tint (linear) * g` produces the exact chosen colour while keeping pores, lips, iris fibres, and hair strands intact.

## URL Parameters & Test Hooks

Common query parameters: `?lang=en|id|zh|da`, `?sex=male|female`, `?hair=<id>|none`, `?outfit=<ids>|none`, `?underwear=0|1`, `?anim=<clip>&animT=0.3&animSpeed=1.5`, `?idleVary=0|1`, `?cloth=0|1`, `?wind=0..1`, `?breast=0|1`, `?view=front|side|back|face|face34|torso|legs`, `?character=<base64url JSON>`.

Scripted runtime hooks: `window.__ready`, `window.__set(id, value)`, `window.__values()`, `window.__hairState()`, `window.__clothingState()`, `window.__cloth()`, `window.__breast()`, `window.__anim`, `window.__eyes`, `window.__view(name)`, `window.__export(options)`.

---

## License & Attribution

Full breakdown in [LICENSE-NOTES.md](LICENSE-NOTES.md).

- **Repository code:** **GPL-3.0-or-later** ([LICENSE](LICENSE)) — original Copyright © 2026 **Kasper Olesen** (`kblood/CharacterCreator`), modified and extended by **Nourivex** (2026). *(Commits prior to 2026-10-03 remain MIT for recipients who obtained them under MIT.)*
- **Generated assets (`output/`):** **CC0-1.0** — built from CC0 MakeHuman system assets and project-original generators (usable commercially without attribution).
- **MPFB 2:** GPL-3.0-or-later, invoked only inside Blender at build time (not bundled in the runtime).
- **Three.js:** MIT (third-party library, GPL-compatible).
- **Optional Kimodo Qwen addon (`tools/kimodo/`):** Based on [`ubaada/kimodo-qwen-adapter`](https://github.com/ubaada/kimodo-qwen-adapter) (**Apache-2.0**) with frozen [`nvidia/Kimodo-SOMA-RP-v1.2`](https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1.2) downloaded only when the user opts in.
