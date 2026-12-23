#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Raga studio server: serves web/ + output/ and lets AI agents drive the open viewer over MCP.
//
//   node mcp/server.mjs            app on http://127.0.0.1:8765/ , MCP (Streamable HTTP) on /mcp
//   node mcp/server.mjs --stdio    MCP over stdio; forwards to a running studio or starts one
//
// Env: RAGA_PORT (default 8765). Binds 127.0.0.1 only; /mcp and /bridge need the token in build/mcp-token.
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createInterface } from 'node:readline';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handleRpc } from './protocol.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STATIC_DIRS = [join(ROOT, 'web'), join(ROOT, 'output')];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const MAX_BODY = 200 * 1024 * 1024;

async function loadToken(dataDir) {
  const file = join(dataDir, 'mcp-token');
  try {
    const saved = (await readFile(file, 'utf8')).trim();
    if (saved) return saved;
  } catch {}
  const token = randomBytes(24).toString('hex');
  await mkdir(dataDir, { recursive: true });
  await writeFile(file, token, { mode: 0o600 });
  return token;
}

const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function readBody(req) {
  return new Promise((res, rej) => {
    const chunks = [];
    let size = 0;
    req.on('data', d => {
      size += d.length;
      if (size > MAX_BODY) { rej(new Error('body too large')); req.destroy(); } else chunks.push(d);
    });
    req.on('end', () => res(Buffer.concat(chunks).toString()));
    req.on('error', rej);
  });
}

const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

export async function startStudio({ port = 8765, dataDir = join(ROOT, 'build'), timeoutMs = 60000 } = {}) {
  const token = await loadToken(dataDir);
  let page = null;                                    // the SSE response of the newest connected viewer
  const pending = new Map();                          // command id -> { res, rej, timer }
  const activity = [];

  function command(cmd, args) {
    if (!page) return Promise.reject(new Error(`No viewer connected. Open http://127.0.0.1:${actualPort}/ and allow agent control in Settings.`));
    const id = randomUUID();
    return new Promise((res, rej) => {
      const timer = setTimeout(() => { pending.delete(id); rej(new Error(`the viewer did not answer within ${timeoutMs / 1000} s`)); }, timeoutMs);
      pending.set(id, { res, rej, timer });
      page.write(`data: ${JSON.stringify({ id, cmd, args })}\n\n`);
    });
  }

  async function callTool(name, args) {
    const cmd = name.replace(/^raga_/, '');
    activity.push({ time: Date.now(), tool: name });
    if (activity.length > 50) activity.shift();
    const result = await command(cmd, args);
    if (!result?.file) return result;
    const dir = join(dataDir, 'exports');             // files from the page are written here and nowhere else
    await mkdir(dir, { recursive: true });
    const fileName = basename(String(result.file.name)).replace(/[^\w.-]/g, '_').replace(/^\.+/, '') || 'export.bin';
    const path = join(dir, fileName);
    const data = Buffer.from(result.file.base64, 'base64');
    await writeFile(path, data);
    return { path, bytes: data.length };
  }

  async function serveStatic(pathname, res) {
    let rel;
    try { rel = decodeURIComponent(pathname); } catch { return send(res, 404); }
    if (rel.endsWith('/')) rel += 'index.html';
    for (const dir of STATIC_DIRS) {
      const file = resolve(dir, `.${rel}`);
      if (!file.startsWith(dir + sep)) continue;
      try {
        if (!(await stat(file)).isFile()) continue;
      } catch { continue; }
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
      return createReadStream(file).pipe(res);
    }
    return send(res, 404);
  }

  async function handle(req, res) {
    const hosts = [`127.0.0.1:${actualPort}`, `localhost:${actualPort}`];
    // Host check stops DNS rebinding, Origin check stops other web pages.
    if (!hosts.includes(req.headers.host)) return send(res, 403, { error: 'bad host' });
    const origin = req.headers.origin;
    if (origin && !hosts.some(h => origin === `http://${h}`)) return send(res, 403, { error: 'bad origin' });
    const url = new URL(req.url, `http://${req.headers.host}`);
    const authorised = () => same(String(req.headers.authorization ?? ''), `Bearer ${token}`);

    if (url.pathname === '/api/status') {
      if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, { error: 'cross-site' });
      return send(res, 200, { app: 'raga', token, port: actualPort, connected: !!page, stdio: fileURLToPath(import.meta.url), activity: activity.slice(-10) });
    }
    if (url.pathname === '/bridge/events') {
      if (!same(url.searchParams.get('token') ?? '', token)) return send(res, 401, { error: 'bad token' });
      page?.end('event: replaced\ndata: {}\n\n');
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': ok\n\n');
      page = res;
      const beat = setInterval(() => res.write(': beat\n\n'), 20000);
      res.on('close', () => { clearInterval(beat); if (page === res) page = null; });
      return undefined;
    }
    if (url.pathname === '/bridge/result' && req.method === 'POST') {
      if (!authorised()) return send(res, 401, { error: 'bad token' });
      const m = JSON.parse(await readBody(req));
      const p = pending.get(m.id);
      if (p) {
        pending.delete(m.id);
        clearTimeout(p.timer);
        if (m.ok) p.res(m.result); else p.rej(new Error(m.error || 'command failed'));
      }
      return send(res, 200, {});
    }
    if (url.pathname === '/mcp') {
      if (!authorised()) return send(res, 401, { error: 'missing or wrong bearer token' });
      if (req.method !== 'POST') return send(res, 405);
      let msg;
      try { msg = JSON.parse(await readBody(req)); } catch { return send(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }); }
      const reply = await handleRpc(msg, { callTool });
      return reply ? send(res, 200, reply) : send(res, 202);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405);
    return serveStatic(url.pathname, res);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(e => { console.error('[raga]', e); if (!res.headersSent) send(res, 500, { error: 'server error' }); });
  });
  let actualPort = port;
  await new Promise((res, rej) => { server.once('error', rej); server.listen(port, '127.0.0.1', res); });
  actualPort = server.address().port;

  return {
    port: actualPort, token, callTool,
    close: () => new Promise(res => {
      for (const p of pending.values()) clearTimeout(p.timer);
      server.close(() => res());
      server.closeAllConnections();
    }),
  };
}

