// SPDX-License-Identifier: GPL-3.0-or-later
// Kimodo Qwen (Text-to-Motion) client & local GLB animation clip player for Nourivex Raga.
// Connects to a local kimodo-qwen-adapter FastAPI server (api.py) or loads baked animated .glb clips
// directly onto the character's 53-bone skeleton using THREE.AnimationMixer.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const KIMODO_URL_KEY = 'raga_kimodo_url';
export const DEFAULT_KIMODO_URL = 'http://127.0.0.1:8001';
export const KIMODO_QUANTS = ['q4', 'bf16', 'fp16', 'q8'];

export function getSavedKimodoUrl() {
  try {
    const v = localStorage.getItem(KIMODO_URL_KEY);
    return v && v.trim() ? v.trim().replace(/\/+$/, '') : DEFAULT_KIMODO_URL;
  } catch {
    return DEFAULT_KIMODO_URL;
  }
}

export function saveKimodoUrl(url) {
  const clean = (url || DEFAULT_KIMODO_URL).trim().replace(/\/+$/, '');
  try { localStorage.setItem(KIMODO_URL_KEY, clean); } catch {}
  return clean;
}

export function buildCliCommand({ prompt, quant = 'q4', frames = 150, steps = 50, seed = 42, sex = 'male', mode = 'setup', clipPath = 'raga_motion.npz' }) {
  if (mode === 'setup') {
    return 'bash tools/kimodo/setup.sh';
  }
  const safePrompt = (prompt || 'A person waves hello.').replace(/"/g, '\\"');
  const glbName = `raga_${sex}.glb`;
  if (mode === 'bake') {
    return `python tools/kimodo/kimodo_glb.py bake --glb ${glbName} --clip ${clipPath} --out raga_motion_${sex}.glb`;
  }
  return `python tools/kimodo/kimodo_glb.py animate --glb ${glbName} --prompt "${safePrompt}" --out raga_motion_${sex}.glb --quant ${quant} --frames ${frames} --steps ${steps} --seed ${seed}`;
}

/**
 * Remaps an imported AnimationClip's track targets onto Nourivex Raga's live skeleton bones.
 * Drops tracks for bones not present on the character so Three.js never warns or errors.
 */
export function retargetClipToRig(clip, body) {
  const boneNames = new Set((body?.skeleton?.bones || []).map(b => b.name));
  if (!boneNames.size) return null;
  const kept = [];
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf('.');
    if (dot < 0) continue;
    const rawTarget = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    const shortName = rawTarget.split('/').pop().split('|').pop();
    if (!boneNames.has(shortName)) continue;
    // Skip root translation on non-pelvis bones to avoid exploding meshes
    if (prop === 'position' && shortName !== 'root' && shortName !== 'pelvis' && shortName !== 'hips') continue;
    if (prop === 'scale') continue;
    const cloned = track.clone();
    cloned.name = `${shortName}.${prop}`;
    kept.push(cloned);
  }
  if (!kept.length) return null;
  return new THREE.AnimationClip(clip.name || 'kimodo_motion', clip.duration, kept);
}

