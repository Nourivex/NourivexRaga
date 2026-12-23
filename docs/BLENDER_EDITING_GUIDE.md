# Blender Editing Guide (Male & Female Ready Files)

Guide for editing the separated base body and underwear assets in **Blender 5.2.6 LTS** while keeping full compatibility with **Nourivex Raga** (*3D Character Studio*).

> Original base mesh & rigging pipeline: **Kasper Olesen** (`kblood/CharacterCreator`, MakeHuman/MPFB CC0).
> Separated bald workspace files & editing workflow: **Nourivex** (2026).

---

## 1. Ready-to-Edit Files

Located in `build/blend/` (generated locally from `output/*.glb`):

| File | Gender Morph Active | Default Underwear | Hair | Origin |
|---|---|---|---|---|
| `build/blend/male_ready.blend` | `gender_male = 1.0` | `Cloth_briefs` | None (bald) | `(0, 0, 0)` |
| `build/blend/female_ready.blend` | `gender_female = 1.0` | `Cloth_panties`, `Cloth_bra` | None (bald) | `(0, 0, 0)` |

Both files have glTF importer placeholder `Icosphere` objects removed and include a neutral 3-point studio lighting setup.

### Collection Structure

- **`Character`:** `Body`, `Eyes`, `Eyebrows`, `Eyelashes`, `Teeth`, `Tongue`, `Armature` (53 bones).
- **`Underwear`:** Separate toggleable meshes (`Cloth_briefs` for male; `Cloth_panties` and `Cloth_bra` for female). You can safely hide or replace these while keeping the base body clean.
- **`Studio`:** Key/Fill/Rim lights and camera (excluded on GLB export).

---

## 2. Why Default Underwear Looks Jagged or Dark

From inspection of the shipped assets:
- `base_body.glb` (`base`): `14,517` verts / `26,756` tris.
- `clothing_briefs.glb`: `538` verts / `892` tris.
- `clothing_panties.glb`: `389` verts / `588` tris.
- `clothing_bra.glb`: `510` verts / `860` tris.

The default underwear meshes are generated directly from coarse body polygons with **zero edge thickness** and very dark default tints in `output/clothing.json` (`#2b2b30` for briefs, `#2a2630` for panties/bra), causing stair-stepped edges and dark, painted-on shading.

---

## 3. Recommended Fixes in Blender

1. **Hide or replace default underwear:**
   - Hide the original `Cloth_*` objects in the `Underwear` collection (or delete them once replaced).
   - Model clean briefs / bikini / bra meshes with smooth edge loops around the waistband, leg openings, and cup rims.
   - Add a **Solidify** modifier (`1.5 mm` to `2.5 mm`) plus subtle bevels along elastic bands so edges catch light cleanly.
   - For the female bra, keep slight clearance (`2-4 mm`) and smooth the cup surface so skin contours do not poke through.
2. **Weights & Rigging:**
   - Bind new garments to the existing **`Armature`** using **Data Transfer** (Vertex Groups from `Body` via Nearest Face Interpolated) so they move smoothly with animations and Pose Studio sliders.
3. **Preserve Morph Compatibility (If Keeping Live Sliders):**
   - Keep exact object names (`Body`, `Cloth_briefs`, `Cloth_panties`, `Cloth_bra`).
   - Keep the origin at **`(0, 0, 0)`** and apply no unapplied object scale (`Scale = 1, 1, 1`).
   - Do **not** permanently apply the 92 shape keys on `Body` if you still want body/face sliders to work in the web viewer.
4. **Brighter Default Colours (Optional):**
   - Update `colors.primary` and `colors.secondary` for `briefs`, `panties`, and `bra` inside `output/clothing.json` if you want lighter default swatches in the viewer.

---

## 4. Compatibility Roadmap (52-Bone Mixamo / Humanoit)

The current `CharacterCreator` rig uses MPFB's `game_engine` skeleton (**53 bones**: `Root`, `pelvis`, `spine_01..03`, `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`, 5 fingers x 3 segments, `neck_01`, `head`, `thigh_l/r`, `calf_l/r`, `foot_l/r`, `ball_l/r`).

When migrating to a **52-bone Mixamo / Humanoit** skeleton (`mixamorigHips`, `Spine`, `Spine1`, `Spine2`, etc.):
- Map bone names inside `web/animation/rig.js` or retarget clips in Blender before exporting.
- Keep `bone.quaternion` rest orientations clean so `web/pose_studio.js` continues driving head, spine, arm, and leg sliders accurately.
