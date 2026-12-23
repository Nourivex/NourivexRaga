// SPDX-License-Identifier: GPL-3.0-or-later
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  SLIDERS, applySliders, applySkeleton, validateMorphs, applyTints, characterMeshes, bindToSkeleton, materialRole,
  sliderInfluences, SEXES, sexOf, genderOfSex, defaultValues, breastGate,
} from './character.js';
import { createBreastPhysics, breastMotionScale, combineSupport, zeroWeights, DYN_MORPHS } from './breastphysics.js';
import { createHumanoid } from './humanoid.js';
import { createAnimator, SPEED_MIN, SPEED_MAX } from './animation/animator.js';
import { CLIPS } from './animation/clips.js';
import { createIdleVariation } from './animation/idlevary.js';
import { createEyeLife, applyMorphWeights } from './eyelife.js';
import { upgradeSkin, upgradeHair, upgradeCornea, setSkinParams, hairUniforms, createHairCollider } from './materials.js';
import { createClothing } from './clothing.js';
import { createClothRuntime } from './cloth/runtime.js';
import { createExporter } from './export/exporter.js';
import { createPoseStudio } from './pose_studio.js';
import {
  KIMODO_QUANTS, getSavedKimodoUrl, saveKimodoUrl, buildCliCommand,
  createKimodoPlayer, checkKimodoHealth, generateKimodoMotion,
} from './kimodo_motion.js';
import { createAgentCommands } from './agent_commands.js';
import { createBridge } from './bridge.js';
import { createStudioPlus } from './studio_plus.js';
import { SWITCHER_LANGS, getInitialLang, saveLang, translate, getHairLabel, normalizeLang } from './i18n.js';

window.__booted = true;
const params = new URLSearchParams(location.search);

// ---- i18n (en default, saved in localStorage; ?lang= takes precedence) ----
let lang = getInitialLang(params);
document.documentElement.lang = lang;
const t = k => translate(lang, k);
const i18nHooks = [];
const onLangChange = fn => i18nHooks.push(fn);

const statusEl = document.getElementById('status');
function setStatus(msg, isError = false) {
  statusEl.textContent = msg || '';
  statusEl.className = isError ? 'error' : '';
}

// ---- renderer, lighting ----
// Neutral tone mapping keeps picked colours close to what the colour inputs show; the RoomEnvironment
// (generated, no download) gives image-based light + reflections for skin, eyes and hair; one soft shadow.
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a2d34);
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
}
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 50); cam.position.set(0, 1.1, 4);
const ctl = new OrbitControls(cam, renderer.domElement); ctl.target.set(0, 0.9, 0);
let lastManualCamAt = -1e9;
let camAnim = null;
ctl.addEventListener('start', () => { lastManualCamAt = performance.now(); camAnim = null; });
function updateCameraOffset() {
  const shell = document.getElementById('ui-shell');
  const isMobile = innerWidth <= 720;
  const open = shell && !shell.classList.contains('collapsed');
  if (!open || isMobile) {
    cam.clearViewOffset();
    document.documentElement.style.setProperty('--viewport-cx', '50%');
  } else {
    const panelW = shell.getBoundingClientRect().width + 12;
    const isLeft = document.body.classList.contains('dock-left');
    const shift = isLeft ? -panelW / 2 : panelW / 2;
    cam.setViewOffset(innerWidth, innerHeight, shift, 0, innerWidth, innerHeight);
    document.documentElement.style.setProperty('--viewport-cx', `${Math.round(innerWidth / 2 - shift)}px`);
  }
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
}
const hemi = new THREE.HemisphereLight(0xffffff, 0x444455, 0.9);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e8, 2.2); key.position.set(2, 3.2, 3);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 2.6, bottom: -0.2, near: 0.5, far: 10 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
scene.add(key);
const rim = new THREE.DirectionalLight(0xdde6ff, 0.8); rim.position.set(-2.5, 2.5, -2.5); scene.add(rim);
const gridHelper = new THREE.GridHelper(4, 16, 0x555555, 0x333333);
scene.add(gridHelper);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.28 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = 0.001; ground.receiveShadow = true; scene.add(ground);

const LIGHT_PRESETS = {
  studio: { bg: 0x22252c, hemi: [0xffffff, 0x444455, 0.9], key: [0xfff4e8, 2.2], rim: [0xdde6ff, 0.8], env: 0.55 },
  warm:   { bg: 0x26211e, hemi: [0xffe7cf, 0x4a3b32, 0.9], key: [0xffd8b0, 2.4], rim: [0xffb784, 0.75], env: 0.5 },
  cool:   { bg: 0x1b2029, hemi: [0xdce9ff, 0x2f3a4d, 0.9], key: [0xe6f0ff, 2.1], rim: [0x7eb6ff, 1.1], env: 0.55 },
};
let activeLightPreset = 'studio';
const lightBtns = {};
function setLightPreset(id) {
  const p = LIGHT_PRESETS[id];
  if (!p) return;
  activeLightPreset = id;
  scene.background.setHex(p.bg);
  hemi.color.setHex(p.hemi[0]); hemi.groundColor.setHex(p.hemi[1]); hemi.intensity = p.hemi[2];
  key.color.setHex(p.key[0]); key.intensity = p.key[1];
  rim.color.setHex(p.rim[0]); rim.intensity = p.rim[1];
  scene.environmentIntensity = p.env;
  for (const [k, b] of Object.entries(lightBtns)) b.classList.toggle('active', k === id);
}

// ---- state ----
// Default tints == DEFAULTS in blender/build_base.py (also stored as glTF material extras tint.default).
const DEFAULT_TINTS = { skin: '#c99a80', hairColor: '#3b2a1e', browColor: '#3b2a1e', eyeColor: '#4a2f19', lashes: '#1c1510' };
// Eye life + hair collision toggles. Screenshots (?shot) are deterministic: no blink, eyes straight ahead,
// unless ?blink=1 / ?look=camera|mouse ask for it.
const LOOK_MODES = ['off', 'camera', 'mouse'];
const DEFAULT_TOGGLES = {
  blink: params.has('shot') ? params.get('blink') === '1' : params.get('blink') !== '0',
  look: LOOK_MODES.includes(params.get('look')) ? params.get('look') : (params.has('shot') ? 'off' : 'camera'),
  hairCollide: params.get('hairCollide') !== '0',
  // cloth simulation of garments with cloth data (coat, skirt): ?cloth=0 turns it off, ?wind=0..1
  cloth: params.get('cloth') !== '0',
  wind: Math.min(1, Math.max(0, +params.get('wind') || 0)),
  // breast physics (female only, docs/BREAST_PHYSICS.md): ?breast=0 turns it off
  breastPhysics: params.get('breast') !== '0',
  // idle variation (web/animation/idlevary.js): now and then one idle variant while idle; off under ?shot unless
  // ?idleVary=1 (then seeded with ?idleSeed, default 1, so screenshots stay deterministic)
  idleVary: params.has('shot') ? params.get('idleVary') === '1' : params.get('idleVary') !== '0',
};
// Body defaults (web/character.js defaultValues): male, every other slider at its default. ?sex=female|male|0|1.
const DEFAULT_BODY = defaultValues();
const values = { ...DEFAULT_TINTS, ...DEFAULT_TOGGLES, hair: null, ...DEFAULT_BODY };
if (params.has('sex') && genderOfSex(params.get('sex')) !== null) values.gender = genderOfSex(params.get('sex'));
let body = null, joints = null, animator = null, humanoid = null, parts = [], cloth = null, idleVary = null;
const eyeLife = createEyeLife({ blink: values.blink });
const colliders = new Map();                   // hair mesh -> createHairCollider()
const bodyValues = () => Object.fromEntries(SLIDERS.map(s => [s.id, values[s.id]]));
const tints = () => ({ skin: values.skin, hair: values.hairColor, brows: values.browColor, eyes: values.eyeColor, lashes: values.lashes });

// Order matters: applySkeleton moves bone positions for the new body, then the animator re-measures
// that skeleton (leg length, hip height, feet) so the clips adapt. The animator only writes rotations
// and the scene-root offset, so it never fights applySkeleton. Every part (eyes, brows, teeth, hair ...)
// shares the body's skeleton and carries the same morph targets, so it follows sliders and animation.
function update() {
  if (!body) return;
  for (const m of parts) applySliders(m, values);
  if (joints) applySkeleton(body, joints, values);
  animator?.bodyChanged();
  animator?.setArmClearance(clothing.armClearance(sliderInfluences(bodyValues())));   // room for a coat that stands off the waist
  applyTints(body.parent || body, tints());
  setSkinParams({ gender: values.gender });
  syncSexUI();
  // hair collision radii are measured in the rest pose with the current morphs (never changes the rest pose)
  // (+ the back of the worn garments: long hair lies on a hood / collar, not inside it)
  const garments = parts.filter(m => m.visible && m.name.startsWith('Cloth_'));
  for (const c of colliders.values()) c.calibrate(garments);
  hairUniforms.ccCollide.value = values.hairCollide ? 1 : 0;
  eyeLife.setBlinkEnabled(values.blink);
  if (cloth) {
    if (cloth.enabled !== values.cloth) cloth.setEnabled(values.cloth);
    cloth.setWind(values.wind);
  }
  syncClothControlsUI();
}

// Material upgrades (web/materials.js): skin SSS/pores/areola, hair gradient/hairline/collision, cornea
// catchlight. They replace the glTF material by a MeshPhysicalMaterial with the same maps/colour/userData,
// so the tint helpers keep working. A failing upgrade keeps the plain glTF material.
async function upgradeMaterials(root, parser) {
  const jobs = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const mats = [].concat(o.material);
    mats.forEach((m, k) => {
      if (!m) return;
      const role = materialRole(m.name);
      const swap = nm => { if (Array.isArray(o.material)) o.material[k] = nm; else o.material = nm; };
      try {
        if (role === 'skin') {
          const ri = m.userData?.ccRegions?.index;
          jobs.push((ri !== undefined && parser ? parser.getDependency('texture', ri) : Promise.resolve(null))
            .catch(e => { console.warn('[viewer] skin region texture unavailable', e); return null; })
            .then(tex => swap(upgradeSkin(m, tex))));
        } else if (role === 'hair') swap(upgradeHair(m, o.geometry));
        else if (m.name === 'Cornea') upgradeCornea(m);
      } catch (e) { console.warn('[viewer] material upgrade failed for', m.name, e); }
    });
  });
  await Promise.all(jobs);
}

// Render settings glTF cannot express. Alpha-masked cards (hair, brows, lashes) use alpha-to-coverage
// (smooth edges with MSAA, no sorting); the cornea is a thin clear shell.
function setupMaterials(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      const role = materialRole(m.name);
      if (role === 'hair' || role === 'brows' || role === 'lashes') {
        m.alphaToCoverage = true; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide;
        if (role !== 'hair') o.castShadow = false;
      }
      if (m.name === 'Cornea') { m.envMapIntensity = 0.7; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 2; }
      if (m.name === 'Eye' || m.name === 'Iris') o.castShadow = false;
      m.needsUpdate = true;
    }
  });
}

function attachPart(m) {
  if (m !== body) bindToSkeleton(m, body.skeleton, body.bindMatrix);
  m.frustumCulled = false;
  if (!parts.includes(m)) parts.push(m);
}

// Joint sidecar is optional: without it the skeleton simply stays in bind pose.
const jointsReady = fetch('./base_body.joints.json')
  .then(r => (r.ok ? r.json() : null))
  .then(j => { if (j && j.morphs) joints = j; else console.info('[viewer] no joints sidecar, skeleton not adjusted'); })
  .catch(e => console.info('[viewer] joints sidecar unavailable:', e.message));
