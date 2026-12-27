(() => {
  const VERSION = 'v3.1';
  const MAX_LAST_HEARD = 100;

  const LS_CFG = 'webtion_cfg_v2';
  const LS_DATA = 'webtion_data_v2';
  const LS_LAYOUTS = 'webtion_layouts_v2';
  const LS_CORE = 'webtion_core_v2';
  const LS_HEARD = 'webtion_last_heard_v2';
  const SS_REOPEN_SETTINGS = 'webtion_reopen_settings';

  const DEFAULT_BASE_URL = 'https://judhi.github.io/webtion/';
  const DEFAULT_HOME_GRID = 'LL75NB';

  const DEFAULT_CFG = {
    baseUrl: DEFAULT_BASE_URL,
    homeGrid: DEFAULT_HOME_GRID,
    layout: 'emerald-globe.htm',
    currentMode: 'DMR',
    berMax: 1.0,
    lossMax: 1.0,
    pollMs: 2500
  };

  let cfg = loadJson(LS_CFG, DEFAULT_CFG);
  cfg = { ...DEFAULT_CFG, ...cfg };

  let appData = loadJson(LS_DATA, { layouts: [] });
  let cachedLayouts = loadJson(LS_LAYOUTS, {});
  let lastHeard = normalizeHeardList(loadJson(LS_HEARD, []));
  let latestTx = lastHeard[0] || null;
  let pollTimer = null;

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  function baseUrl() {
    return (cfg.baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '/') || DEFAULT_BASE_URL;
  }

  function normalizeMode(mode) {
    const m = String(mode || '').trim().toUpperCase();
    if (m === 'D-STAR' || m === 'DSTAR') return 'DSTAR';
    if (m === 'C4FM' || m === 'YSF') return 'YSF';
    return m || 'DMR';
  }

  function normalizeHeardEntry(entry) {
    const e = entry || {};
    const ber = Number.isFinite(Number(e.ber)) ? Number(e.ber) : 0;
    const loss = Number.isFinite(Number(e.loss)) ? Number(e.loss) : 0;
    return {
      time: e.time || new Date().toLocaleTimeString([], { hour12: false }),
      mode: normalizeMode(e.mode || cfg.currentMode || 'DMR'),
      callsign: String(e.callsign || e.call || 'N0CALL').trim().toUpperCase(),
      target: String(e.target || e.tg || e.reflector || '').trim(),
      ber,
      loss
    };
  }

  function normalizeHeardList(list) {
    if (!Array.isArray(list)) return [];
    return list.map(normalizeHeardEntry).slice(0, MAX_LAST_HEARD);
  }

  function formatQuality(ber, loss) {
    const b = Number.isFinite(Number(ber)) ? Number(ber) : 0;
    const l = Number.isFinite(Number(loss)) ? Number(loss) : 0;
    const isBad = b > (Number(cfg.berMax) || 0) || l > (Number(cfg.lossMax) || 0);
    return {
      text: `BER: ${b.toFixed(1)}% - LOSS: ${l.toFixed(1)}%`,
      isBad
    };
  }

  function getSearchRoots() {
    const roots = [document];
    document.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) roots.push(el.shadowRoot);
    });
    return roots;
  }

  function queryAllDeep(selector) {
    const out = new Set();
    getSearchRoots().forEach((root) => {
      root.querySelectorAll(selector).forEach((node) => out.add(node));
    });
    return Array.from(out);
  }

  function getLatestHeardMode() {
    if (Array.isArray(lastHeard) && lastHeard.length > 0) {
      return normalizeMode(lastHeard[0].mode);
    }
    return normalizeMode(cfg.currentMode);
  }

  /**
   * Hide DISCONNECT whenever the latest Last Heard entry is not DMR.
   */
  function syncDisconnectVisibility() {
    const latestMode = getLatestHeardMode();
    const isDmr = latestMode === 'DMR';

    const buttons = queryAllDeep('#disconnect-btn, [data-action="disconnect"], .disconnect-btn');
    buttons.forEach((btn) => {
      btn.style.display = isDmr ? '' : 'none';
      btn.disabled = !isDmr;
      btn.setAttribute('aria-hidden', String(!isDmr));
      btn.title = isDmr
        ? 'Disconnect active BrandMeister DMR link'
        : `Hidden: latest Last Heard mode is ${latestMode} (DMR only)`;
    });

    return isDmr;
  }

  function setActionStatus(msg, isErr = false) {
    const targets = queryAllDeep('#action-status, #settings-status');
    targets.forEach((el) => {
      el.textContent = msg;
      el.classList.toggle('err', Boolean(isErr));
    });
  }

  function recordLastHeard(entryOrList) {
    if (Array.isArray(entryOrList)) {
      lastHeard = normalizeHeardList(entryOrList);
    } else if (entryOrList) {
      const item = normalizeHeardEntry(entryOrList);
      lastHeard = [item, ...lastHeard].slice(0, MAX_LAST_HEARD);
    } else {
      lastHeard = lastHeard.slice(0, MAX_LAST_HEARD);
    }

    latestTx = lastHeard[0] || null;
    if (latestTx) {
      cfg.currentMode = latestTx.mode;
      saveJson(LS_CFG, cfg);
    }
    saveJson(LS_HEARD, lastHeard);
    renderLastHeard();
    renderActiveQuality();
    syncDisconnectVisibility();
  }

  function renderActiveQuality() {
    const current = latestTx || lastHeard[0] || { callsign: 'IDLE', mode: cfg.currentMode, target: '', ber: 0, loss: 0 };
    const q = formatQuality(current.ber, current.loss);

    queryAllDeep('#tx-call').forEach((el) => { el.textContent = current.callsign; });
    queryAllDeep('#tx-meta').forEach((el) => {
      el.textContent = current.target ? `${current.mode} · ${current.target}` : current.mode;
    });
    queryAllDeep('#quality-line, .quality-line').forEach((el) => {
      el.textContent = q.text;
      el.classList.toggle('is-bad', q.isBad);
    });
  }

  function renderLastHeard() {
    const filterInputs = queryAllDeep('#heard-filter');
    const query = (filterInputs[0]?.value || '').trim().toLowerCase();

    const rows = query
      ? lastHeard.filter((r) =>
          r.callsign.toLowerCase().includes(query) ||
          r.mode.toLowerCase().includes(query) ||
          r.target.toLowerCase().includes(query)
        )
      : lastHeard;

    queryAllDeep('#heard-count').forEach((el) => {
      el.textContent = `${lastHeard.length} / ${MAX_LAST_HEARD}`;
    });

    const tbodies = queryAllDeep('#heard-tbody');
    tbodies.forEach((tbody) => {
      const frag = document.createDocumentFragment();
      rows.slice(0, MAX_LAST_HEARD).forEach((row, i) => {
        const tr = document.createElement('tr');
        const q = formatQuality(row.ber, row.loss);

        [String(i + 1), row.time, row.mode, row.callsign, row.target].forEach((val) => {
          const td = document.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });

        const qTd = document.createElement('td');
        qTd.textContent = q.text;
        if (q.isBad) qTd.className = 'bad-val';
        tr.appendChild(qTd);

        frag.appendChild(tr);
      });
      tbody.replaceChildren(frag);
    });
  }

  function applyLayout(htmlText) {
    if (!htmlText) return;
    const host = document.getElementById('layout-root') || document.getElementById('webtion-root');
    if (host) {
      if (host.shadowRoot) {
        host.shadowRoot.innerHTML = htmlText;
      } else {
        host.innerHTML = htmlText;
      }
    }
    renderActiveQuality();
    renderLastHeard();
    syncDisconnectVisibility();
  }

  function refreshDropdown() {
    const selects = queryAllDeep('#layout-select, #theme-select');
    const files = (appData.layouts || [])
      .map((l) => (typeof l === 'string' ? l : l && l.file))
      .filter(Boolean);

    const keys = files.length ? files : Object.keys(cachedLayouts);
    selects.forEach((sel) => {
      sel.innerHTML = '';
      keys.forEach((file) => {
        const opt = document.createElement('option');
        opt.value = file;
        opt.textContent = file;
        if (file === cfg.layout) opt.selected = true;
        sel.appendChild(opt);
      });
    });
  }

  async function fetchDataJson(bustCache = false) {
    try {
      const qs = bustCache ? `?_=${Date.now()}` : '';
      const r = await fetch(`${baseUrl()}data.json${qs}`, { cache: 'no-store' });
      if (!r.ok) return null;
      const json = await r.json();
      if (json && typeof json === 'object') {
        appData = { ...appData, ...json };
        saveJson(LS_DATA, appData);
      }
      return appData;
    } catch {
      return null;
    }
  }

  async function fetchRepoLayouts() {
    try {
      const r = await fetch(`${baseUrl()}layouts/manifest.json?_=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return null;
      const data = await r.json();
      return Array.isArray(data) ? data : (Array.isArray(data.layouts) ? data.layouts : null);
    } catch {
      return null;
    }
  }

  async function refreshFromGitHub() {
    const st = document.getElementById('settings-status');
    const btn = document.getElementById('refresh-btn');
    if (btn) btn.disabled = true;
    if (st) st.textContent = 'Syncing core.js, data.json & layouts…';

    const baseInput = document.getElementById('base-url');
    const gridInput = document.getElementById('home-grid');
    if (baseInput) {
      cfg.baseUrl = baseInput.value.trim().replace(/\/+$/, '/') || DEFAULT_BASE_URL;
    }
    if (gridInput) {
      cfg.homeGrid = gridInput.value.trim().toUpperCase() || cfg.homeGrid || DEFAULT_HOME_GRID;
    }
    saveJson(LS_CFG, cfg);

    await fetchDataJson(true);

    const autoLayouts = await fetchRepoLayouts();
    if (autoLayouts) {
      appData.layouts = autoLayouts;
      saveJson(LS_DATA, appData);
    }

    const list = (appData.layouts || [])
      .map((l) => (typeof l === 'string' ? l : l && l.file))
      .filter(Boolean);

    let ok = 0;
    const fresh = {};
    for (const file of list) {
      try {
        const r = await fetch(`${baseUrl()}layouts/${file}?_=${Date.now()}`, { cache: 'no-store' });
        if (r.ok) {
          fresh[file] = await r.text();
          ok++;
        }
      } catch {}
    }

    if (ok > 0) {
      cachedLayouts = fresh;
      saveJson(LS_LAYOUTS, cachedLayouts);
      if (fresh[cfg.layout]) applyLayout(fresh[cfg.layout]);
    }
    refreshDropdown();

    let coreChanged = false;
    try {
      const r = await fetch(`${baseUrl()}core.js?_=${Date.now()}`, { cache: 'no-store' });
      if (r.ok) {
        const freshCore = await r.text();
        const prevCore = localStorage.getItem(LS_CORE);
        if (freshCore !== prevCore) {
          localStorage.setItem(LS_CORE, freshCore);
          coreChanged = true;
        }
      }
    } catch {}

    if (st) {
      st.textContent = coreChanged
        ? `Updated data.json, ${ok} layout(s), and core.js — reloading…`
        : `Updated data.json & ${ok} layout(s). Ready to select a theme!`;
    }
    if (btn) btn.disabled = false;

    if (coreChanged) {
      sessionStorage.setItem(SS_REOPEN_SETTINGS, '1');
      setTimeout(() => location.reload(), 600);
    }
  }

  async function handleDisconnectClick() {
    if (getLatestHeardMode() !== 'DMR') {
      syncDisconnectVisibility();
      return;
    }

    const buttons = queryAllDeep('#disconnect-btn, [data-action="disconnect"], .disconnect-btn');
    buttons.forEach((b) => { b.disabled = true; });

    try {
      const res = await fetch('index.php?action=bm_disconnect', { method: 'POST' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setActionStatus('BrandMeister DMR disconnect sent.');
    } catch (err) {
      setActionStatus(`DMR disconnect ERR: ${err && err.message ? err.message : 'request failed'}`, true);
    } finally {
      syncDisconnectVisibility();
    }
  }

  async function pollTelemetry() {
    try {
      const res = await fetch(`index.php?action=state&_=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.lastHeard)) {
        recordLastHeard(data.lastHeard);
      } else if (data.latest) {
        recordLastHeard(data.latest);
      } else {
        syncDisconnectVisibility();
      }
    } catch {}
  }

  function openSettings() {
    const modal = document.getElementById('settings-modal');
    if (!modal) return;
    const baseInput = document.getElementById('base-url');
    const gridInput = document.getElementById('home-grid');
    if (baseInput) baseInput.value = cfg.baseUrl;
    if (gridInput) gridInput.value = cfg.homeGrid;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeSettings() {
    const modal = document.getElementById('settings-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function bindEvents() {
    document.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || !target.isConnected) return;

      if (target.closest('#disconnect-btn, [data-action="disconnect"], .disconnect-btn')) {
        e.preventDefault();
        handleDisconnectClick();
      } else if (target.closest('#refresh-btn')) {
        e.preventDefault();
        refreshFromGitHub();
      } else if (target.closest('#open-settings-btn')) {
        openSettings();
      } else if (target.closest('#close-settings-btn')) {
        closeSettings();
      } else if (target.closest('#clear-heard-btn')) {
        lastHeard = [];
        latestTx = null;
        saveJson(LS_HEARD, lastHeard);
        renderLastHeard();
        renderActiveQuality();
        syncDisconnectVisibility();
      }
    });

    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'heard-filter') {
        renderLastHeard();
      }
    });

    document.addEventListener('change', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.id === 'layout-select' || t.id === 'theme-select') {
        cfg.layout = t.value;
        saveJson(LS_CFG, cfg);
        if (cachedLayouts[cfg.layout]) applyLayout(cachedLayouts[cfg.layout]);
      }
    });
  }

  function init() {
    bindEvents();
    refreshDropdown();
    if (cachedLayouts[cfg.layout]) {
      applyLayout(cachedLayouts[cfg.layout]);
    }
    renderLastHeard();
    renderActiveQuality();
    syncDisconnectVisibility();

    if (sessionStorage.getItem(SS_REOPEN_SETTINGS) === '1') {
      sessionStorage.removeItem(SS_REOPEN_SETTINGS);
      openSettings();
    }

    pollTelemetry();
    pollTimer = setInterval(pollTelemetry, Math.max(1000, Number(cfg.pollMs) || 2500));
  }

  window.WebtionCore = Object.freeze({
    version: VERSION,
    maxLastHeard: MAX_LAST_HEARD,
    recordLastHeard,
    syncDisconnectVisibility,
    refreshFromGitHub,
    openSettings,
    closeSettings
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
