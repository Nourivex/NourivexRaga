// SPDX-License-Identifier: GPL-3.0-or-later
// The part of the Model Context Protocol this server needs (JSON-RPC 2.0, tools only). No dependencies.
import { TOOLS } from './tools.mjs';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const INSTRUCTIONS = 'Controls the Raga 3D character studio open in the user\'s browser. Call raga_list_options once, change the character, then raga_screenshot to check it. Changes can be undone with raga_undo.';

const toContent = value => {
  if (value?.image) return [{ type: 'image', data: value.image, mimeType: 'image/png' }];
  return [{ type: 'text', text: JSON.stringify(value ?? { ok: true }) }];
};

/** Returns the response object, or null for notifications. ctx.callTool(name, args) runs a tool. */
export async function handleRpc(msg, ctx) {
  if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string') {
    return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'invalid request' } };
  }
  const { id, method, params = {} } = msg;
  if (id === undefined) return null;
  const ok = result => ({ jsonrpc: '2.0', id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (method === 'initialize') {
    return ok({
      protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
      capabilities: { tools: {} }, serverInfo: { name: 'raga', version: '1.0.0' }, instructions: INSTRUCTIONS,
    });
  }
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: TOOLS });
  if (method === 'tools/call') {
    if (!TOOLS.some(t => t.name === params.name)) return fail(-32602, `unknown tool: ${params.name}`);
    try {
      return ok({ content: toContent(await ctx.callTool(params.name, params.arguments ?? {})) });
    } catch (e) {
      return ok({ content: [{ type: 'text', text: String(e?.message || e) }], isError: true });
    }
  }
  return fail(-32601, `method not found: ${method}`);
}