// Hair manifest is optional too: without it the hair controls stay hidden.
const hairReady = fetch('./hair.json', { cache: 'no-store' })
  .then(r => (r.ok ? r.json() : null))
  .catch(() => null);
// Clothing catalog is optional as well (web/clothing.js; clothing.json + clothing_<id>.glb, loaded on demand).
const clothingReady = fetch('./clothing.json', { cache: 'no-store' })
  .then(r => (r.ok ? r.json() : null))
  .catch(() => null);
// Body colliders for the cloth simulation (tools/make_colliders.mjs); without them the cloth only hits the floor.
const collidersReady = fetch('./body_colliders.json')
  .then(r => (r.ok ? r.json() : null))
  .catch(() => null);

const loader = new GLTFLoader();
function updateRangeFill(r, defVal = 0) {
  const min = +r.min, max = +r.max, val = +r.value, span = max - min || 1;
  const pDef = ((defVal - min) / span) * 100;
  const pVal = ((val - min) / span) * 100;
  r.style.setProperty('--fill-start', `${Math.min(pDef, pVal)}%`);
  r.style.setProperty('--fill-end', `${Math.max(pDef, pVal)}%`);
}
function isMinor() {
  return (values.age ?? 0) < -0.15;
}
let wasMinor = false;
function enforceMinorRules() {
  const minor = isMinor();
  if (minor && !wasMinor && body && clothing.catalog) {
    // clothing.js applies the dressed-child rule (coverMinor) to every outfit change
    clothing.setOutfit(clothing.worn());
  }
  wasMinor = minor;
  if (typeof uwBtn !== 'undefined') uwBtn.hidden = minor;
  clothing.syncUI?.();
}

const clothing = createClothing({
  loader, getLang: () => lang, t, setStatus,
  getBody: () => body,
  addPart: m => { if (!parts.includes(m)) parts.push(m); },
  getSex: () => sexOf(values),                     // default underwear per sex (briefs / bra + briefs)
  isMinor,
  underwear: params.get('underwear') !== '0',     // ?underwear=0: no default underwear
  onChange: () => { update(); cloth?.reset(); },   // outfit changed: every garment restarts from its skinned pose
});
let exporterRef = null;
const poseStudio = createPoseStudio(() => body);
let syncKimodoUI = () => {};
const kimodoPlayer = createKimodoPlayer({
  getBody: () => body,
  onStateChange: () => syncKimodoUI(),
});
setStatus(t('loading'));
loader.load('./base_body.glb', async g => {
  // Hide raw GLB mesh until morph targets are reset to neutral so no deformed frame flashes
  g.scene.visible = false;
  scene.add(g.scene);
  const meshes = characterMeshes(g.scene);
  body = meshes.find(m => m.name === 'Body') ?? null;
  if (!body) g.scene.traverse(o => { if (o.isSkinnedMesh && !body) body = o; });   // old GLBs
  if (!body) { setStatus(t('noBody'), true); return; }
  body.frustumCulled = false;
  parts = [body];
  for (const m of meshes) attachPart(m);
  await upgradeMaterials(g.scene, g.parser);
  setupMaterials(g.scene);
  const missing = validateMorphs(body);
  setStatus(missing.length ? `${t('missingMorphs')} ${missing.join(', ')}` : '', missing.length > 0);
  await jointsReady;
  window.__body = body;
  window.__joints = joints;
  window.__parts = parts;
  // glTF export + settings save / load / share (web/export/exporter.js, docs/EXPORT.md); created before the clothing
  // hides body zones (it keeps the full body index for its 'keep hidden skin' option)
  const exporter = createExporter({
    getLang: () => lang, t, ui, before: null, setStatus, getBody: () => body, getParts: () => parts, values, bodyValues,
    getHumanoid: () => humanoid, getAnimator: () => animator, clothing, getHairManifest: () => hairManifest,
    set: (k, v) => window.__set(k, v),
    onSectionCreated: () => applyActiveTab(),
  });
  exporterRef = exporter;
  update();                                   // first applySkeleton at rest
  initEyeRig();                               // head rest rotation for the gaze frame (before any clip plays)
  initBreastRig();                            // chest rest rotation for the breast physics frame
  poseStudio.snapshotRest();                  // rest rotations for manual rig pose sliders
  try {
    initAnimation();                          // createHumanoid snapshots the rest rotations
  } catch (e) {                               // a rig the animator cannot use must not break the sliders
    console.error('[viewer] animation disabled:', e);
    animator = null; humanoid = null;
    setStatus(`${statusEl.textContent ? statusEl.textContent + '\n' : ''}${t('animError')} ${e?.message || e}`, true);
  }
  await initHair();
  initCloth(await collidersReady);
  // ?outfit=tshirt,jeans (ids from clothing.json; the default underwear of the sex is added unless the list has an
  // underwear item or ?underwear=0); ?outfit=none or ?outfit= = naked; no ?outfit: default underwear only
  await clothing.init(clothingReady, secClothes, params.has('outfit') ? params.get('outfit') : null);
  if (params.has('view')) setView(params.get('view'));
  buildClothUI();
  // ?character=<base64url JSON | JSON | .json URL>: restore a saved / shared character (web/export/util.js)
  if (params.has('character')) await exporter.restoreFromUrl(params.get('character'));
  updateCameraOffset();
  g.scene.visible = true;
  if (!statusEl.classList.contains('error')) setStatus('');
  window.__ready = true;
  studioPlus.refresh();
}, xhr => {
  if (xhr.lengthComputable) {
    const pct = Math.round(100 * xhr.loaded / xhr.total);
    setStatus(pct >= 100 ? t('preparingChar') : `${t('loading')} ${pct}%`);
  }
}, err => {
  console.error('[viewer] GLB load failed', err);
  setStatus(`${t('glbError')}\n${err?.message || err?.target?.statusText || ''}`.trim(), true);
});

// ---- hair: one small GLB per style (hair.json), loaded on demand and cached ----
let hairManifest = null, hairToken = 0, hairPending = null;
const hairCache = new Map();                   // id -> [meshes] (bound to the body skeleton)

function showHair(id) {
  for (const [k, ms] of hairCache) for (const m of ms) m.visible = k === id;
}

async function loadHair(id) {
  if (hairCache.has(id)) return hairCache.get(id);
  const style = hairManifest.styles.find(s => s.id === id);
  if (!style) throw new Error(`unknown hair style ${id}`);
  const g = await loader.loadAsync(`./${style.file}`);
  const ms = characterMeshes(g.scene);
  if (!ms.length) throw new Error(`${style.file}: no skinned mesh`);
  const holder = body.parent;
  for (const m of ms) {
    // same space as the body in the source .blend: put it next to the body with the body's local transform
    m.removeFromParent();
    m.position.copy(body.position); m.quaternion.copy(body.quaternion); m.scale.copy(body.scale);
    holder.add(m);
    const r = bindToSkeleton(m, body.skeleton, body.bindMatrix);
    if (r.missing.length) throw new Error(`${style.file}: bones missing in the body skeleton`);
    m.frustumCulled = false;
  }
  const group = { traverse: f => ms.forEach(m => m.traverse(f)) };
  await upgradeMaterials(group, g.parser);
  setupMaterials(group);
  for (const m of ms) {
    const c = createHairCollider(m);
    if (c.ok && c.weightedVertices) colliders.set(m, c);
  }
  hairCache.set(id, ms);
  return ms;
}

const hairStyleBtns = {};
let hairColorEls = [];
let hairCollideLabelEl = null;
function syncHairControlsUI() {
  const isBald = !values.hair;
  for (const [k, b] of Object.entries(hairStyleBtns)) {
    b.classList.toggle('active', (values.hair ?? '') === k);
  }
  for (const el of hairColorEls) if (el) el.hidden = isBald;
  if (hairCollideLabelEl) hairCollideLabelEl.hidden = isBald;
}
function setHair(id) {
  id = id || null;
  values.hair = id;
  inputs.hair?.show(id ?? '');
  syncHairControlsUI();
  const token = ++hairToken;
  if (!id || !hairManifest || !body) { showHair(null); hairPending = null; return Promise.resolve(); }
  if (!hairCache.has(id)) setStatus(t('hairLoading'));
  hairPending = loadHair(id).then(ms => {
    if (token !== hairToken) return;           // a newer choice won
    for (const m of ms) if (!parts.includes(m)) parts.push(m);
    showHair(id);
    update();
    if (statusEl.textContent === t('hairLoading')) setStatus('');
  }).catch(e => {
    console.error('[viewer] hair load failed', e);
    if (token === hairToken) { showHair(null); setStatus(`${t('hairError')} (${id}): ${e?.message || e}`, true); }
  }).finally(() => { if (token === hairToken) hairPending = null; });
  return hairPending;
}

async function initHair() {
  hairManifest = await hairReady;
  if (!hairManifest?.styles?.length) { hairUI.forEach(el => { el.hidden = true; }); return; }
  for (const s of hairManifest.styles) hairSel.append(new Option(getHairLabel(s, lang), s.id));
  if (typeof buildHairGrid === 'function') buildHairGrid(hairManifest.styles);
  const want = params.has('hair') ? params.get('hair') : hairManifest.default;
  await setHair(want && want !== 'none' ? want : null);
}

// ---- camera presets (?view=face|side|front|back and window.__view) ----
function getViewCoords(name) {
  const hb = body?.skeleton?.bones.find(b => b.name === 'head');
  const head = hb ? hb.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.55, 0);
  const faceY = head.y + 0.06;
  return {
    front: [[0, 1.1, 4], [0, 0.9, 0]],
    side: [[4, 1.1, 0], [0, 0.9, 0]],
    back: [[0, 1.1, -4], [0, 0.9, 0]],
    torso: [[0, head.y - 0.3, 1.5], [0, head.y - 0.38, 0]],
    torsoSide: [[1.5, head.y - 0.3, 0.05], [0, head.y - 0.38, 0.05]],
    legs: [[0, 0.55, 1.8], [0, 0.5, 0]],
    face: [[head.x, faceY + 0.02, head.z + 0.75], [head.x, faceY, head.z]],
    eyes: [[head.x + 0.05, faceY + 0.03, head.z + 0.34], [head.x + 0.02, faceY + 0.02, head.z + 0.08]],
    mouth: [[head.x + 0.06, faceY - 0.06, head.z + 0.3], [head.x, faceY - 0.08, head.z + 0.08]],
    face34: [[head.x + 0.45, faceY + 0.05, head.z + 0.6], [head.x, faceY, head.z]],
    faceSide: [[head.x + 0.75, faceY, head.z + 0.02], [head.x, faceY, head.z]],
    headBack: [[head.x - 0.35, faceY + 0.15, head.z - 0.7], [head.x, faceY - 0.05, head.z]],
    shoulderBack: [[head.x - 0.75, head.y - 0.05, head.z - 0.9], [head.x, head.y - 0.3, head.z]],
  }[name];
}
function setView(name, smoothMs = 0) {
  const V = getViewCoords(name);
  if (!V) return false;
  if (smoothMs > 0) {
    camAnim = {
      start: performance.now(), dur: smoothMs,
      fromPos: cam.position.clone(), toPos: new THREE.Vector3(...V[0]),
      fromTgt: ctl.target.clone(), toTgt: new THREE.Vector3(...V[1]),
    };
  } else {
    camAnim = null;
    cam.position.set(...V[0]); ctl.target.set(...V[1]); ctl.update();
  }
  return true;
}
window.__view = setView;
// Test hook: free camera for close-ups, __camTo([x, y, z], [tx, ty, tz]).
window.__camTo = (p, tg) => { cam.position.set(...p); ctl.target.set(...tg); ctl.update(); };