export function createKimodoPlayer({ getBody, onStateChange } = {}) {
  let mixer = null;
  let mixerRoot = null;
  let action = null;
  let rawClip = null;
  let activeClipName = null;
  let paused = false;
  let loop = true;
  let speed = 1;
  let savedBones = null;

  const notify = () => onStateChange?.(state());

  function ensureMixer() {
    const body = getBody?.();
    if (!body?.skeleton) return null;
    const root = body.parent || body;
    if (!mixer || mixerRoot !== root) {
      if (mixer) mixer.stopAllAction();
      mixer = new THREE.AnimationMixer(root);
      mixerRoot = root;
    }
    return { mixer, body };
  }

  function snapshotBones(body) {
    if (!body?.skeleton) return null;
    return body.skeleton.bones.map(b => ({ bone: b, q: b.quaternion.clone(), p: b.position.clone() }));
  }

  function restoreBones() {
    if (!savedBones) return;
    for (const entry of savedBones) {
      entry.bone.quaternion.copy(entry.q);
      entry.bone.position.copy(entry.p);
    }
    savedBones = null;
  }

  function playClip(clip, name) {
    const ctx = ensureMixer();
    if (!ctx) throw new Error('Character rig is not ready yet.');
    const adapted = retargetClipToRig(clip, ctx.body);
    if (!adapted) throw new Error('No matching skeleton bones found in the animation clip.');
    if (!savedBones) savedBones = snapshotBones(ctx.body);
    if (action) {
      action.stop();
      mixer.uncacheAction(action.getClip());
    }
    rawClip = adapted;
    activeClipName = name || adapted.name || 'kimodo_motion';
    paused = false;
    action = mixer.clipAction(adapted);
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    action.timeScale = speed;
    action.play();
    mixer.update(0);
    notify();
    return activeClipName;
  }

  async function loadGlbFromBuffer(buffer, label = 'raga_motion.glb') {
    const loader = new GLTFLoader();
    const gltf = await new Promise((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });
    if (!gltf.animations?.length) {
      throw new Error('This GLB file contains no animation clips.');
    }
    const clip = gltf.animations[0];
    const name = clip.name && clip.name !== 'Animation' ? clip.name : label.replace(/\.glb$/i, '');
    return { name: playClip(clip, name), count: gltf.animations.length, duration: clip.duration };
  }

  async function loadGlbFile(file) {
    const buffer = await file.arrayBuffer();
    return loadGlbFromBuffer(buffer, file.name);
  }

  async function loadGlbUrl(url, label = 'raga_motion.glb') {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} loading motion GLB`);
    const buffer = await res.arrayBuffer();
    return loadGlbFromBuffer(buffer, label);
  }

  function stop() {
    if (action && mixer) {
      action.stop();
      mixer.uncacheAction(action.getClip());
    }
    action = null;
    rawClip = null;
    activeClipName = null;
    paused = false;
    restoreBones();
    notify();
  }

  function setPaused(p) {
    paused = !!p;
    if (action) action.paused = paused;
    notify();
  }

  function setLoop(on) {
    loop = !!on;
    if (action) {
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      action.clampWhenFinished = !loop;
    }
    notify();
  }

  function setSpeed(s) {
    speed = Number(s) || 1;
    if (action) action.timeScale = speed;
    notify();
  }

  function update(dt) {
    if (mixer && action && !paused) {
      mixer.update(dt);
    }
  }

  function state() {
    return {
      active: !!action,
      clipName: activeClipName,
      duration: rawClip?.duration ?? 0,
      paused,
      loop,
      speed,
    };
  }

  return {
    playClip,
    loadGlbFile,
    loadGlbBuffer: loadGlbFromBuffer,
    loadGlbUrl,
    stop,
    setPaused,
    setLoop,
    setSpeed,
    update,
    state,
  };
}

export async function checkKimodoHealth(baseUrl, timeoutMs = 2500) {
  const url = `${baseUrl.replace(/\/+$/, '')}/health`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    return { ok: data?.status === 'ok', data };
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'Timeout' : (err?.message || 'Offline') };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateKimodoMotion(baseUrl, { prompt, quant = 'q4', frames = 150, steps = 50, seed = 42, timeoutMs = 180000 }) {
  const root = baseUrl.replace(/\/+$/, '');
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // Prefer one-step /animate (returns playable animation-only .glb URL) on repo-bundled tools/kimodo/api.py
    const animRes = await fetch(`${root}/animate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, out: `raga_motion_${stamp}.glb`, quant, frames, steps, seed, anims_only: true }),
      signal: ctrl.signal,
    });
    if (animRes.ok) return await animRes.json();
    if (animRes.status !== 404 && animRes.status !== 405) {
      let detail = `HTTP ${animRes.status}`;
      try {
        const j = await animRes.json();
        detail = typeof j.detail === 'string' ? j.detail : (j.detail?.error || JSON.stringify(j.detail));
      } catch {}
      throw new Error(detail);
    }

    // Fallback to /generate (.npz) for older upstream api.py instances
    const outName = `raga_motion_${stamp}.npz`;
    const res = await fetch(`${root}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, out: outName, quant, frames, steps, seed }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        detail = typeof j.detail === 'string' ? j.detail : (j.detail?.error || JSON.stringify(j.detail));
      } catch {}
      throw new Error(detail);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
