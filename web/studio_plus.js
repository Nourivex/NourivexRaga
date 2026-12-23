// SPDX-License-Identifier: GPL-3.0-or-later
// Studio tools on top of the viewer UI: search, quick actions, saved characters, settings (display + MCP), shortcuts.
const SAVED_KEY = 'raga_saved';
const PREF_KEY = 'raga_prefs';
const GEAR = '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>';

const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};
const readJson = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };

export function createStudioPlus(d) {
  const { t, onLangChange } = d;
  const label = (node, key, prop = 'textContent') => { node[prop] = t(key); onLangChange(() => { node[prop] = t(key); }); return node; };
  const button = (key, onclick, className = '') => label(el('button', { type: 'button', onclick, className }), key);

  // ---- preferences ----
  const prefs = { width: 300, scale: 100, ...readJson(PREF_KEY, {}) };
  function applyPrefs() {
    document.documentElement.style.setProperty('--drawer-w', `${prefs.width}px`);
    d.uiShell.style.zoom = prefs.scale / 100;
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {}
    requestAnimationFrame(d.updateCameraOffset);
  }

  // ---- search: filters rows (a label or button plus the controls under it) across all tabs ----
  const search = label(el('input', { type: 'search', id: 'ui-search', autocomplete: 'off' }), 'search', 'placeholder');
  const none = label(el('div', { className: 'search-empty', hidden: true }), 'searchEmpty');
  const startsRow = node => node.matches('label, fieldset, .preset-grid, .btn-row, button, details');
  function filter() {
    const q = search.value.trim().toLowerCase();
    d.ui.classList.toggle('searching', !!q);
    let hits = 0;
    for (const sec of d.ui.querySelectorAll(':scope > details')) {
      const title = sec.querySelector('summary')?.textContent.toLowerCase() ?? '';
      const rows = [];
      for (const node of sec.children) {
        if (node.tagName === 'SUMMARY') continue;
        if (startsRow(node) || !rows.length) rows.push([node]); else rows.at(-1).push(node);
      }
      let shown = 0;
      for (const row of rows) {
        const match = !q || title.includes(q) || row.some(n => !n.hidden && n.textContent.toLowerCase().includes(q));
        for (const n of row) n.classList.toggle('search-miss', !match);
        if (match) shown++;
      }
      sec.classList.toggle('search-miss', !!q && !shown);
      if (q && shown && !sec.hidden) { sec.open = true; hits++; }
    }
    none.hidden = !q || hits > 0;
  }
  search.oninput = filter;
  search.onkeydown = e => { if (e.key === 'Escape') { search.value = ''; filter(); search.blur(); } };

  // ---- quick actions ----
  async function savePhoto() {
    await d.app.settled();
    el('a', { href: `data:image/png;base64,${d.app.screenshot({ size: 1536 })}`, download: 'raga_photo.png' }).click();
  }
  const quick = el('div', { className: 'quick-row' },
    button('randomize', () => d.app.ready() && d.randomize()),
    button('snapshotBtn', () => d.app.ready() && savePhoto()),
    button('saveChar', () => d.app.ready() && saveCharacter()));
  d.uiHeader.after(el('div', { id: 'ui-tools' }, search, quick));
  d.ui.prepend(none);

  // ---- saved characters ----
  const secSaved = d.section('secSaved', 'body', false);
  const list = el('div', { className: 'saved-list' });
  secSaved.append(list);
  function writeSaved(items) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(items)); return true; }
    catch { d.showToast(t('saveFailed')); return false; }
  }
  async function saveCharacter() {
    await d.app.settled();
    const item = { id: Date.now(), thumb: d.app.screenshot({ view: 'front', size: 160, type: 'image/jpeg' }), settings: d.app.settings() };
    if (!writeSaved([item, ...readJson(SAVED_KEY, [])])) return;
    renderSaved();
    secSaved.open = true;
    d.showToast(t('savedOk'));
  }
  function renderSaved() {
    const items = readJson(SAVED_KEY, []);
    list.replaceChildren(...items.map(it => el('div', { className: 'saved-item' },
      el('img', { src: `data:image/jpeg;base64,${it.thumb}`, alt: new Date(it.id).toLocaleString() }),
      el('button', { type: 'button', textContent: t('load'), onclick: async () => {
        d.app.pushHistory();
        try { await d.app.loadSettings(it.settings); } catch (e) { d.showToast(`${t('loadFailed')}: ${e.message}`); }
      } }),
      el('button', { type: 'button', textContent: t('remove'), onclick: () => { if (writeSaved(readJson(SAVED_KEY, []).filter(x => x.id !== it.id))) renderSaved(); } }),
    )));
    if (!items.length) list.append(el('div', { className: 'hint', textContent: t('savedEmpty') }));
  }
  onLangChange(renderSaved);
  renderSaved();

  // ---- settings dialog ----
  const dialog = el('dialog', { id: 'settings' });
  const status = el('div', { className: 'mcp-status' });
  const allow = el('input', { type: 'checkbox', onchange: () => d.bridge.setAllowed(allow.checked) });
  const allowRow = el('label', { className: 'check' }, allow, label(el('span'), 'mcpAllow'));
  const snippet = key => {
    const code = el('pre');
    const copy = button('copy', async () => {
      try { await navigator.clipboard.writeText(code.textContent); copy.textContent = t('copied'); }
      catch { getSelection().selectAllChildren(code); }
    });
    return { code, box: el('div', {}, label(el('h4'), key), code, copy) };
  };
  const http = snippet('mcpHttp'), stdio = snippet('mcpStdio');
  const recent = el('ul');
  const connectBox = el('div', {}, allowRow, http.box, stdio.box, label(el('p', { className: 'hint' }), 'mcpSecret'), label(el('h4'), 'mcpRecent'), recent);
  const noServer = label(el('p', { className: 'hint' }), 'mcpNoServer');
  const agentPane = el('section', {}, label(el('h3'), 'setAgent'), status, noServer, connectBox);

  const range = (key, prop, min, max, step, unit) => {
    const out = el('span', { className: 'v', textContent: `${prefs[prop]}${unit}` });
    const input = el('input', { type: 'range', min, max, step, value: prefs[prop] });
    input.style.setProperty('--fill-start', '0%');
    const fill = () => input.style.setProperty('--fill-end', `${((input.value - min) / (max - min)) * 100}%`);
    fill();
    input.oninput = () => { out.textContent = `${input.value}${unit}`; fill(); };
    input.onchange = () => { prefs[prop] = +input.value; applyPrefs(); };
    return [el('label', {}, label(el('span'), key), out), input];
  };
  const viewPane = el('section', {}, label(el('h3'), 'setView'),
    ...range('panelWidth', 'width', 280, 440, 10, 'px'), ...range('uiScale', 'scale', 90, 130, 5, '%'), label(el('p', { className: 'hint' }), 'shortcuts'));
  dialog.append(agentPane, viewPane, button('close', () => dialog.close()));
  document.body.append(dialog);
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };

  function renderAgent() {
    const info = d.bridge.info(), state = d.bridge.state();
    const key = { on: 'mcpOn', off: 'mcpOff', connecting: 'mcpWait', replaced: 'mcpReplaced', unavailable: 'mcpOff' }[state];
    status.textContent = t(key);
    status.dataset.state = state;
    gear.dataset.state = state;
    noServer.hidden = !!info;
    connectBox.hidden = !info;
    if (!info) return;
    allow.checked = state === 'on' || state === 'connecting';
    http.code.textContent = `claude mcp add --transport http raga http://127.0.0.1:${info.port}/mcp \\\n  --header "Authorization: Bearer ${info.token}"`;
    stdio.code.textContent = JSON.stringify({ mcpServers: { raga: { command: 'node', args: [info.stdio, '--stdio'], env: { RAGA_PORT: String(info.port) } } } }, null, 2);
    recent.replaceChildren(...[...info.activity].reverse().map(a => el('li', { textContent: `${new Date(a.time).toLocaleTimeString()}  ${a.tool}` })));
    if (!info.activity.length) recent.append(el('li', { textContent: t('mcpNone') }));
  }
  async function openSettings() {
    dialog.showModal();
    await d.bridge.refresh();
    renderAgent();
  }

  const gear = el('button', { type: 'button', className: 'rail-settings', onclick: openSettings });
  gear.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${GEAR}</svg>`;
  gear.append(label(el('span', { className: 'tab-label' }), 'settings'));
  d.uiTabs.append(gear);
  d.bridge.onChange(renderAgent);
  onLangChange(renderAgent);

  // ---- shortcuts ----
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || dialog.open || e.target.closest?.('input, select, textarea')) return;
    const tabs = ['body', 'face', 'style', 'outfit', 'pose', 'export'];
    if (e.key === '/') { e.preventDefault(); search.focus(); }
    else if (tabs[e.key - 1]) d.setTab(tabs[e.key - 1]);
    else if (e.key.toLowerCase() === 'r' && d.app.ready()) d.randomize();
    else if (e.key.toLowerCase() === 's') openSettings();
  });

  applyPrefs();
  return { refresh() { d.applyTab(); renderSaved(); renderAgent(); } };
}