// ---- UI Shell, Tabs, Language Switcher, Camera Bar ----
const uiShell = document.getElementById('ui-shell');
const uiHeaderTitle = document.getElementById('ui-title');
const langSwitchEl = document.getElementById('lang-switch');
const panelDockBtn = document.getElementById('panel-dock-toggle');
const panelCloseBtn = document.getElementById('panel-toggle-close');
const panelOpenBtn = document.getElementById('panel-toggle-open');
const uiTabsEl = document.getElementById('ui-tabs');
const ui = document.getElementById('ui');
const uiFooter = document.getElementById('ui-footer');
const camBar = document.getElementById('cam-bar');

const inputs = {};
let activeTab = 'body';

const TABS = [
  { id: 'body', key: 'tabBody', icon: '<circle cx="12" cy="5" r="2.2"/><path d="M12 8v6M8 10h8M10 14l-1.5 6M14 14l1.5 6"/>' },
  { id: 'face', key: 'tabFace', icon: '<circle cx="12" cy="12" r="8"/><path d="M9 10h.01M15 10h.01M9.5 15c1.5 1.2 3.5 1.2 5 0"/>' },
  { id: 'style', key: 'tabStyle', icon: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16c-2-2-2-6 0-8s2-6 0-8Z"/>' },
  { id: 'outfit', key: 'tabOutfit', icon: '<path d="M8 5l4 2 4-2 4 3-2 4-2-1v9H8v-9l-2 1-2-4 4-3Z"/>' },
  { id: 'pose', key: 'tabPose', icon: '<circle cx="12" cy="4.5" r="2"/><path d="M5 10l7-1 7 1M12 9v5M12 14l-4 6M12 14l4 6"/>' },
  { id: 'export', key: 'tabExport', icon: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>' },
];
const tabBtns = {};

function applyActiveTab() {
  for (const [id, b] of Object.entries(tabBtns)) {
    const on = id === activeTab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  for (const d of ui.querySelectorAll('details[data-section]')) {
    const tab = d.dataset.tab || 'body';
    d.classList.toggle('tab-hidden', tab !== activeTab);
  }
}

for (const tb of TABS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('role', 'tab');
  b.dataset.tabBtn = tb.id;
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${tb.icon}</svg><span class="tab-label"></span>`;
  const lbl = b.querySelector('.tab-label');
  lbl.textContent = t(tb.key);
  b.title = t(tb.key);
  b.onclick = () => {
    const prevTab = activeTab;
    activeTab = tb.id;
    syncSexUI();
applyActiveTab();
    // Auto-zoom to Face or back to full Body smoothly (unless the user just adjusted camera manually)
    if (body && prevTab !== tb.id && performance.now() - lastManualCamAt > 5000) {
      if (tb.id === 'face') setView('face', 400);
      else if (tb.id === 'body') setView('front', 400);
    }
  };
  tabBtns[tb.id] = b;
  uiTabsEl.append(b);
  onLangChange(() => { lbl.textContent = t(tb.key); b.title = t(tb.key); });
}

// Language switcher (EN | ID | ZH)
const langBtns = {};
function syncLangUI() {
  for (const [code, b] of Object.entries(langBtns)) {
    const on = code === lang;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}
function setLanguage(code) {
  const valid = normalizeLang(code);
  if (!valid) return;
  lang = valid;
  saveLang(lang);
  document.documentElement.lang = lang;
  syncLangUI();
  for (const fn of i18nHooks) fn();
  clothing.refreshLabels?.();
  exporterRef?.refreshLabels?.();
  syncAnimUI();
}
for (const opt of SWITCHER_LANGS) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: opt.label, title: opt.name });
  b.dataset.lang = opt.code;
  b.onclick = () => setLanguage(opt.code);
  langBtns[opt.code] = b;
  langSwitchEl.append(b);
}
syncLangUI();
const DOCK_KEY = 'raga_dock';
const LEGACY_DOCK_KEY = 'cc_dock';
let dockSide = 'right';
try {
  const savedDock = localStorage.getItem(DOCK_KEY);
  if (savedDock === 'left' || savedDock === 'right') {
    dockSide = savedDock;
  } else {
    const legacyDock = localStorage.getItem(LEGACY_DOCK_KEY);
    if (legacyDock === 'left' || legacyDock === 'right') {
      // Migrate old key to new key while preserving the legacy entry
      dockSide = legacyDock;
      localStorage.setItem(DOCK_KEY, legacyDock);
    }
  }
} catch {}
function applyDockSide(side) {
  dockSide = side === 'left' ? 'left' : 'right';
  document.body.classList.toggle('dock-left', dockSide === 'left');
  try { localStorage.setItem(DOCK_KEY, dockSide); } catch {}
  const tip = t(dockSide === 'left' ? 'dockRight' : 'dockLeft');
  panelDockBtn.title = tip;
  panelDockBtn.setAttribute('aria-label', tip);
  updateCameraOffset();
}
applyDockSide(dockSide);
panelDockBtn.onclick = () => applyDockSide(dockSide === 'left' ? 'right' : 'left');

onLangChange(() => {
  uiHeaderTitle.textContent = t('appShortTitle');
  langSwitchEl.setAttribute('aria-label', t('langLabel'));
  const tip = t(dockSide === 'left' ? 'dockRight' : 'dockLeft');
  panelDockBtn.title = tip;
  panelDockBtn.setAttribute('aria-label', tip);
  panelCloseBtn.title = t('panelHide');
  panelCloseBtn.setAttribute('aria-label', t('panelHide'));
  panelOpenBtn.textContent = `☰ ${t('panelShow')}`;
});
panelOpenBtn.textContent = `☰ ${t('panelShow')}`;
panelCloseBtn.onclick = () => { uiShell.classList.add('collapsed'); panelOpenBtn.hidden = false; updateCameraOffset(); };
panelOpenBtn.onclick = () => { uiShell.classList.remove('collapsed'); panelOpenBtn.hidden = true; updateCameraOffset(); };

// Top-left Studio HUD quick actions
const hudTitle = document.getElementById('hud-title');
const hudTagline = document.getElementById('hud-tagline');
const hudActions = document.getElementById('hud-actions');
let hudUnderwearOn = params.get('underwear') !== '0';
const uwBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('toggleUnderwear') });
uwBtn.classList.toggle('active', hudUnderwearOn);
uwBtn.onclick = () => {
  hudUnderwearOn = !hudUnderwearOn;
  uwBtn.classList.toggle('active', hudUnderwearOn);
  clothing.setUnderwear(hudUnderwearOn);
};
const gridBtn = document.createElement('button');
gridBtn.type = 'button';
gridBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg><span></span>`;
const gridTxt = gridBtn.querySelector('span');
gridTxt.textContent = t('showGrid');
gridBtn.classList.add('active');
gridBtn.setAttribute('aria-pressed', 'true');
gridBtn.onclick = () => {
  gridHelper.visible = !gridHelper.visible;
  gridBtn.classList.toggle('active', gridHelper.visible);
  gridBtn.setAttribute('aria-pressed', gridHelper.visible ? 'true' : 'false');
};
hudActions.append(uwBtn, gridBtn);
onLangChange(() => {
  hudTitle.textContent = t('appTitle');
  hudTagline.textContent = t('appTagline');
  uwBtn.textContent = t('toggleUnderwear');
  gridTxt.textContent = t('showGrid');
});

// Floating camera preset & lighting bar (clearly grouped)
const camGroupEl = Object.assign(document.createElement('div'), { className: 'bar-group' });
const camGroupLbl = Object.assign(document.createElement('span'), { className: 'bar-group-label', textContent: t('camGroup') });
camGroupEl.append(camGroupLbl);
const CAM_PRESETS = [
  { id: 'front', key: 'camFront' },
  { id: 'face34', key: 'camFace34' },
  { id: 'side', key: 'camSide' },
  { id: 'back', key: 'camBack' },
  { sep: true },
  { id: 'face', key: 'camFace' },
  { id: 'torso', key: 'camTorso' },
  { id: 'legs', key: 'camLegs' },
  { sep: true },
  { id: 'reset', key: 'camReset' },
];
const camBtns = {};
for (const cp of CAM_PRESETS) {
  if (cp.sep) {
    const s = document.createElement('span');
    s.className = 'cam-sep';
    camGroupEl.append(s);
    continue;
  }
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t(cp.key) });
  b.dataset.cam = cp.id;
  b.onclick = () => {
    setView(cp.id === 'reset' ? 'front' : cp.id, 350);
    for (const [k, btn] of Object.entries(camBtns)) btn.classList.toggle('active', k === cp.id && cp.id !== 'reset');
  };
  camBtns[cp.id] = b;
  camGroupEl.append(b);
  onLangChange(() => { b.textContent = t(cp.key); });
}
const barSep = Object.assign(document.createElement('span'), { className: 'cam-sep' });
const lightGroupEl = Object.assign(document.createElement('div'), { className: 'bar-group' });
const lightGroupLbl = Object.assign(document.createElement('span'), { className: 'bar-group-label', textContent: t('lightGroup') });
lightGroupEl.append(lightGroupLbl);
for (const [id, key] of [['studio', 'lightStudio'], ['warm', 'lightWarm'], ['cool', 'lightCool']]) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t(key) });
  b.dataset.light = id;
  b.classList.toggle('active', id === activeLightPreset);
  b.onclick = () => setLightPreset(id);
  lightBtns[id] = b;
  lightGroupEl.append(b);
  onLangChange(() => { b.textContent = t(key); });
}
camBar.append(camGroupEl, barSep, lightGroupEl);
onLangChange(() => {
  camGroupLbl.textContent = t('camGroup');
  lightGroupLbl.textContent = t('lightGroup');
});

