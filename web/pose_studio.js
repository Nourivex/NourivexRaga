// SPDX-License-Identifier: GPL-3.0-or-later
// Lightweight Rig Pose Studio for CharacterCreator's 53-bone MPFB rig.
// Applies additive Euler deltas (degrees) in the character rest frame on top of
// the animator's pose (or rest pose when stopped), so bone roll never skews axes.

import * as THREE from 'three';

export const POSE_CONTROLS = [
  { id: 'headYaw',   bone: 'head',       axis: 'y', min: -60, max: 60, key: 'poseHeadYaw' },
  { id: 'headPitch', bone: 'head',       axis: 'x', min: -40, max: 40, key: 'poseHeadPitch' },
  { id: 'headTilt',  bone: 'head',       axis: 'z', min: -35, max: 35, key: 'poseHeadTilt' },
  { id: 'spineBend', bone: 'spine_02',   axis: 'x', min: -30, max: 40, key: 'poseSpineBend' },
  { id: 'spineTwist',bone: 'spine_02',   axis: 'y', min: -40, max: 40, key: 'poseSpineTwist' },
  { id: 'armLUp',    bone: 'upperarm_l', axis: 'z', min: -55, max: 90, key: 'poseArmLUp' },
  { id: 'armLFwd',   bone: 'upperarm_l', axis: 'x', min: -80, max: 80, key: 'poseArmLFwd' },
  { id: 'elbowL',    bone: 'lowerarm_l', axis: 'x', min: -10, max: 130, key: 'poseElbowL' },
  { id: 'armRUp',    bone: 'upperarm_r', axis: 'z', min: -90, max: 55, key: 'poseArmRUp' },
  { id: 'armRFwd',   bone: 'upperarm_r', axis: 'x', min: -80, max: 80, key: 'poseArmRFwd' },
  { id: 'elbowR',    bone: 'lowerarm_r', axis: 'x', min: -10, max: 130, key: 'poseElbowR' },
  { id: 'thighL',    bone: 'thigh_l',    axis: 'x', min: -85, max: 45, key: 'poseThighL' },
  { id: 'kneeL',     bone: 'calf_l',     axis: 'x', min: 0,   max: 120, key: 'poseKneeL' },
  { id: 'thighR',    bone: 'thigh_r',    axis: 'x', min: -85, max: 45, key: 'poseThighR' },
  { id: 'kneeR',     bone: 'calf_r',     axis: 'x', min: 0,   max: 120, key: 'poseKneeR' },
];

export const POSE_PRESETS = [
  {
    id: 'apose', key: 'presetAPose',
    vals: {},
  },
  {
    id: 'relaxed', key: 'presetRelaxed',
    vals: { armLUp: -26, armRUp: 26, elbowL: 16, elbowR: 16, headYaw: -8, headPitch: 4, spineBend: -3 },
  },
  {
    id: 'contra', key: 'presetContra',
    vals: { spineTwist: -10, spineBend: -4, headYaw: 12, headTilt: -5, armLUp: -30, armRUp: 24, elbowL: 22, elbowR: 12, thighL: -8, kneeL: 12 },
  },
  {
    id: 'hero', key: 'presetHero',
    vals: { spineBend: -8, headPitch: -6, armLUp: -18, armRUp: 18, armLFwd: 8, armRFwd: 8, elbowL: 24, elbowR: 24 },
  },
  {
    id: 'wave', key: 'presetWave',
    vals: { armRUp: -55, armRFwd: -25, elbowR: 75, headYaw: -10, headTilt: 5, armLUp: -28, elbowL: 15 },
  },
  {
    id: 'crouch', key: 'presetCrouch',
    vals: { spineBend: 22, headPitch: -15, thighL: -48, thighR: -48, kneeL: 65, kneeR: 65, armLFwd: -25, armRFwd: -25, elbowL: 45, elbowR: 45 },
  },
];

const AXES = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

export function createPoseStudio(getBody) {
  const values = Object.fromEntries(POSE_CONTROLS.map(c => [c.id, 0]));
  const _qDelta = new THREE.Quaternion();
  const _qWorld = new THREE.Quaternion();
  const _qParent = new THREE.Quaternion();
  const _qLocal = new THREE.Quaternion();

  const findBone = name => getBody()?.skeleton?.bones.find(b => b.name === name) ?? null;

  function hasOffset() {
    for (const c of POSE_CONTROLS) if (Math.abs(values[c.id]) > 0.01) return true;
    return false;
  }

  /** Apply manual joint deltas in world character space after animator.update(). */
  function apply(animatorActive = false) {
    if (!hasOffset()) return;
    const body = getBody();
    if (!body?.skeleton) return;
    // If no animation is running, reset affected bones to bind pose first so deltas don't accumulate
    if (!animatorActive) {
      for (const c of POSE_CONTROLS) {
        const b = findBone(c.bone);
        if (b && b.userData.__restQ) b.quaternion.copy(b.userData.__restQ);
      }
    }
    body.parent?.updateMatrixWorld(true);
    for (const c of POSE_CONTROLS) {
      const deg = values[c.id];
      if (Math.abs(deg) <= 0.01) continue;
      const b = findBone(c.bone);
      if (!b || !b.parent) continue;
      _qDelta.setFromAxisAngle(AXES[c.axis], (deg * Math.PI) / 180);
      b.parent.getWorldQuaternion(_qParent);
      b.getWorldQuaternion(_qWorld);
      _qWorld.premultiply(_qDelta);
      _qLocal.copy(_qParent).invert().multiply(_qWorld);
      b.quaternion.copy(_qLocal);
    }
  }

  function snapshotRest() {
    const body = getBody();
    if (!body?.skeleton) return;
    for (const b of body.skeleton.bones) {
      b.userData.__restQ = b.quaternion.clone();
    }
  }

  function set(id, deg) {
    if (!(id in values)) return;
    values[id] = Number(deg) || 0;
  }

  function applyPreset(presetId) {
    const p = POSE_PRESETS.find(x => x.id === presetId);
    if (!p) return;
    for (const c of POSE_CONTROLS) values[c.id] = p.vals[c.id] ?? 0;
  }

  function reset() {
    for (const c of POSE_CONTROLS) values[c.id] = 0;
    const body = getBody();
    if (!body?.skeleton) return;
    for (const b of body.skeleton.bones) {
      if (b.userData.__restQ) b.quaternion.copy(b.userData.__restQ);
    }
  }

  return {
    controls: POSE_CONTROLS,
    presets: POSE_PRESETS,
    getValues: () => ({ ...values }),
    get: id => values[id] ?? 0,
    set,
    applyPreset,
    reset,
    snapshotRest,
    apply,
    hasOffset,
  };
}
