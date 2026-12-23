// SPDX-License-Identifier: GPL-3.0-or-later
// MCP tool definitions. Tool raga_<name> runs command <name> in the open viewer (web/agent_commands.js).
const obj = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const str = description => ({ type: 'string', description });
const num = description => ({ type: 'number', description });
const bool = description => ({ type: 'boolean', description });
const map = description => ({ type: 'object', description, additionalProperties: { type: 'number' } });
const tool = (name, description, inputSchema = obj()) => ({ name: `raga_${name}`, description, inputSchema });

export const TOOLS = [
  tool('get_state', 'Current character: sex, sliders, colours, hair, outfit, pose, animation.'),
  tool('list_options', 'Every valid id: sliders, hair styles, clothing, character presets, pose presets and joints, animation clips, camera views, lights. Call this first.'),
  tool('set_body', 'Set sex and body / face / chest sliders (-1..1, 0 is neutral; age: -1 child, 1 old).',
    obj({ sex: { type: 'string', enum: ['male', 'female'] }, sliders: map('slider id -> value in -1..1') })),
  tool('set_appearance', 'Set colours (#rrggbb) and hair style ("none" = bald).',
    obj({ skin: str('skin colour'), eyeColor: str('eye colour'), hairColor: str('hair colour'), browColor: str('eyebrow colour'), hair: str('hair style id or "none"') })),
  tool('set_outfit', 'Replace the worn clothes. Characters below adult age are always kept dressed.',
    obj({ items: { type: 'array', items: { type: 'string' }, description: 'clothing ids; [] removes all (adults only)' },
      colors: { type: 'object', description: 'clothing id -> { primary, secondary } as #rrggbb', additionalProperties: { type: 'object' } } })),
  tool('apply_preset', 'Apply a character preset.', obj({ id: str('preset id') }, ['id'])),
  tool('set_pose', 'Pose the rig. Give a preset, or joint angles in degrees, or reset. Stops the animation.',
    obj({ preset: str('pose preset id'), joints: map('joint id -> degrees'), reset: bool('back to A-pose') })),
  tool('play_animation', 'Play, pause or stop an animation clip.',
    obj({ clip: str('clip id or "none"'), paused: bool('freeze the clip'), speed: num('playback speed') })),
  tool('set_view', 'Set camera view, lighting and floor grid.',
    obj({ view: str('camera view id'), light: str('light preset id'), grid: bool('show floor grid') })),
  tool('screenshot', 'PNG image of the character. Use it to check the result of your changes.',
    obj({ view: str('camera view id to shoot from'), size: num('image size in pixels, 256-1536 (default 768)') })),
  tool('export', 'Export the character to a file and return its path.',
    obj({ format: { type: 'string', enum: ['glb', 'json'], description: 'glb (default) or settings json' }, animations: bool('include all clips (glb)'), morphs: bool('keep shape keys (glb)') })),
  tool('load_character', 'Load settings previously exported as json.', obj({ settings: { type: 'object', description: 'settings object' } }, ['settings'])),
  tool('undo', 'Undo the last change.'),
  tool('reset', 'Reset the character to defaults (can be undone).'),
];