function section(key, tab = 'body', open = true) {
  const d = Object.assign(document.createElement('details'), { open });
  d.dataset.section = key;
  d.dataset.tab = tab;
  const sum = Object.assign(document.createElement('summary'), { textContent: t(key) });
  d.append(sum);
  ui.append(d);
  onLangChange(() => { sum.textContent = t(key); });
  return d;
}
function slider(parent, s) {
  const def = DEFAULT_BODY[s.id] ?? 0;
  const l = document.createElement('label');
  const txt = Object.assign(document.createElement('span'), { className: 'label-text', textContent: t(s.id) === s.id ? s.label : t(s.id) });
  const v = Object.assign(document.createElement('input'), {
    type: 'number', className: 'v-in', min: -1, max: 1, step: 0.01,
    value: (+(values[s.id] ?? 0)).toFixed(2),
  });
  l.append(txt, v);
  const wrap = Object.assign(document.createElement('div'), { className: 'slider-wrap bipolar' });
  const r = Object.assign(document.createElement('input'), { type: 'range', min: -1, max: 1, step: 0.01, value: values[s.id] ?? 0 });
  updateRangeFill(r, def);
  r.title = t('resetSlider');
  r.setAttribute('aria-label', txt.textContent);
  v.setAttribute('aria-label', `${txt.textContent} value`);
  r.dataset.slider = s.id;
  const setVal = raw => {
    const num = Math.max(-1, Math.min(1, Number.isFinite(+raw) ? +raw : def));
    values[s.id] = num; r.value = num; v.value = num.toFixed(2);
    updateRangeFill(r, def);
    update();
  };
  const resetOne = () => setVal(def);
  r.oninput = () => setVal(r.value);
  v.onchange = () => setVal(v.value);
  v.onkeydown = e => { if (e.key === 'Enter') { setVal(v.value); v.blur(); } };
  r.ondblclick = resetOne;
  txt.ondblclick = resetOne;
  wrap.append(r);
  inputs[s.id] = { input: r, show: x => { const num = +x; r.value = num; v.value = num.toFixed(2); updateRangeFill(r, def); } };
  parent.append(l, wrap);
  onLangChange(() => {
    const labelStr = t(s.id) === s.id ? s.label : t(s.id);
    txt.textContent = labelStr;
    r.setAttribute('aria-label', labelStr);
    v.setAttribute('aria-label', `${labelStr} value`);
    r.title = t('resetSlider');
  });
}
// Sex: a two-way switch (radio buttons styled as a segmented control), not a slider. values.gender = +1 / -1.
function sexSwitch(parent) {
  const fs = Object.assign(document.createElement('fieldset'), { className: 'seg' });
  fs.dataset.control = 'sex';
  const legend = Object.assign(document.createElement('legend'), { textContent: t('sex') });
  fs.append(legend);
  const radios = {};
  const labelTexts = {};
  for (const sx of ['male', 'female']) {
    const l = document.createElement('label');
    const r = Object.assign(document.createElement('input'), { type: 'radio', name: 'sex', value: sx, checked: sexOf(values) === sx });
    r.onchange = () => { if (r.checked) { values.gender = SEXES[sx]; update(); clothing.setSex(sx); } };
    const tn = document.createTextNode(` ${t(sx === 'male' ? 'sexMale' : 'sexFemale')}`);
    l.append(r, tn);
    radios[sx] = r;
    labelTexts[sx] = tn;
    fs.append(l);
  }
  const show = x => { const sx = sexOf({ gender: x }); for (const k in radios) radios[k].checked = k === sx; };
  inputs.gender = { input: fs, show };
  inputs.sex = { input: fs, show: sx => show(genderOfSex(sx) ?? 1) };
  parent.append(fs);
  onLangChange(() => {
    legend.textContent = t('sex');
    labelTexts.male.nodeValue = ` ${t('sexMale')}`;
    labelTexts.female.nodeValue = ` ${t('sexFemale')}`;
  });
}
function checkbox(parent, id) {
  const l = Object.assign(document.createElement('label'), { className: 'check' });
  const c = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !!values[id] });
  c.onchange = () => { values[id] = c.checked; update(); };
  const tn = document.createTextNode(` ${t(id)}`);
  l.append(c, tn);
  inputs[id] = { input: c, show: x => { c.checked = !!x; } };
  parent.append(l);
  onLangChange(() => { tn.nodeValue = ` ${t(id)}`; });
}
const CHAR_PRESETS = [
  { id: 'male', key: 'cpMale', sex: 'male', body: { age: 0, height: 0, weight: 0, muscle: 0, proportions: 0 }, hair: 'short02', hairColor: '#3b2a1e', outfit: null },
  { id: 'female', key: 'cpFemale', sex: 'female', body: { age: 0, height: -0.05, weight: 0, muscle: 0, proportions: 0.1, breastSize: 0, breastFirmness: 0.2 }, hair: 'bob02', hairColor: '#3b2a1e', outfit: null },
  { id: 'athletic', key: 'cpAthletic', sex: 'male', body: { age: 0.05, height: 0.3, weight: -0.1, muscle: 0.75, proportions: 0.2 }, hair: 'short04', hairColor: '#2a1f18', outfit: ['tshirt', 'shorts', 'shoes'] },
  { id: 'slim', key: 'cpSlim', sex: 'female', body: { age: 0, height: 0.15, weight: -0.35, muscle: 0.1, proportions: 0.25, breastSize: -0.1, breastFirmness: 0.35 }, hair: 'long01', hairColor: '#4b3322', outfit: ['dress', 'shoes'] },
  { id: 'heavy', key: 'cpHeavy', sex: 'male', body: { age: 0.15, height: -0.05, weight: 0.7, muscle: -0.1, proportions: 0 }, hair: 'short02', hairColor: '#3b2a1e', outfit: ['hoodie', 'jeans', 'shoes'] },
  { id: 'elder', key: 'cpElder', sex: 'female', body: { age: 0.85, height: -0.1, weight: 0.15, muscle: -0.25, proportions: 0 }, hair: 'bob01', hairColor: '#9e9e9e', outfit: ['shirt', 'jeans', 'shoes'] },
];
const secCharPresets = section('secCharPresets', 'body', true);
const charPresetGrid = Object.assign(document.createElement('div'), { className: 'preset-grid' });
const charPresetBtns = {};
async function applyCharPreset(p) {
  if (!p) return;
  if (typeof pushHistory === 'function') pushHistory(captureState());
  values.gender = SEXES[p.sex];
  for (const s of SLIDERS.filter(x => x.group === 'body' || x.group === 'breast')) {
    if (s.binary) continue;
    const v = p.body[s.id] ?? 0;
    values[s.id] = v;
    inputs[s.id]?.show(v);
  }
  if (p.hairColor) { values.hairColor = p.hairColor; values.browColor = p.hairColor; inputs.hairColor?.show(p.hairColor); inputs.browColor?.show(p.hairColor); }
  update();
  if (p.hair && hairManifest) await setHair(p.hair);
  if (clothing.catalog) {
    if (p.outfit === null) await clothing.setOutfit(null);
    else await clothing.setOutfit(p.outfit);
  }
  for (const [k, btn] of Object.entries(charPresetBtns)) btn.classList.toggle('active', k === p.id);
}
for (const p of CHAR_PRESETS) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t(p.key) });
  b.dataset.charPreset = p.id;
  b.onclick = () => applyCharPreset(p);
  charPresetBtns[p.id] = b;
  charPresetGrid.append(b);
  onLangChange(() => { b.textContent = t(p.key); });
}
secCharPresets.append(charPresetGrid);

const secBody = section('secBody', 'body');
sexSwitch(secBody);
for (const s of SLIDERS.filter(x => x.group === 'body' && !x.binary)) slider(secBody, s);
// female-only: hidden for a male body (syncSexUI); the sliders are gated to zero there anyway (breastGate)
const secBreast = section('secBreast', 'body');
for (const s of SLIDERS.filter(x => x.group === 'breast')) slider(secBreast, s);
checkbox(secBreast, 'breastPhysics');
function syncSexUI() {
  const female = sexOf(values) === 'female';
  secBreast.hidden = !female || isMinor();
  inputs.gender?.show(values.gender);
  enforceMinorRules();
}
const secFace = section('secFace', 'face');
for (const s of SLIDERS.filter(x => x.group === 'face')) slider(secFace, s);
const secEyes = section('secEyes', 'face');
checkbox(secEyes, 'blink');
{
  const l = document.createElement('label'); l.textContent = t('look');
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', t('look'));
  for (const m of LOOK_MODES) sel.append(new Option(t(`look${m[0].toUpperCase()}${m.slice(1)}`), m));
  sel.value = values.look;
  sel.onchange = () => { values.look = sel.value; };
  inputs.look = { input: sel, show: x => { sel.value = x; } };
  secEyes.append(l, sel);
  onLangChange(() => {
    l.textContent = t('look');
    sel.setAttribute('aria-label', t('look'));
    for (let i = 0; i < LOOK_MODES.length; i++) {
      const m = LOOK_MODES[i];
      sel.options[i].textContent = t(`look${m[0].toUpperCase()}${m.slice(1)}`);
    }
  });
}
const secLooks = section('secLooks', 'style');
function swatchRow(parent, id, colors) {
  const row = Object.assign(document.createElement('div'), { className: 'swatch-row' });
  const btns = [];
  for (const hex of colors) {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.background = hex;
    b.title = hex;
    b.setAttribute('aria-label', hex);
    b.onclick = () => {
      pushHistory(captureState());
      values[id] = hex;
      inputs[id]?.show(hex);
      update();
      for (const x of btns) x.classList.toggle('active', x.title.toLowerCase() === hex.toLowerCase());
    };
    btns.push(b);
    row.append(b);
  }
  parent.append(row);
  return row;
}
function colorInput(parent, id, key, swatches = null) {
  const cl = document.createElement('label'); cl.textContent = t(key);
  const c = Object.assign(document.createElement('input'), { type: 'color', value: values[id] });
  c.setAttribute('aria-label', t(key));
  c.oninput = () => { values[id] = c.value; update(); };
  inputs[id] = { input: c, show: x => { c.value = x; } };
  parent.append(cl, c);
  const sw = swatches ? swatchRow(parent, id, swatches) : null;
  onLangChange(() => { cl.textContent = t(key); c.setAttribute('aria-label', t(key)); });
  return sw ? [cl, c, sw] : [cl, c];
}
colorInput(secLooks, 'skin', 'skin', ['#f2d2be', '#e0b496', '#c99a80', '#a97758', '#7d5238', '#4e3121']);
colorInput(secLooks, 'eyeColor', 'eyeColor', ['#4a2f19', '#2b1b12', '#5b7f9e', '#4f7a58', '#7c6f64', '#6d7f9c']);

const secHair = section('secHair', 'style');
const hairGrid = Object.assign(document.createElement('div'), { className: 'preset-grid' });
secHair.append(hairGrid);

// Hidden select preserved for backward-compatible scripting & inputs.hair
const hl = document.createElement('label'); hl.textContent = t('hair'); hl.hidden = true;
const hairSel = document.createElement('select');
hairSel.hidden = true;
hairSel.setAttribute('aria-label', t('hair'));
hairSel.append(new Option(t('hairNone'), ''));
hairSel.onchange = () => { setHair(hairSel.value || null); };
inputs.hair = { input: hairSel, show: x => { hairSel.value = x ?? ''; } };
secHair.append(hl, hairSel);

function buildHairGrid(styles) {
  hairGrid.innerHTML = '';
  for (const k of Object.keys(hairStyleBtns)) delete hairStyleBtns[k];
  const addBtn = (id, getText) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: getText() });
    b.dataset.hair = id;
    b.onclick = () => { pushHistory(captureState()); setHair(id || null); };
    hairStyleBtns[id] = b;
    hairGrid.append(b);
  };
  addBtn('', () => t('hairNone'));
  for (const s of styles) addBtn(s.id, () => getHairLabel(s, lang));
  syncHairControlsUI();
}
onLangChange(() => {
  hl.textContent = t('hair');
  hairSel.setAttribute('aria-label', t('hair'));
  if (hairSel.options[0]) hairSel.options[0].textContent = t('hairNone');
  if (hairStyleBtns['']) hairStyleBtns[''].textContent = t('hairNone');
  if (hairManifest?.styles) {
    for (let i = 0; i < hairManifest.styles.length; i++) {
      const s = hairManifest.styles[i];
      if (hairSel.options[i + 1]) hairSel.options[i + 1].textContent = getHairLabel(s, lang);
      if (hairStyleBtns[s.id]) hairStyleBtns[s.id].textContent = getHairLabel(s, lang);
    }
  }
});
hairColorEls = colorInput(secHair, 'hairColor', 'hairColor', ['#1c1714', '#3b2a1e', '#6d3b24', '#b8945a', '#9e9e9e', '#d6d9de']);
const hairUI = [hairGrid, hl, hairSel, ...hairColorEls];
colorInput(secHair, 'browColor', 'browColor');
const matchBrowBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('matchHairColor') });
matchBrowBtn.onclick = () => {
  pushHistory(captureState());
  values.browColor = values.hairColor;
  inputs.browColor?.show(values.hairColor);
  update();
};
secHair.append(matchBrowBtn);
hairColorEls.push(matchBrowBtn);
onLangChange(() => { matchBrowBtn.textContent = t('matchHairColor'); });
checkbox(secHair, 'hairCollide');
hairCollideLabelEl = secHair.lastChild;
hairUI.push(hairCollideLabelEl);
syncHairControlsUI();
const secClothes = section('secClothes', 'outfit');      // filled by clothing.init() once clothing.json is loaded

