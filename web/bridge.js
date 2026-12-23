// SPDX-License-Identifier: GPL-3.0-or-later
// Link between this page and the studio server (mcp/server.mjs): commands arrive as server-sent events, results are
// POSTed back. Without the studio server (plain static hosting) the bridge stays unavailable.
const KEY = 'raga_mcp';

export function createBridge({ run }) {
  let info = null, source = null, state = 'unavailable';
  const listeners = [];
  const setState = s => { state = s; for (const fn of listeners) fn(); };
  const allowed = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };

  async function answer(msg) {
    let body;
    try { body = { id: msg.id, ok: true, result: await run(msg.cmd, msg.args) }; }
    catch (e) { body = { id: msg.id, ok: false, error: String(e?.message || e) }; }
    await fetch('./bridge/result', {
      method: 'POST', headers: { authorization: `Bearer ${info.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).catch(e => console.error('[bridge] result not delivered', e));
    for (const fn of listeners) fn();
  }

  function close(next = 'off') { source?.close(); source = null; setState(next); }
  function open() {
    if (!info || source) return;
    setState('connecting');
    source = new EventSource(`./bridge/events?token=${encodeURIComponent(info.token)}`);
    source.onopen = () => setState('on');
    source.onerror = () => setState('connecting');
    source.onmessage = e => answer(JSON.parse(e.data));
    source.addEventListener('replaced', () => close('replaced'));   // a newer window is now the target
  }

  async function refresh() {
    try {
      const r = await fetch('./api/status', { cache: 'no-store' });
      const j = r.ok ? await r.json() : null;
      info = j?.app === 'raga' ? j : null;
    } catch { info = null; }
    return info;
  }

  refresh().then(found => { if (!found) setState('unavailable'); else if (allowed()) open(); else setState('off'); });

  return {
    refresh,
    info: () => info,
    state: () => state,
    onChange: fn => listeners.push(fn),
    setAllowed(on) {
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
      if (on) open(); else close();
    },
  };
}
