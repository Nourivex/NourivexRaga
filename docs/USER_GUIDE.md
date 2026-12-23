# Nourivex Raga User Guide

Guide for using **Nourivex Raga** (*3D Character Studio*), built on top of `kblood/CharacterCreator` (original author: Kasper Olesen).

---

## 1. Quick Start (Local Server)

The web viewer loads ES modules and `.glb` assets over HTTP (opening `index.html` via `file://` will not work).

1. Stage the latest web files and built assets (if not already staged):
   ```bash
   mkdir -p build/site
   cp -r web/* build/site/
   cp output/*.glb output/*.json build/site/
   ```
2. Start a local static HTTP server:
   ```bash
   python3 -m http.server -d build/site 8000
   ```
3. Open `http://localhost:8000/` in your browser.

> If you see stale styles or scripts after an update, perform a hard refresh (`Ctrl+Shift+R` / `Cmd+Shift+R`).

---

## 2. Studio Interface Overview

The viewer is organized into four main areas:

1. **Top Studio HUD:**
   - Brand badge (`R` mark + **Nourivex Raga** + *3D Character Studio*)
   - **Underwear** quick toggle (show/hide default briefs, panties, and bra)
   - **Show floor grid** quick toggle
2. **Side Inspector Drawer + Vertical Icon Rail:**
   - **Header controls:**
     - **Language switcher (`EN | ID | ZH`):** Switches the entire interface live without reloading. Default is English (`en`).
     - **Dock Left / Right (`⇆`):** Moves the sidebar between the right and left edges of the screen. The HUD, status banner, and camera bar mirror automatically.
     - **Hide / Show panel (`✕` / `☰ Controls`):** Collapses the inspector for a full-screen viewport preview.
   - **6 Workspace Tabs:**
     - **Body:** Sex switch (`Male` / `Female`), age, height, weight, muscle, proportions, and female-only chest controls (size, firmness, position, spacing, shape, breast physics).
     - **Face:** 13 bipolar facial detail sliders (nose, jaw, chin, cheekbones, eyes, lips, mouth width, ears, forehead) plus Blink and Gaze tracking (`Straight ahead`, `Follow camera`, `Follow mouse`).
     - **Style:** Skin colour, eye colour, hair style (8 CC0 styles + bald), hair colour, eyebrow colour, and shoulder-collision toggle.
     - **Outfit:** Swappable clothing slots (underwear, bra, top, bottom, shoes, outerwear), primary and detail colour pickers, cloth physics toggle, and wind slider.
     - **Pose:** Animation clip selector (`Idle`, `Walk`, `Run`, `Walk backward`, `Strafe left/right`, `Jump`, `Fall`, `Land`, idle variations), **Quick Poses** preset grid, and **Rig Adjustments** for 15 direct bone controls.
     - **Export:** Export configured character to `.glb` (baked shape or with 92 morph targets, rest pose or current frame, optional animations, texture resize, remove hidden skin, merge mesh), save/load `.json` presets, and copy share links.
   - **Footer:** **Reset all** button to restore default body, colours, toggles, hair, and outfit.
3. **Bottom Viewport Toolbar:**
   - **Camera presets:** `Front`, `3/4`, `Side`, `Back`, `Face`, `Torso`, `Legs`, `Reset`.
   - **Lighting presets:** `Studio`, `Warm`, `Cool`.
4. **Status Banner:** Shows loading progress, export feedback, or errors.

---

## 3. Browser Persistence (`localStorage`)

Your UI preferences are saved automatically in the browser:

| Key | Legacy Key (auto-migrated) | Values | Default | Description |
|---|---|---|---|---|
| `raga_lang` | `cc_lang` | `en`, `id`, `zh`, `da` | `en` | Active interface language. URL `?lang=` always overrides this. Legacy values are copied to `raga_lang` without deleting `cc_lang`. |
| `raga_dock` | `cc_dock` | `right`, `left` | `right` | Sidebar dock position. Legacy values are copied to `raga_dock` without deleting `cc_dock`. |

---

## 4. Pose & Rig Studio

Because the base model ships with a **53-bone MPFB `game_engine` rig**, the **Pose** tab provides both animation playback and direct pose editing:

- **Quick Poses:** One-click presets (`A-Pose`, `Relaxed`, `Contrapposto`, `Hero`, `Wave`, `Crouch`). Selecting a preset stops active clip playback so the pose holds cleanly.
- **Rig Adjustments:** 15 direct degree sliders covering:
  - Head (`turn`, `nod`, `tilt`)
  - Spine (`bend`, `twist`)
  - Left & Right Arms (`raise`, `swing`, `elbow`)
  - Left & Right Legs (`hip`, `knee`)
- **Reset tips:**
  - **Double-click** any slider or its label to reset that single control to `0` (works for Body, Face, and Rig sliders).
  - Click **Reset pose** to return all bone offsets to rest pose.

---

## 5. Useful URL Parameters

| Parameter | Example | Effect |
|---|---|---|
| `lang` | `?lang=id` | Sets language (`en`, `id`, `zh`, `da`). |
| `sex` | `?sex=female` | Starts with `male` or `female`. |
| `hair` | `?hair=none` | Sets hair style ID or `none` (bald). |
| `outfit` | `?outfit=tshirt,jeans,shoes` | Loads outfit by comma-separated IDs (`none` for naked). |
| `underwear` | `?underwear=0` | Disables default underwear at startup. |
| `cloth` | `?cloth=0` | Disables XPBD cloth simulation. |
| `wind` | `?wind=0.4` | Sets initial wind strength (`0` to `1`). |
| `anim` | `?anim=walk&animT=0.3` | Plays an animation clip (and optionally seeks + pauses). |
| `view` | `?view=face34` | Sets initial camera preset. |
| `character` | `?character=...` | Restores a saved/shared character preset. |

---

- **Export:** Default filenames now use the `raga_` prefix (`raga_<sex>_<shape>[_anim].glb` and `raga_<sex>.json`).

## 6. Credits

- **Original project:** Kasper Olesen (`kblood/CharacterCreator`) - GPL-3.0-or-later code, CC0-1.0 generated assets.
- **Nourivex Raga rebrand, Obsidian & Teal UI, localization, Pose Studio, and documentation:** Nourivex (2026).