// ---- Undo / Redo History & Toast ----
const undoStack = [];
const redoStack = [];
let historyApplying = false;
let pendingDragSnap = null;
const MAX_HISTORY = 50;
function captureState() {
  return {
    values: JSON.parse(JSON.stringify(values)),
    pose: poseStudio.getValues(),
    outfit: clothing.catalog ? clothing.worn() : null,
    kimodoActive: kimodoPlayer.state().active ? kimodoPlayer.state().clipName : null,
  };
}
function statesEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
function pushHistory(snap = captureState()) {
  if (historyApplying) return;
  if (undoStack.length && statesEqual(undoStack[undoStack.length - 1], snap)) return;
  undoStack.push(snap);
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
  syncUndoUI();
}
async function restoreState(snap) {
  if (!snap) return;
  historyApplying = true;
  try {
    for (const [k, v] of Object.entries(snap.values)) {
      if (k === 'hair') continue;
      values[k] = v;
      inputs[k]?.show(v);
    }
    if (snap.values.hair !== values.hair && hairManifest) await setHair(snap.values.hair);
    if (snap.pose) {
      for (const [k, v] of Object.entries(snap.pose)) poseStudio.set(k, v);
      poseStudio.apply(!!animator?.state().clip);
      syncPoseSliders();
    }
    if (!snap.kimodoActive && kimodoPlayer.state().active) {
      kimodoPlayer.stop();
    }
    if (snap.outfit && clothing.catalog) await clothing.setOutfit(snap.outfit);
    update();
  } finally {
    historyApplying = false;
    syncUndoUI();
  }
}
function doUndo() {
  if (!undoStack.length) return;
  const cur = captureState();
  const prev = undoStack.pop();
  redoStack.push(cur);
  restoreState(prev);
}
function doRedo() {
  if (!redoStack.length) return;
  const cur = captureState();
  const next = redoStack.pop();
  undoStack.push(cur);
  restoreState(next);
}

const toastEl = document.getElementById('toast');
const toastMsg = document.getElementById('toast-msg');
const toastAction = document.getElementById('toast-action');
let toastTimer = null;
function showToast(msg, actionLabel, onAction) {
  toastMsg.textContent = msg;
  if (actionLabel && onAction) {
    toastAction.textContent = actionLabel;
    toastAction.hidden = false;
    toastAction.onclick = () => { hideToast(); onAction(); };
  } else {
    toastAction.hidden = true;
    toastAction.onclick = null;
  }
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 6000);
}
function hideToast() {
  toastEl.hidden = true;
  clearTimeout(toastTimer);
}

const footerRow = Object.assign(document.createElement('div'), { className: 'footer-row' });
const undoBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn', textContent: '↶', title: t('undo'), disabled: true });
const redoBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn', textContent: '↷', title: t('redo'), disabled: true });
undoBtn.setAttribute('aria-label', t('undo'));
redoBtn.setAttribute('aria-label', t('redo'));
undoBtn.onclick = doUndo;
redoBtn.onclick = doRedo;
function syncUndoUI() {
  undoBtn.disabled = !undoStack.length;
  redoBtn.disabled = !redoStack.length;
}
addEventListener('keydown', e => {
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' && e.target.type === 'number') return;
  if (tag === 'input' && e.target.type === 'text') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) doRedo(); else doUndo();
  }
});

// Track slider drags as ONE undo step (snapshot on pointerdown, commit on change)
ui.addEventListener('pointerdown', e => {
  if (e.target?.type === 'range') pendingDragSnap = captureState();
}, true);
ui.addEventListener('change', e => {
  if (e.target?.type === 'range' && pendingDragSnap) {
    pushHistory(pendingDragSnap);
    pendingDragSnap = null;
  }
}, true);

const resetBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'reset-all', textContent: t('reset') });
resetBtn.onclick = () => {
  const prevSnap = captureState();
  pushHistory(prevSnap);
  for (const s of SLIDERS) { values[s.id] = DEFAULT_BODY[s.id]; inputs[s.id]?.show(values[s.id]); }
  for (const [k, v] of Object.entries({ ...DEFAULT_TINTS, ...DEFAULT_TOGGLES })) { values[k] = v; inputs[k]?.show(v); }
  poseStudio.reset();
  syncPoseSliders();
  for (const btn of Object.values(posePresetBtns)) btn.classList.remove('active');
  update();
  breast.reset();
  if (hairManifest) setHair(hairManifest.default);
  clothing.reset();                            // default underwear of the sex + default garment colours
  cloth?.reset();
  showToast(t('resetDoneMsg'), t('undo'), () => restoreState(prevSnap));
};
onLangChange(() => {
  resetBtn.textContent = t('reset');
  undoBtn.title = t('undo'); undoBtn.setAttribute('aria-label', t('undo'));
  redoBtn.title = t('redo'); redoBtn.setAttribute('aria-label', t('redo'));
});
footerRow.append(undoBtn, redoBtn, resetBtn);
uiFooter.append(footerRow);

// Test hooks: window.__set('height', 1) / __set('noseWidth', -0.5) / __set('skin', '#ff0000') /
// __set('hair', 'long01' | null) / __set('hairColor' | 'browColor' | 'eyeColor', '#rrggbb') /
// __set('blink' | 'hairCollide' | 'cloth' | 'breastPhysics', bool) / __set('wind', 0..1) / __set('look', 'off' | 'camera' | 'mouse').
// __set('hair', ...) returns a promise. Sex: __set('sex', 'male' | 'female' | 1 | 0) (0 = female, as MakeHuman's
// gender macro; -1 is accepted too); __set('gender', +1 | -1) still works. Breast sliders (female only):
// __set('breastSize' | 'breastFirmness' | 'breastHeight' | 'breastSpacing' | 'breastProjection', -1..1).
// Clothing: __set('outfit', 'tshirt,jeans' | ['tshirt'] | null) / __set('wear', id) / __set('takeOff', slot) /
// __set('clothColor', { id, primary?, secondary? }) / __set('underwear', bool) (all return a promise); state:
// window.__clothingState(). __set('sex' | 'gender', ...) also swaps worn underwear of the other sex (returns that promise).
window.__set = (k, v) => {
  if (k === 'lang') { setLanguage(v); return undefined; }
  if (k === 'hair') return setHair(v);
  if (k === 'outfit') return clothing.setOutfit(v);
  if (k === 'wear') return clothing.wear(v);
  if (k === 'takeOff') return clothing.takeOff(v);
  if (k === 'clothColor') {
    for (const w of ['primary', 'secondary']) if (v?.[w]) clothing.setColor(v.id, w, v[w]);
    return Promise.resolve();
  }
  if (k === 'sex') {                             // 'male' | 'female' | 1 (male) | 0 (female) | -1 (female)
    const g = genderOfSex(v);
    if (g === null) { console.warn(`[viewer] __set('sex', ${JSON.stringify(v)}): expected 'male' | 'female' | 0 | 1`); return undefined; }
    k = 'gender'; v = g;
  }
  if (k === 'underwear') return clothing.setUnderwear(v !== false && v !== 0 && v !== '0');
  values[k] = v; inputs[k]?.show(v); update();
  if (k === 'gender') return clothing.setSex(sexOf(values));
  return undefined;
};
// sex: 'male' | 'female' (derived from gender, which stays in the values for scripts that set it directly)
window.__values = () => ({ ...JSON.parse(JSON.stringify(values)), sex: sexOf(values) });
window.__clothingState = () => clothing.state();
window.__hairUniforms = hairUniforms;           // tuning/tests (gradient, hairline fade, collision capsules)
window.__hairState = () => ({ style: values.hair, pending: !!hairPending, loaded: [...hairCache.keys()],
  styles: hairManifest?.styles.map(s => s.id) ?? [],
  collide: { enabled: values.hairCollide, colliders: [...colliders].filter(([m]) => m.visible).map(([, c]) => ({ radii: c.radii(), weighted: c.weightedVertices })) } });

// ---- animation UI (clips from the registry; new clips appear automatically) ----
const clipLabel = n => (t(`clip_${n}`) === `clip_${n}` ? n : t(`clip_${n}`));
const al = document.createElement('label'); al.textContent = t('anim');
const animSel = document.createElement('select');
animSel.setAttribute('aria-label', t('anim'));
animSel.append(new Option(t('animNone'), ''));
const clipNames = Object.keys(CLIPS);
for (const n of clipNames) animSel.append(new Option(clipLabel(n), n));
const btnRow = Object.assign(document.createElement('div'), { className: 'btn-row' });
const playBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('pause'), disabled: true });
// one-shot trigger: jump from whatever plays, then back to the looping clip that played before (or idle)
const jumpBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('jumpNow') });
btnRow.append(playBtn, jumpBtn);
const sl = document.createElement('label');
const slTxt = Object.assign(document.createElement('span'), { className: 'label-text', textContent: t('speed') });
const sv = Object.assign(document.createElement('span'), { className: 'v', textContent: '1.00' });
sl.append(slTxt, sv);
const speedWrap = Object.assign(document.createElement('div'), { className: 'slider-wrap' });
const speedIn = Object.assign(document.createElement('input'), { type: 'range', min: SPEED_MIN, max: SPEED_MAX, step: 0.05, value: 1 });
updateRangeFill(speedIn, 1);
speedIn.setAttribute('aria-label', t('speed'));
speedWrap.append(speedIn);
const secAnim = section('secAnim', 'pose');
secAnim.append(al, animSel, btnRow, sl, speedWrap);
checkbox(secAnim, 'idleVary');

// ---- Text-to-Motion (Kimodo Qwen, web/kimodo_motion.js) ----
const secKimodo = section('secKimodo', 'pose');
const kmPromptLabel = Object.assign(document.createElement('label'), { textContent: t('kmPromptLabel') });
const kmPrompt = Object.assign(document.createElement('textarea'), {
  className: 'kimodo-prompt',
  placeholder: t('kmPromptPlaceholder'),
  rows: 2,
});
kmPrompt.setAttribute('aria-label', t('kmPromptLabel'));

const kmOpts = Object.assign(document.createElement('div'), { className: 'kimodo-opts' });
const kmQuantWrap = document.createElement('div');
const kmQuantLbl = Object.assign(document.createElement('label'), { textContent: t('kmQuant') });
const kmQuantSel = document.createElement('select');
kmQuantSel.setAttribute('aria-label', t('kmQuant'));
for (const q of KIMODO_QUANTS) kmQuantSel.append(new Option(q.toUpperCase(), q));
kmQuantSel.value = 'q4';
kmQuantWrap.append(kmQuantLbl, kmQuantSel);

const kmFramesWrap = document.createElement('div');
const kmFramesLbl = Object.assign(document.createElement('label'), { textContent: t('kmFrames') });
const kmFramesIn = Object.assign(document.createElement('input'), { type: 'number', min: 30, max: 600, step: 30, value: 150 });
kmFramesIn.setAttribute('aria-label', t('kmFrames'));
kmFramesWrap.append(kmFramesLbl, kmFramesIn);
kmOpts.append(kmQuantWrap, kmFramesWrap);

