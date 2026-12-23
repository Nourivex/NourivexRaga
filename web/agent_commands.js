// SPDX-License-Identifier: GPL-3.0-or-later
// Commands an AI agent can run (MCP tool raga_<name>). No three.js: everything goes through `app` (web/main.js).
// Each command checks all arguments before it changes anything, and records one undo step.
import { SLIDERS } from './character.js';
import { CLIPS } from './animation/clips.js';

const CLIP_IDS = Object.keys(CLIPS);
const COLOR_KEYS = ['skin', 'eyeColor', 'hairColor', 'browColor'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const BODY_SLIDERS = SLIDERS.filter(s => !s.binary);

const oneOf = (what, value, list) => { if (!list.includes(value)) throw new Error(`unknown ${what} "${value}". Valid: ${list.join(', ')}`); };
const colour = (name, v) => { if (typeof v !== 'string' || !HEX.test(v)) throw new Error(`${name} must be a #rrggbb colour`); };

const HANDLERS = {
  get_state: app => ({ ...app.getValues(), sex: app.getValues().gender < 0 ? 'female' : 'male',
    outfit: app.clothing.worn(), ...app.extraState?.() }),

  list_options: app => ({
    sliders: BODY_SLIDERS.map(s => ({ id: s.id, group: s.group, range: [-1, 1] })),
    sex: ['male', 'female'], colors: COLOR_KEYS, hair: ['none', ...app.hairStyles()],
    clothing: app.clothing.catalog?.items.map(i => ({ id: i.id, slot: i.slot, sex: i.sex ?? 'any' })) ?? [],
    characterPresets: app.presetIds(), posePresets: app.lists.posePresets, poseJoints: app.lists.poseJoints,
    clips: ['none', ...CLIP_IDS], views: app.lists.views, lights: app.lists.lights,
  }),

  async set_body(app, { sex, sliders = {} }) {
    if (sex !== undefined) oneOf('sex', sex, ['male', 'female']);
    for (const [id, v] of Object.entries(sliders)) {
      oneOf('slider', id, BODY_SLIDERS.map(s => s.id));
      if (typeof v !== 'number' || !(v >= -1 && v <= 1)) throw new Error(`${id} must be a number in -1..1`);
    }
    app.pushHistory();
    if (sex !== undefined) await app.set('sex', sex);
    for (const [id, v] of Object.entries(sliders)) await app.set(id, v);
    await app.settled?.();
    return HANDLERS.get_state(app);
  },

  async set_appearance(app, args) {
    const colors = COLOR_KEYS.filter(k => args[k] !== undefined);
    for (const k of colors) colour(k, args[k]);
    if (args.hair !== undefined) oneOf('hair', args.hair, ['none', ...app.hairStyles()]);
    app.pushHistory();
    for (const k of colors) await app.set(k, args[k]);
    if (args.hair !== undefined) await app.set('hair', args.hair === 'none' ? null : args.hair);
    return HANDLERS.get_state(app);
  },

  async set_outfit(app, { items, colors = {} }) {
    const known = app.clothing.catalog?.items.map(i => i.id) ?? [];
    for (const id of items ?? []) oneOf('clothing item', id, known);
    for (const [id, c] of Object.entries(colors)) {
      oneOf('clothing item', id, known);
      for (const k of ['primary', 'secondary']) if (c?.[k] !== undefined) colour(`${id}.${k}`, c[k]);
    }
    app.pushHistory();
    if (items) await app.clothing.setOutfit(items.length ? items : 'none');
    for (const [id, c] of Object.entries(colors)) await app.set('clothColor', { id, ...c });
    return { outfit: app.clothing.worn() };
  },

  async apply_preset(app, { id }) {
    oneOf('preset', id, app.presetIds());
    await app.applyPreset(id);                        // records its own undo step
    return HANDLERS.get_state(app);
  },

  set_pose(app, { preset, joints = {}, reset }) {
    if (preset !== undefined) oneOf('pose preset', preset, app.lists.posePresets);
    for (const [id, v] of Object.entries(joints)) {
      oneOf('joint', id, app.lists.poseJoints.map(j => j.id));
      if (!Number.isFinite(v)) throw new Error(`${id} must be a number (degrees)`);
    }
    app.pushHistory();
    app.pose({ preset, joints, reset });
    return HANDLERS.get_state(app);
  },

  play_animation(app, { clip, paused, speed }) {
    if (clip !== undefined) oneOf('clip', clip, ['none', ...CLIP_IDS]);
    app.animate({ clip, paused, speed });
    return HANDLERS.get_state(app);
  },

  set_view(app, { view, light, grid }) {
    if (view !== undefined) oneOf('view', view, app.lists.views);
    if (light !== undefined) oneOf('light', light, app.lists.lights);
    app.view({ view, light, grid });
    return { ok: true };
  },

  async screenshot(app, { view, size = 768 }) {
    if (view !== undefined) oneOf('view', view, app.lists.views);
    await app.settled?.();
    return { image: app.screenshot({ view, size: Math.round(Math.max(256, Math.min(1536, +size || 768))) }) };
  },

  async export(app, { format = 'glb', animations = false, morphs = false }) {
    oneOf('format', format, ['glb', 'json']);
    await app.settled?.();
    return { file: await app.exportFile({ format, animations, morphs }) };
  },

  async load_character(app, { settings }) {
    if (!settings || typeof settings !== 'object') throw new Error('settings must be an object');
    app.pushHistory();
    await app.loadSettings(settings);
    return HANDLERS.get_state(app);
  },

  async undo(app) { await app.undo(); return HANDLERS.get_state(app); },
  async reset(app) { await app.reset(); return HANDLERS.get_state(app); },
};

export const COMMANDS = Object.keys(HANDLERS);

/** Returns run(name, args). Commands run one at a time, in order. */
export function createAgentCommands(app) {
  let queue = Promise.resolve();
  return (name, args = {}) => {
    const job = queue.then(async () => {
      if (!HANDLERS[name]) throw new Error(`unknown command ${name}`);
      if (!app.ready()) throw new Error('the viewer is still loading, try again in a moment');
      return HANDLERS[name](app, args);
    });
    queue = job.catch(() => {});
    return job;
  };
}