async function main() {
  const port = Number(process.env.RAGA_PORT) || 8765;
  const stdio = process.argv.includes('--stdio');
  let studio = null;
  try {
    studio = await startStudio({ port });
  } catch (e) {
    if (e.code !== 'EADDRINUSE' || !stdio) throw e;   // stdio: a studio is already running, forward to it
  }
  // stdout carries the protocol in stdio mode, so messages go to stderr
  console.error(`Raga studio: http://127.0.0.1:${port}/  (MCP: http://127.0.0.1:${port}/mcp)`);
  if (!stdio) return;
  const forward = async msg => {
    const token = await loadToken(join(ROOT, 'build'));
    const r = await fetch(`http://127.0.0.1:${port}/mcp`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(msg),
    });
    if (r.status === 202) return null;
    if (!r.ok) throw new Error(`port ${port}: HTTP ${r.status}`);
    return r.json();
  };
  const lines = createInterface({ input: process.stdin });
  lines.on('line', async line => {
    if (!line.trim()) return;
    let msg, reply;
    try { msg = JSON.parse(line); } catch { return; }
    try {
      reply = studio ? await handleRpc(msg, studio) : await forward(msg);
    } catch (e) {
      reply = msg.id === undefined ? null : { jsonrpc: '2.0', id: msg.id, error: { code: -32603, message: String(e.message || e) } };
    }
    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
  });
  lines.on('close', () => { studio?.close(); });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error(e.code === 'EADDRINUSE' ? 'Port is in use. Set RAGA_PORT or stop the other server.' : e); process.exit(1); });
}