const kmApiLbl = Object.assign(document.createElement('label'), { textContent: t('kmApiLabel') });
const kmApiRow = Object.assign(document.createElement('div'), { className: 'kimodo-api-row' });
const kmApiIn = Object.assign(document.createElement('input'), { type: 'url', value: getSavedKimodoUrl(), placeholder: 'http://127.0.0.1:8001' });
kmApiIn.setAttribute('aria-label', t('kmApiLabel'));
kmApiIn.onchange = () => saveKimodoUrl(kmApiIn.value);
const kmCheckBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('kmCheckApi') });
kmApiRow.append(kmApiIn, kmCheckBtn);

const kmActions = Object.assign(document.createElement('div'), { className: 'kimodo-actions' });
const kmGenBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'primary', textContent: t('kmGenerate') });
const kmLoadBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('kmLoadGlb') });
const kmFileIn = Object.assign(document.createElement('input'), { type: 'file', accept: '.glb,model/gltf-binary', hidden: true });
kmActions.append(kmGenBtn, kmLoadBtn, kmFileIn);

const kmStatus = Object.assign(document.createElement('div'), { className: 'kimodo-status' });
kmStatus.dataset.state = 'idle';

const kmPlayerBox = Object.assign(document.createElement('div'), { className: 'kimodo-player', hidden: true });
const kmClipTitle = Object.assign(document.createElement('div'), { className: 'kimodo-player-name' });
const kmPlayRow = Object.assign(document.createElement('div'), { className: 'btn-row' });
const kmPlayBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('pause') });
const kmLoopBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('kmLoop') });
const kmStopBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('kmStop') });
kmPlayRow.append(kmPlayBtn, kmLoopBtn, kmStopBtn);
kmPlayerBox.append(kmClipTitle, kmPlayRow);

const kmCliWrap = Object.assign(document.createElement('div'), { className: 'kimodo-cli-wrap', hidden: true });
const kmCliTitle = Object.assign(document.createElement('div'), { className: 'hint', textContent: t('kmCliFallback') });
const kmCliPre = document.createElement('pre');
const kmCopyCliBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('kmCopyCli') });
kmCliWrap.append(kmCliTitle, kmCliPre, kmCopyCliBtn);

const setKmStatus = (msg, state = 'idle') => {
  kmStatus.textContent = msg;
  kmStatus.dataset.state = state;
};
const showKmCli = (mode = 'setup', clipPath = 'raga_motion.npz') => {
  const frames = Math.max(30, Math.min(600, parseInt(kmFramesIn.value, 10) || 150));
  kmCliPre.textContent = buildCliCommand({
    prompt: kmPrompt.value.trim(),
    quant: kmQuantSel.value,
    frames,
    sex: sexOf(values),
    mode,
    clipPath,
  });
  kmCliWrap.hidden = false;
};

syncKimodoUI = () => {
  const st = kimodoPlayer.state();
  kmPlayerBox.hidden = !st.active;
  if (st.active) {
    kmClipTitle.textContent = `${t('kmClipLoaded')} ${st.clipName} (${st.duration.toFixed(1)}s)`;
    kmPlayBtn.textContent = st.paused ? t('play') : t('pause');
    kmLoopBtn.classList.toggle('active', st.loop);
  }
};

kmPlayBtn.onclick = () => {
  const st = kimodoPlayer.state();
  kimodoPlayer.setPaused(!st.paused);
};
kmLoopBtn.onclick = () => {
  const st = kimodoPlayer.state();
  kimodoPlayer.setLoop(!st.loop);
};
kmStopBtn.onclick = () => {
  pushHistory(captureState());
  kimodoPlayer.stop();
  setKmStatus(t('kmStopUndo'), 'idle');
  showToast(t('kmStopUndo'), t('undo'), doUndo);
};

kmCheckBtn.onclick = async () => {
  const baseUrl = saveKimodoUrl(kmApiIn.value);
  setKmStatus('…', 'busy');
  const res = await checkKimodoHealth(baseUrl);
  if (res.ok) {
    const gpu = res.data?.gpus?.[0];
    const info = gpu ? ` (${gpu.name}, ${gpu.vram_total_mb - gpu.vram_used_mb} MB free)` : '';
    if (res.data?.models_cached === false) {
      setKmStatus(`${t('kmApiOnline')}${info} — ${t('kmModelsMissing')}`, 'busy');
    } else {
      const tag = res.data?.models_cached ? ` · ${t('kmModelsReady')}` : '';
      setKmStatus(`${t('kmApiOnline')}${info}${tag}`, 'ok');
    }
    kmCliWrap.hidden = true;
  } else {
    setKmStatus(`${t('kmApiOffline')} (${res.error})`, 'idle');
    showKmCli('setup');
  }
};

kmLoadBtn.onclick = () => kmFileIn.click();
kmFileIn.onchange = async () => {
  const file = kmFileIn.files?.[0];
  kmFileIn.value = '';
  if (!file) return;
  try {
    pushHistory(captureState());
    if (animator?.state().clip) { animator.stop(); syncAnimUI(); }
    const info = await kimodoPlayer.loadGlbFile(file);
    setKmStatus(`${t('kmClipLoaded')} ${info.name}`, 'ok');
    kmCliWrap.hidden = true;
  } catch (err) {
    setKmStatus(err?.message || t('kmNoAnimInGlb'), 'error');
  }
};

kmGenBtn.onclick = async () => {
  const prompt = kmPrompt.value.trim();
  if (!prompt) {
    setKmStatus(t('kmNeedPrompt'), 'error');
    kmPrompt.focus();
    return;
  }
  const baseUrl = saveKimodoUrl(kmApiIn.value);
  const quant = kmQuantSel.value;
  const frames = Math.max(30, Math.min(600, parseInt(kmFramesIn.value, 10) || 150));
  kmGenBtn.disabled = true;
  kmGenBtn.textContent = t('kmGenerating');
  setKmStatus(t('kmGenerating'), 'busy');
  try {
    const res = await generateKimodoMotion(baseUrl, { prompt, quant, frames });
    if (res?.glb_url) {
      pushHistory(captureState());
      if (animator?.state().clip) { animator.stop(); syncAnimUI(); }
      const fullUrl = res.glb_url.startsWith('http') ? res.glb_url : `${baseUrl}${res.glb_url.startsWith('/') ? '' : '/'}${res.glb_url}`;
      const info = await kimodoPlayer.loadGlbUrl(fullUrl, 'raga_kimodo.glb');
      setKmStatus(`${t('kmClipLoaded')} ${info.name}`, 'ok');
      kmCliWrap.hidden = true;
    } else {
      const npzOut = res?.outputs?.[0] || 'raga_motion.npz';
      setKmStatus(`${t('kmNpzReady')} ${npzOut}`, 'ok');
      showKmCli('bake', npzOut);
    }
  } catch (err) {
    setKmStatus(`${t('kmApiOffline')}: ${err?.message || err}`, 'error');
    showKmCli('setup');
  } finally {
    kmGenBtn.disabled = false;
    kmGenBtn.textContent = t('kmGenerate');
  }
};

kmCopyCliBtn.onclick = async () => {
  try {
    await navigator.clipboard.writeText(kmCliPre.textContent);
    kmCopyCliBtn.textContent = t('copied');
    setTimeout(() => { kmCopyCliBtn.textContent = t('kmCopyCli'); }, 1500);
  } catch {
    kmCopyCliBtn.textContent = t('copied');
  }
};

secKimodo.append(kmPromptLabel, kmPrompt, kmOpts, kmApiLbl, kmApiRow, kmActions, kmStatus, kmPlayerBox, kmCliWrap);
onLangChange(() => {
  kmPromptLabel.textContent = t('kmPromptLabel');
  kmPrompt.placeholder = t('kmPromptPlaceholder');
  kmPrompt.setAttribute('aria-label', t('kmPromptLabel'));
  kmQuantLbl.textContent = t('kmQuant');
  kmQuantSel.setAttribute('aria-label', t('kmQuant'));
  kmFramesLbl.textContent = t('kmFrames');
  kmFramesIn.setAttribute('aria-label', t('kmFrames'));
  kmApiLbl.textContent = t('kmApiLabel');
  kmApiIn.setAttribute('aria-label', t('kmApiLabel'));
  kmCheckBtn.textContent = t('kmCheckApi');
  if (!kmGenBtn.disabled) kmGenBtn.textContent = t('kmGenerate');
  kmLoadBtn.textContent = t('kmLoadGlb');
  kmLoopBtn.textContent = t('kmLoop');
  kmStopBtn.textContent = t('kmStop');
  kmCliTitle.textContent = t('kmCliFallback');
  kmCopyCliBtn.textContent = t('kmCopyCli');
  syncKimodoUI();
});

// Quick Pose Presets + Direct 53-bone Rig Adjustments (Humanoit-style)
const secPosePresets = section('secPosePresets', 'pose');
const posePresetGrid = Object.assign(document.createElement('div'), { className: 'preset-grid' });
const posePresetBtns = {};
const poseSliderInputs = {};
function syncPoseSliders() {
  for (const c of poseStudio.controls) {
    const ref = poseSliderInputs[c.id];
    const val = poseStudio.get(c.id);
    if (ref) { ref.r.value = val; ref.v.value = Math.round(val); updateRangeFill(ref.r, 0); }
  }
}
for (const p of poseStudio.presets) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t(p.key) });
  b.dataset.posePreset = p.id;
  b.onclick = () => {
    if (kimodoPlayer.state().active) kimodoPlayer.stop();
    if (animator?.state().clip) { animator.stop(); syncAnimUI(); }
    poseStudio.applyPreset(p.id);
    poseStudio.apply(false);
    syncPoseSliders();
    for (const [k, btn] of Object.entries(posePresetBtns)) btn.classList.toggle('active', k === p.id);
  };
  posePresetBtns[p.id] = b;
  posePresetGrid.append(b);
  onLangChange(() => { b.textContent = t(p.key); });
}
secPosePresets.append(posePresetGrid);

const secRigBones = section('secRigBones', 'pose', false);
for (const c of poseStudio.controls) {
  const l = document.createElement('label');
  const txt = Object.assign(document.createElement('span'), { className: 'label-text', textContent: t(c.key) });
  const v = Object.assign(document.createElement('input'), { type: 'number', className: 'v-in', min: c.min, max: c.max, step: 1, value: 0 });
  l.append(txt, v);
  const wrap = Object.assign(document.createElement('div'), { className: c.min < 0 && c.max > 0 ? 'slider-wrap bipolar' : 'slider-wrap' });
  const r = Object.assign(document.createElement('input'), { type: 'range', min: c.min, max: c.max, step: 1, value: 0 });
  updateRangeFill(r, 0);
  r.title = t('resetSlider');
  r.setAttribute('aria-label', t(c.key));
  const setBoneVal = raw => {
    const num = Math.max(c.min, Math.min(c.max, Number.isFinite(+raw) ? +raw : 0));
    poseStudio.set(c.id, num);
    r.value = num; v.value = Math.round(num); updateRangeFill(r, 0);
    for (const btn of Object.values(posePresetBtns)) btn.classList.remove('active');
    poseStudio.apply(!!animator?.state().clip);
  };
  const resetBone = () => setBoneVal(0);
  r.oninput = () => setBoneVal(r.value);
  v.onchange = () => setBoneVal(v.value);
  v.onkeydown = e => { if (e.key === 'Enter') { setBoneVal(v.value); v.blur(); } };
  r.ondblclick = resetBone;
  txt.ondblclick = resetBone;
  wrap.append(r);
  poseSliderInputs[c.id] = { r, v };
  secRigBones.append(l, wrap);
  onLangChange(() => { txt.textContent = t(c.key); r.setAttribute('aria-label', t(c.key)); r.title = t('resetSlider'); });
}
const resetPoseBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: t('resetPose') });
resetPoseBtn.onclick = () => {
  poseStudio.reset();
  syncPoseSliders();
  for (const btn of Object.values(posePresetBtns)) btn.classList.remove('active');
};
secRigBones.append(resetPoseBtn);
onLangChange(() => { resetPoseBtn.textContent = t('resetPose'); });

