// SPDX-License-Identifier: GPL-3.0-or-later
// MCP protocol, studio server (auth, static files, bridge) and the agent command layer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handleRpc } from '../mcp/protocol.mjs';
import { TOOLS } from '../mcp/tools.mjs';
import { startStudio } from '../mcp/server.mjs';
import { createAgentCommands, COMMANDS } from '../web/agent_commands.js';
import { coverMinor } from '../web/clothing_rules.js';

const catalog = JSON.parse(readFileSync(new URL('../output/clothing.json', import.meta.url)));

test('minor outfit is always covered, adult outfit is untouched', () => {
  assert.deepEqual(coverMinor(catalog, [], false), []);
  const slot = id => catalog.items.find(i => i.id === id);
  for (const ids of [[], ['shoes'], ['bra', 'skirt'], ['tshirt'], ['dress']]) {
    const out = coverMinor(catalog, ids, true);
    const used = new Set(out.flatMap(id => slot(id).occupies ?? [slot(id).slot]));
    assert.ok(used.has('top') && used.has('bottom'), `${ids} -> ${out}`);
    assert.ok(!out.includes('bra'));
  }
});

test('protocol: initialize, tools/list, unknown method, notification', async () => {
  const ctx = { callTool: async () => ({}) };
  const init = await handleRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }, ctx);
  assert.equal(init.result.protocolVersion, '2025-03-26');
  assert.ok(init.result.capabilities.tools);
  const list = await handleRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, ctx);
  assert.equal(list.result.tools.length, TOOLS.length);
  assert.equal((await handleRpc({ jsonrpc: '2.0', id: 3, method: 'nope' }, ctx)).error.code, -32601);
  assert.equal(await handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, ctx), null);
});

test('protocol: tool failure is reported as isError, unknown tool as invalid params', async () => {
  const ctx = { callTool: async () => { throw new Error('boom'); } };
  const r = await handleRpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: TOOLS[0].name } }, ctx);
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /boom/);
  const u = await handleRpc({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'x' } }, ctx);
  assert.equal(u.error.code, -32602);
});

test('every tool has a browser command', () => {
  assert.deepEqual(TOOLS.map(t => t.name.replace(/^raga_/, '')).sort(), [...COMMANDS].sort());
});

function fakeApp() {
  const values = { gender: 1, age: 0, height: 0, hair: null };
  const log = [];
  let worn = ['briefs'];
  return {
    log, values,
    ready: () => true,
    getValues: () => ({ ...values }),
    set: async (k, v) => { log.push(['set', k, v]); if (k === 'sex') values.gender = v === 'male' ? 1 : -1; else values[k] = v; },
    pushHistory: () => log.push(['history']),
    hairStyles: () => ['short02', 'bob02'],
    clothing: { catalog, worn: () => [...worn], setOutfit: async ids => { worn = [...ids]; }, colors: () => ({}) },
  };
}

test('commands: set_body validates and records one undo step', async () => {
  const app = fakeApp(), run = createAgentCommands(app);
  await run('set_body', { sex: 'female', sliders: { height: 0.5 } });
  assert.equal(app.values.height, 0.5);
  assert.equal(app.log.filter(l => l[0] === 'history').length, 1);
  await assert.rejects(run('set_body', { sliders: { nope: 1 } }), /unknown slider/);
  await assert.rejects(run('set_body', { sliders: { height: 3 } }), /-1\.\.1/);
  assert.equal(app.values.height, 0.5);
});

test('commands: appearance rejects bad colour and unknown hair before changing anything', async () => {
  const app = fakeApp(), run = createAgentCommands(app);
  await assert.rejects(run('set_appearance', { skin: 'red' }), /#rrggbb/);
  await assert.rejects(run('set_appearance', { skin: '#000000', hair: 'mohawk' }), /unknown hair/);
  assert.equal(app.log.length, 0);
});

test('commands: page not ready', async () => {
  const run = createAgentCommands({ ...fakeApp(), ready: () => false });
  await assert.rejects(run('get_state', {}), /loading/);
});

const request = (port, { method = 'GET', path = '/', headers = {}, body } = {}) => new Promise((res, rej) => {
  const r = http.request({ host: '127.0.0.1', port, method, path, headers }, m => {
    const c = [];
    m.on('data', d => c.push(d));
    m.on('end', () => res({ status: m.statusCode, headers: m.headers, text: Buffer.concat(c).toString() }));
  });
  r.on('error', rej);
  r.end(body);
});

test('server: static files, auth, host/origin checks, bridge round trip, export to disk', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'raga-'));
  const s = await startStudio({ port: 0, dataDir: dir });
  const auth = { authorization: `Bearer ${s.token}`, 'content-type': 'application/json' };
  const rpc = (method, params, headers = auth) =>
    request(s.port, { method: 'POST', path: '/mcp', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  try {
    assert.match((await request(s.port)).text, /<title>Raga/);
    assert.equal((await request(s.port, { path: '/clothing.json' })).status, 200);
    assert.equal((await request(s.port, { path: '/..%2fpackage.json' })).status, 404);
    assert.equal((await rpc('ping', {}, {})).status, 401);
    assert.equal((await rpc('ping', {}, { ...auth, origin: 'http://evil.example' })).status, 403);
    assert.equal((await request(s.port, { path: '/api/status', headers: { host: 'evil.example' } })).status, 403);
    assert.equal((await request(s.port, { path: '/api/status', headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);

    const off = JSON.parse((await rpc('tools/call', { name: 'raga_get_state' })).text);
    assert.equal(off.result.isError, true);

    // a fake page: answers every command over the bridge
    let stream;
    await new Promise(ready => {
      stream = http.get({ host: '127.0.0.1', port: s.port, path: `/bridge/events?token=${s.token}` }, m => {
        let buf = '';
        m.on('data', d => {
          buf += d;
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
            if (chunk.startsWith(':')) { ready(); continue; }
            const c = JSON.parse(chunk.replace(/^data: /, ''));
            const result = c.cmd === 'export'
              ? { file: { name: '../../x.glb', base64: Buffer.from('glTF').toString('base64') } } : { cmd: c.cmd };
            request(s.port, { method: 'POST', path: '/bridge/result', headers: auth, body: JSON.stringify({ id: c.id, ok: true, result }) });
          }
        });
      });
    });
    const state = JSON.parse((await rpc('tools/call', { name: 'raga_get_state' })).text);
    assert.match(state.result.content[0].text, /get_state/);
    const exp = JSON.parse((await rpc('tools/call', { name: 'raga_export' })).text);
    const path = JSON.parse(exp.result.content[0].text).path;
    assert.equal(path, join(dir, 'exports', 'x.glb'));
    assert.equal(readFileSync(path, 'utf8'), 'glTF');
    stream.destroy();
  } finally {
    await s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