onLangChange(() => {
  al.textContent = t('anim');
  animSel.setAttribute('aria-label', t('anim'));
  animSel.options[0].textContent = t('animNone');
  for (let i = 0; i < clipNames.length; i++) {
    if (animSel.options[i + 1]) animSel.options[i + 1].textContent = clipLabel(clipNames[i]);
  }
  jumpBtn.textContent = t('jumpNow');
  slTxt.textContent = t('speed');
  speedIn.setAttribute('aria-label', t('speed'));
});
syncSexUI();
applyActiveTab();

function syncAnimUI() {
  const st = animator?.state();
  animSel.value = st?.clip ?? '';
  playBtn.disabled = !st?.clip;
  playBtn.textContent = st?.paused ? t('play') : t('pause');
  jumpBtn.disabled = !animator || !!st?.oneShot;
  speedIn.value = st?.speedScale ?? 1; sv.textContent = (+speedIn.value).toFixed(2);
  updateRangeFill(speedIn, 1);
}
animSel.onchange = () => {
  if (!animator) return;
  if (kimodoPlayer.state().active) kimodoPlayer.stop();
  const was = animator.state().clip;
  if (animSel.value) animator.play(animSel.value); else animator.stop();
  // clip -> clip crossfades and the cloth follows (idle -> run); to / from 'none' the pose jumps: restart the cloth
  if (!was || !animSel.value) { cloth?.reset(); breast.reset(); }
  syncAnimUI();
};
playBtn.onclick = () => {
  if (!animator) return;
  if (animator.state().paused) animator.resume(); else animator.pause();
  syncAnimUI();
};
jumpBtn.onclick = () => {
  if (!animator || animator.state().oneShot) return;
  const st = animator.state(), back = st.clip && CLIPS[st.clip]?.loop !== false && !st.clip.startsWith('idle_') && st.clip !== 'fall' ? st.clip : 'idle';
  if (!st.clip) { cloth?.reset(); breast.reset(); }
  if (st.paused) animator.resume();
  animator.play('jump', { fade: 0.15, then: back });
  syncAnimUI();
};
speedIn.oninput = () => { animator?.setSpeed(+speedIn.value); sv.textContent = (+speedIn.value).toFixed(2); updateRangeFill(speedIn, 1); };

function initAnimation() {
  humanoid = createHumanoid(body);
  animator = createAnimator(humanoid, { getBody: bodyValues });
  idleVary = createIdleVariation({ seed: +params.get('idleSeed') || (params.has('shot') ? 1 : 1 + Math.floor(Math.random() * 1e9)) });
  // URL params for tests/screenshots: ?anim=walk&animT=0.3 (seek + pause)&animSpeed=1.5
  if (params.has('animSpeed')) animator.setSpeed(+params.get('animSpeed'));
  const a = params.get('anim');
  if (a && CLIPS[a]) {
    animator.play(a, { fade: 0 });
    if (params.has('animT')) { animator.seek(+params.get('animT')); animator.pause(); }
    animator.update(0);
  }
  syncAnimUI();

  // Test hooks: window.__anim = the animator (+ t, boneWorldPos), window.__animProbe()
  const worldPos = j => {
    const b = humanoid.bones[j];
    if (!b) return null;
    humanoid.root.updateMatrixWorld(true);
    const v = b.getWorldPosition(new THREE.Vector3());
    return [v.x, v.y, v.z];
  };
  Object.defineProperty(animator, 't', { get: () => animator.state().time });
  animator.boneWorldPos = worldPos;
  animator.humanoid = humanoid;
  window.__anim = animator;
  window.__animProbe = () => {
    const st = animator.state(), lt = worldPos('leftToes'), rt = worldPos('rightToes');
    const lf = worldPos('leftFoot'), rf = worldPos('rightFoot');
    return { clip: st.clip, phase: st.phase, minToesY: Math.min(lt[1], rt[1]), minFootY: Math.min(lf[1], rf[1]),
      leftToes: lt, rightToes: rt };
  };
}

addEventListener('resize', () => {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(innerWidth, innerHeight);
  updateCameraOffset();
});
// ---- eye life: gaze target -> head-relative yaw/pitch -> look/blink morphs on every part ----
// The head's current rotation relative to its rest rotation is undone, so the angles are in the character's
// rest frame (glTF: faces +Z, its left is +X): yaw > 0 = the character's left, pitch > 0 = up.
const eyeRig = { head: null, restQ: null, eyeLocal: null, mid: null };
function initEyeRig() {
  const head = body.skeleton.bones.find(b => b.name === 'head');
  // the multi-material Eyes mesh arrives as primitives "Eyes_1".."Eyes_3" (sclera / iris / cornea)
  const eyes = parts.filter(m => /^Eyes(_\d+)?$/.test(m.name) || [].concat(m.material).some(x => /^(Iris|Cornea|Sclera|Eye)$/.test(x?.name || '')));
  if (!head) return;
  scene.updateMatrixWorld(true);
  let mid = new THREE.Vector3(0, 1.553, 0.118);          // fallback: eye centre of the neutral body
  if (eyes.length) {
    const box = new THREE.Box3();
    for (const m of eyes) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
    mid = box.getCenter(new THREE.Vector3());
  }
  eyeRig.mid = mid.clone();
  eyeRig.head = head;
  eyeRig.restQ = head.getWorldQuaternion(new THREE.Quaternion());
  eyeRig.eyeLocal = head.worldToLocal(mid.clone());
}
const mouseNDC = new THREE.Vector2(), ray = new THREE.Raycaster();
let mouseIn = false;
renderer.domElement.addEventListener('pointermove', e => {
  const r = renderer.domElement.getBoundingClientRect();
  mouseNDC.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  mouseIn = true;
});
renderer.domElement.addEventListener('pointerleave', () => { mouseIn = false; });
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _pl = new THREE.Plane();
let gazeOverride = null;                        // test hook: { yaw, pitch } in radians
function gazeTarget() {
  if (gazeOverride) return gazeOverride;
  if (!eyeRig.head || values.look === 'off') return null;
  eyeRig.head.localToWorld(_o.copy(eyeRig.eyeLocal));
  if (values.look === 'camera') _d.copy(cam.position);
  else {
    if (!mouseIn) return null;
    ray.setFromCamera(mouseNDC, cam);            // mouse ray hits a camera-facing plane 0.6 m in front of the eyes
    const n = cam.getWorldDirection(new THREE.Vector3());
    _pl.setFromNormalAndCoplanarPoint(n, _o.clone().addScaledVector(n, -0.6));
    if (!ray.ray.intersectPlane(_pl, _d)) return null;
  }
  _d.sub(_o);
  _q.copy(eyeRig.head.getWorldQuaternion(_q)).multiply(new THREE.Quaternion().copy(eyeRig.restQ).invert()).invert();
  _d.applyQuaternion(_q);
  return { yaw: Math.atan2(_d.x, _d.z), pitch: Math.atan2(_d.y, Math.hypot(_d.x, _d.z)) };
}
let lastEyeWeights = {};
function updateEyes(dt) {
  if (!body) return;
  if (!eyeRig.head) initEyeRig();
  lastEyeWeights = eyeLife.update(dt, gazeTarget());
  for (const m of parts) applyMorphWeights(m, lastEyeWeights);
}
// Test hooks: __eyes.state(), .weights(), .blinkNow(), .gaze(yawDeg, pitchDeg) (snap; null = release)
window.__eyes = {
  state: () => ({ ...eyeLife.state(), mode: values.look, eyeCentre: eyeRig.mid?.toArray().map(v => +v.toFixed(4)) }),
  weights: () => ({ ...lastEyeWeights }),
  blinkNow: () => eyeLife.blinkNow(),
  gaze: (yawDeg, pitchDeg) => {
    gazeOverride = yawDeg == null ? null : { yaw: yawDeg * Math.PI / 180, pitch: (pitchDeg || 0) * Math.PI / 180 };
    eyeLife.snapGaze(gazeOverride);
    updateEyes(0);
  },
  // set a fixed blink weight (screenshots): __eyes.hold({ blink_left: 1, blink_right: 1 }); hold(null) releases
  hold: w => { holdWeights = w; if (w) for (const m of parts) applyMorphWeights(m, w); },
};
let holdWeights = null;

// ---- cloth (web/cloth/runtime.js) ----
function initCloth(colliderJson) {
  try {
    cloth = createClothRuntime({
      THREE, scene, colliders: colliderJson, getBody: () => body,
      getInfluences: () => sliderInfluences(bodyValues()),
      // travel = the blended clip velocity (walk_back: backwards, strafe: sideways); speed along that direction
      getRootSpeed: () => Math.hypot(...(animator?.state().rootVelocity || [0, 0, 0])),
      getForward: () => { const v = animator?.state().rootVelocity || [0, 0, 0], l = Math.hypot(...v); return l > 1e-9 ? v.map(c => c / l) : [0, 0, 1]; },
      useWorker: params.get('clothWorker') !== '0',
    });
    cloth.setEnabled(values.cloth); cloth.setWind(values.wind);
  } catch (e) {                                  // no cloth: the garments stay plain skinned meshes
    console.error('[viewer] cloth disabled:', e);
    cloth = null;
  }
}
// Checkbox + wind slider in the clothes section, only if a garment of the catalog has cloth data.
let windLabelEl = null, windWrapEl = null;
function syncClothControlsUI() {
  if (!windLabelEl || !windWrapEl) return;
  const hide = !values.cloth;
  windLabelEl.hidden = hide;
  windWrapEl.hidden = hide;
}
function buildClothUI() {
  if (!cloth || !clothing.catalog?.items.some(i => i.cloth)) return;
  checkbox(secClothes, 'cloth');
  const l = document.createElement('label');
  const lTxt = Object.assign(document.createElement('span'), { className: 'label-text', textContent: t('wind') });
  const v = Object.assign(document.createElement('span'), { className: 'v', textContent: values.wind.toFixed(2) });
  l.append(lTxt, v);
  const wWrap = Object.assign(document.createElement('div'), { className: 'slider-wrap' });
  const r = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1, step: 0.05, value: values.wind });
  updateRangeFill(r, 0);
  r.setAttribute('aria-label', t('wind'));
  r.oninput = () => { values.wind = +r.value; v.textContent = values.wind.toFixed(2); updateRangeFill(r, 0); update(); };
  wWrap.append(r);
  windLabelEl = l;
  windWrapEl = wWrap;
  inputs.wind = { input: r, show: x => { r.value = x; v.textContent = (+x).toFixed(2); updateRangeFill(r, 0); } };
  secClothes.append(l, wWrap);
  syncClothControlsUI();
  onLangChange(() => { lTxt.textContent = t('wind'); r.setAttribute('aria-label', t('wind')); });
}

// ---- breast physics (web/breastphysics.js, docs/BREAST_PHYSICS.md) ----
// Driver: spine_03 (the chest bone). Its world rotation relative to its rest rotation turns the measured acceleration
// into the character's rest frame. Output: the dyn_breast_* morph weights on every part (body + garments carry them),
// so the chest of a T-shirt / coat moves with the body. Garments support the chest a little (less motion).
const breast = createBreastPhysics();
// by catalog id; every WORN item counts (worn, not drawn: the bra under a T-shirt still supports), combined as
// 1 - prod(1 - s) (combineSupport). Support stiffens / damps the spring, shortens its travel and scales the motion.
const BREAST_SUPPORT = { tshirt: 0.2, tshirt_raga: 0.2, tshirt_plain: 0.2, trenchcoat: 0.3, bra: 0.5, bra_plunge_smooth: 0.45, bra_ribbed_full: 0.7, shirt: 0.25, hoodie: 0.3, dress: 0.25, jacket: 0.2 };
const breastRig = { bone: null, restQ: null };
const _bp = new THREE.Vector3(), _bq = new THREE.Quaternion();
let breastWeights = zeroWeights(), breastScale = 0, breastSupport = 0, breastMs = 0, breastApplied = true;
let breastZeroed = new WeakSet();
function initBreastRig() {                      // at rest, before any clip plays (like initEyeRig)
  scene.updateMatrixWorld(true);
  breastRig.bone = body.skeleton.bones.find(b => b.name === 'spine_03') ?? null;
  if (breastRig.bone) breastRig.restQ = breastRig.bone.getWorldQuaternion(new THREE.Quaternion()).invert();
}
function updateBreast(dt) {
  const t0 = performance.now();
  const support = breastSupport = combineSupport(clothing.worn().map(id => BREAST_SUPPORT[id] ?? 0));
  breastScale = values.breastPhysics && breastRig.bone
    ? breastMotionScale({ gate: breastGate(values), size: values.breastSize, firmness: values.breastFirmness, support }) : 0;
  if (breastScale > 0) {
    breastRig.bone.getWorldPosition(_bp);
    breastRig.bone.getWorldQuaternion(_bq).multiply(breastRig.restQ);
    breastWeights = breast.step(dt, [_bp.x, _bp.y, _bp.z], [_bq.x, _bq.y, _bq.z, _bq.w], breastScale, support);
    for (const m of parts) applyMorphWeights(m, breastWeights);
    breastApplied = true;
  } else {                                       // off / male: zero the morphs once per part
    if (breastApplied) { breast.reset(); breastWeights = zeroWeights(); breastZeroed = new WeakSet(); breastApplied = false; }
    // a garment loaded later (outfit change, default underwear) starts with its glTF default weights, which are 1
    // for every target: without this its six dyn_breast_* morphs stayed at 1 while the body's were 0
    for (const m of parts) if (!breastZeroed.has(m)) { applyMorphWeights(m, breastWeights); breastZeroed.add(m); }
  }
  breastMs = 0.9 * breastMs + 0.1 * (performance.now() - t0);
}
// Test hook: __breast() -> { enabled, scale, weights, x, v, force, msPerFrame, morphs }; __breast.reset()
window.__breast = () => ({ enabled: values.breastPhysics, sex: sexOf(values), scale: +breastScale.toFixed(4), support: +breastSupport.toFixed(4),
  ...breast.state(), weights: { ...breastWeights }, msPerFrame: +breastMs.toFixed(4), morphs: Object.values(DYN_MORPHS) });
window.__breast.reset = () => breast.reset();

// One simulation frame: animator -> matrices -> eyes / hair capsules -> cloth. Manual mode (window.__cloth.manual)
// freezes real time; window.__cloth.advance(seconds) then steps everything at exactly 1/60 s (deterministic
// filmstrips; the cloth solves on the main thread meanwhile).
function tick(dt) {
  if (kimodoPlayer.state().active) {
    kimodoPlayer.update(dt);
  } else {
    if (animator && values.idleVary) idleVary?.update(dt, animator);
    animator?.update(dt);
  }
  if (body) {
    poseStudio.apply(!!animator?.state().clip || kimodoPlayer.state().active);
    scene.updateMatrixWorld();                  // bones after the animator: gaze frame + hair capsules + cloth
    if (holdWeights) for (const m of parts) applyMorphWeights(m, holdWeights);
    else updateEyes(dt);
    if (values.hairCollide) for (const [m, c] of colliders) if (m.visible) c.update();
    updateBreast(dt);                            // morph weights only: before the cloth skins the garments
    cloth?.update(dt, parts);
  }
}
let manual = false;
// Test hooks: __cloth() -> stats { enabled, mode, msPerFrame, solverMsPerStep, stepsPerFrame, garments: [{ id,
// stretchP99, penetrations, penetrationMm, steps, resets, ... }] }; __cloth.reset(); __cloth.manual(bool);
// __cloth.advance(seconds) (manual mode: fixed 1/60 s ticks + one render).
window.__cloth = () => cloth?.stats() ?? { enabled: false, mode: 'unavailable', garments: [] };
window.__cloth.reset = () => cloth?.reset();
window.__cloth.manual = on => {
  manual = !!on;
  cloth?.setSync(manual || params.get('clothWorker') === '0');
  clock.getDelta();
};
window.__cloth.advance = seconds => {
  const n = Math.max(0, Math.round(seconds * 60));
  for (let i = 0; i < n; i++) tick(1 / 60);
  renderer.render(scene, cam);
  return n;
};

const clock = new THREE.Clock();
let uiKey = '';
renderer.setAnimationLoop(() => {
  if (camAnim) {
    const rawT = Math.min(1, (performance.now() - camAnim.start) / camAnim.dur);
    const e = 1 - Math.pow(1 - rawT, 3);
    cam.position.lerpVectors(camAnim.fromPos, camAnim.toPos, e);
    ctl.target.lerpVectors(camAnim.fromTgt, camAnim.toTgt, e);
    if (rawT >= 1) camAnim = null;
  }
  ctl.update();
  const dt = clock.getDelta();
  if (!manual) tick(dt);
  // Keep the controls in sync when the animator is driven from code (window.__anim, URL params).
  if (animator) {
    const st = animator.state(), k = `${st.clip}|${st.paused}|${st.speedScale}`;
    if (k !== uiKey) { uiKey = k; syncAnimUI(); }
  }
  renderer.render(scene, cam);
});

// ---- agent control (MCP, web/agent_commands.js + web/bridge.js) and studio tools (web/studio_plus.js) ----
const VIEW_NAMES = ['front', 'side', 'back', 'face', 'face34', 'faceSide', 'eyes', 'mouth', 'torso', 'torsoSide', 'legs', 'headBack', 'shoulderBack'];

/** Renders the character centred (without the panel offset), cropped to a square of `size` px. */
function snapshot({ view, size = 768, type = 'image/png' } = {}) {
  const saved = { p: cam.position.clone(), t: ctl.target.clone() };
  camAnim = null;
  if (view) setView(view);
  cam.clearViewOffset();
  cam.updateProjectionMatrix();
  tick(0);
  renderer.render(scene, cam);
  const src = renderer.domElement, side = Math.min(src.width, src.height);
  const out = Object.assign(document.createElement('canvas'), { width: size, height: size });
  out.getContext('2d').drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, size, size);
  if (view) { cam.position.copy(saved.p); ctl.target.copy(saved.t); ctl.update(); }
  updateCameraOffset();
  renderer.render(scene, cam);
  return out.toDataURL(type, 0.85).split(',')[1];
}

/** Waits until hair and garments that are still loading have arrived. */
async function settled() {
  for (let i = 0; i < 600 && (hairPending || clothing.state().pending); i++) await new Promise(r => setTimeout(r, 50));
}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const app = {
  ready: () => window.__ready === true,
  getValues: () => window.__values(),
  extraState: () => ({ pose: poseStudio.getValues(), animation: animator?.state().clip ?? null }),
  set: (k, v) => window.__set(k, v),
  pushHistory: () => pushHistory(captureState()),
  undo: () => { if (!undoStack.length) throw new Error('nothing to undo'); const prev = undoStack.pop(); redoStack.push(captureState()); return restoreState(prev); },
  reset: () => resetBtn.onclick(),
  hairStyles: () => hairManifest?.styles.map(s => s.id) ?? [],
  clothing,
  presetIds: () => CHAR_PRESETS.map(p => p.id),
  applyPreset: id => applyCharPreset(CHAR_PRESETS.find(p => p.id === id)),
  lists: {
    posePresets: poseStudio.presets.map(p => p.id),
    poseJoints: poseStudio.controls.map(c => ({ id: c.id, min: c.min, max: c.max })),
    views: VIEW_NAMES,
    lights: Object.keys(LIGHT_PRESETS),
  },
  pose({ preset, joints, reset }) {
    if (kimodoPlayer.state().active) kimodoPlayer.stop();
    if (animator?.state().clip) animator.stop();
    if (reset) poseStudio.reset();
    if (preset) { poseStudio.reset(); poseStudio.applyPreset(preset); }
    for (const c of poseStudio.controls) if (joints[c.id] !== undefined) poseStudio.set(c.id, Math.max(c.min, Math.min(c.max, joints[c.id])));
    poseStudio.apply(false);
    syncPoseSliders();
    syncAnimUI();
  },
  animate({ clip, paused, speed }) {
    if (!animator) throw new Error('animation is not available');
    if (kimodoPlayer.state().active) kimodoPlayer.stop();
    if (speed !== undefined) animator.setSpeed(+speed);
    if (clip === 'none') animator.stop(); else if (clip) animator.play(clip);
    if (paused === true) animator.pause(); else if (paused === false) animator.resume();
    syncAnimUI();
  },
  view({ view, light, grid }) {
    if (view) setView(view);
    if (light) setLightPreset(light);
    if (grid !== undefined && grid !== gridHelper.visible) gridBtn.onclick();
  },
  screenshot: snapshot,
  settled,
  settings: () => exporterRef.settings(),
  loadSettings: s => exporterRef.applySettings(s),
  async exportFile({ format, animations, morphs }) {
    const sex = sexOf(values), stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    if (format === 'json') return { name: `raga_${sex}_${stamp}.json`, base64: toBase64(new TextEncoder().encode(JSON.stringify(exporterRef.settings(), null, 1))) };
    const glb = await exporterRef.exportGlb({ animations: animations ? 'all' : 'none', shape: morphs ? 'morphs' : 'baked' });
    return { name: `raga_${sex}_${stamp}.glb`, base64: toBase64(new Uint8Array(glb)) };
  },
};

const bridge = createBridge({ run: createAgentCommands(app) });
const studioPlus = createStudioPlus({
  app, bridge, t, onLangChange, section, ui, uiHeader: document.getElementById('ui-header'), uiTabs: uiTabsEl, uiShell,
  showToast, applyTab: applyActiveTab, updateCameraOffset, setTab: id => tabBtns[id]?.click(),
  randomize: async () => {
    const rnd = span => Math.round((Math.random() * 2 - 1) * span * 100) / 100;
    const pick = a => a[Math.floor(Math.random() * a.length)];
    pushHistory(captureState());
    for (const s of SLIDERS.filter(x => !x.binary)) {
      // random characters are always adults
      const v = s.id === 'age' ? Math.round(Math.random() * 60) / 100 : rnd(s.group === 'face' ? 0.55 : 0.4);
      await window.__set(s.id, v);
    }
    await window.__set('sex', pick(['male', 'female']));
    await window.__set('skin', pick(['#f2d2be', '#e0b496', '#c99a80', '#a97758', '#7d5238', '#4e3121']));
    await window.__set('eyeColor', pick(['#4a2f19', '#2b1b12', '#5b7f9e', '#4f7a58', '#7c6f64']));
    const hair = pick(['#1c1714', '#3b2a1e', '#6d3b24', '#b8945a', '#9e9e9e']);
    await window.__set('hairColor', hair);
    await window.__set('browColor', hair);
    if (hairManifest) await setHair(pick(hairManifest.styles).id);
  },
});
