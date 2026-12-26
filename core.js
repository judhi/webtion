(() => {
  (() => {
  const DEFAULT_BASE_URL = (window.__WEBTIONS_BOOT && window.__WEBTIONS_BOOT.defaultBaseUrl) || 'https://judhi.github.io/webtion/';
  const DEFAULT_LAYOUT = 'world-map.htm';
  const DEFAULT_HOME_GRID = 'LL75NB';

  const LS_CFG = 'webtion_cfg_v2';
  const LS_DATA = 'webtion_data_v2';
  const LS_LAYOUTS = 'webtion_layouts_v2';
  const LS_OPS = 'webtion_ops_v3';

  let cfg = Object.assign({
    baseUrl: DEFAULT_BASE_URL,
    layout: DEFAULT_LAYOUT,
    homeGrid: DEFAULT_HOME_GRID
  }, JSON.parse(localStorage.getItem(LS_CFG) || '{}'));

  let appData = JSON.parse(localStorage.getItem(LS_DATA) || 'null') || {
    layouts: [{ file: 'world-map.htm', name: 'World Map' }],
    defaults: { homeGrid: DEFAULT_HOME_GRID, homeCoords: { lat: 25.075, lon: 55.145 } },
    TG_NAMES: {},
    PREFIX_MAP: {},
    COUNTRY_NAMES_TO_ISO: {},
    COUNTRY_COORDS: {}
  };

  let cachedLayouts = JSON.parse(localStorage.getItem(LS_LAYOUTS) || '{}');
  let opCache = JSON.parse(localStorage.getItem(LS_OPS) || '{}');
  const weatherCache = new Map();

  let currentRoot = null;
  let updateListener = null;
  let activeCall = '';
  let lastTalkerKey = '';

  const state = {
    isTx: false,
    mode: 'DMR',
    modeKey: 'dmr',
    freq: '-- MHz',
    homeGrid: cfg.homeGrid || DEFAULT_HOME_GRID,
    homeCoord: { lat: 25.075, lon: 55.145 },
    homeWeather: null,
    homeClock: '',
    call: '—',
    name: 'Standby',
    location: 'Waiting for transmission…',
    dmrId: '',
    iso: 'un',
    tg: 'TG —',
    coord: { lat: 25.075, lon: 55.145 },
    label: '',
    distKm: null,
    bearing: null,
    talkerWeather: null,
    talkerTz: null,
    talkerTime: '--:--',
    talkerDate: '—',
    history: []
  };

  function baseUrl() {
    return (cfg.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '/');
  }

  function gridToLatLon(grid) {
    if (!grid || grid.length < 4) return null;
    const g = grid.trim().toUpperCase();
    if (!/^[A-R]{2}[0-9]{2}/.test(g)) return null;
    const lon = (g.charCodeAt(0) - 65) * 20 - 180 + parseInt(g[2], 10) * 2 + (g.length >= 6 ? (g.charCodeAt(4) - 65 + 0.5) * (2 / 24) : 1);
    const lat = (g.charCodeAt(1) - 65) * 10 - 90 + parseInt(g[3], 10) * 1 + (g.length >= 6 ? (g.charCodeAt(5) - 65 + 0.5) * (1 / 24) : 0.5);
    return { lat, lon };
  }

  function haversine(a, b) {
    const R = 6371, rad = Math.PI / 180, deg = 180 / Math.PI;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    const km = Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
    const y = Math.sin(dLon) * Math.cos(b.lat * rad);
    const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(dLon);
    return { km, brg: Math.round((Math.atan2(y, x) * deg + 360) % 360) };
  }

  function countryToIso(country) {
    if (!country) return null;
    const key = country.trim().toLowerCase();
    return (appData.COUNTRY_NAMES_TO_ISO && appData.COUNTRY_NAMES_TO_ISO[key]) || null;
  }

  function callToIso(call, countryHint) {
    const clean = (call || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const baseCall = (call || '').toUpperCase().split('/')[0].trim();
    const map = appData.PREFIX_MAP || {};
    for (const len of [3, 2, 1]) {
      if (map[clean.slice(0, len)]) return map[clean.slice(0, len)];
    }
    if (opCache[baseCall] && opCache[baseCall].iso) return opCache[baseCall].iso;
    return countryToIso(countryHint) || 'un';
  }

  function formatTg(raw) {
    if (!raw) return '—';
    const names = appData.TG_NAMES || {};
    const m = raw.match(/TG\s*(\d+)/i);
    if (m && names[m[1]]) return names[m[1]];
    return raw.replace(/\u00a0/g, ' ').trim();
  }

  function fmtCompactAgo(timeStr) {
    if (!timeStr) return '—';
    const m = timeStr.match(/(\d{2}):(\d{2}):(\d{2})/);
    if (!m) return timeStr;
    const now = new Date();
    const d = new Date(now);
    d.setHours(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10), 0);
    let sec = Math.floor((now - d) / 1000);
    if (sec < 0) sec += 86400;
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h`;
  }

  function wmoToIcon(code, isDay) {
    if (code === 0) return isDay ? '☀️' : '🌙';
    if (code <= 2) return isDay ? '⛅' : '☁️';
    if (code === 3) return '☁️';
    if (code >= 45 && code <= 48) return '🌫️';
    if (code >= 51 && code <= 67) return '🌧️';
    if (code >= 71 && code <= 77) return '❄️';
    if (code >= 80 && code <= 82) return '🌦️';
    if (code >= 95) return '⛈️';
    return isDay ? '🌤️' : '🌙';
  }

  function emit() {
    if (typeof updateListener === 'function') {
      try { updateListener(state); } catch (e) { console.error('Layout render error:', e); }
    }
  }

  async function fetchWeather(lat, lon) {
    const key = `${lat.toFixed(1)},${lon.toFixed(1)}`;
    const cached = weatherCache.get(key);
    if (cached && Date.now() - cached.ts < 20 * 60 * 1000) return cached;
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,weather_code,is_day&timezone=auto`);
      if (!r.ok) return null;
      const j = await r.json();
      const c = j.current || {};
      const data = {
        ts: Date.now(),
        temp: typeof c.temperature_2m === 'number' ? Math.round(c.temperature_2m) : null,
        icon: wmoToIcon(c.weather_code ?? 0, c.is_day ?? 1),
        tz: j.timezone || null
      };
      weatherCache.set(key, data);
      return data;
    } catch { return null; }
  }

  async function updateHomeWeather() {
    const w = await fetchWeather(state.homeCoord.lat, state.homeCoord.lon);
    if (w && w.temp !== null) {
      state.homeWeather = w;
      emit();
    }
  }

  function tickClocks() {
    const now = new Date();
    const dayDate = now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }).replace(',', '');
    state.homeClock = `${dayDate} ${now.toLocaleTimeString('en-GB', { hour12: false })}`;
    if (state.talkerTz) {
      try {
        state.talkerTime = new Intl.DateTimeFormat('en-GB', { timeZone: state.talkerTz, hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
        state.talkerDate = new Intl.DateTimeFormat('en-GB', { timeZone: state.talkerTz, weekday: 'short', day: '2-digit', month: 'short' }).format(now).replace(',', '');
      } catch {}
    }
    emit();
  }

  async function lookupOp(call) {
    const clean = (call || '').toUpperCase().split('/')[0].trim();
    if (!clean || /^\d+$/.test(clean)) return null;
    if (opCache[clean] && opCache[clean].id && opCache[clean].iso) return opCache[clean];

    const info = { name: '', location: '', country: '', iso: '', id: '', grid: '' };
    try {
      const r = await fetch(`index.php?lookup=${encodeURIComponent(clean)}`, { cache: 'no-store' });
      if (r.ok) {
        const d = await r.json();
        if (d.results && d.results[0]) {
          const u = d.results[0];
          info.name = [u.fname, u.surname].filter(Boolean).join(' ').trim();
          info.country = u.country || '';
          info.location = [u.city, u.state, u.country].filter(Boolean).join(', ');
          if (u.id) info.id = `DMR ID: ${u.id}`;
        }
      }
    } catch {}
    try {
      const r = await fetch(`https://api.hamdb.org/v1/${encodeURIComponent(clean)}/json/webtion`);
      if (r.ok) {
        const d = await r.json();
        const c = d.hamdb && d.hamdb.callsign;
        if (c && c.call && c.call !== 'NOT_FOUND') {
          if (!info.name) info.name = [c.fname, c.name].filter(Boolean).join(' ').trim();
          if (!info.country) info.country = c.country || '';
          if (!info.location) info.location = [c.addr2, c.state, c.country].filter(Boolean).join(', ');
          if (c.grid) info.grid = c.grid;
        }
      }
    } catch {}

    info.iso = callToIso(clean, info.country);
    if (info.name || info.location || info.grid || info.id) {
      opCache[clean] = info;
      localStorage.setItem(LS_OPS, JSON.stringify(opCache));
    }
    return info;
  }

  async function disconnectActive() {
    const slot = state.modeKey === 'dmr' ? '&slot=0' : '';
    const r = await fetch(`index.php?mode=${encodeURIComponent(state.modeKey)}${slot}`, { cache: 'no-store' });
    return await r.json();
  }

  async function pollFreq() {
    try {
      const html = await (await fetch('/mmdvmhost/repeaterinfo.php?_=' + Date.now(), { cache: 'no-store' })).text();
      const txt = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      const m = txt.match(/(\d{2,3}\.\d{3,6})\s*MHz/i) || txt.match(/(?:RX|TX|Freq(?:uency)?)\s*:?\s*(\d{2,3}\.\d{3,6})/i);
      if (m) {
        state.freq = `${parseFloat(m[1]).toFixed(3)} MHz`;
        emit();
      }
    } catch {}
  }

  async function pollPiStar() {
    try {
      const html = await (await fetch('/mmdvmhost/lh.php?_=' + Date.now(), { cache: 'no-store' })).text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const rows = Array.from(doc.querySelectorAll('table tr')).slice(1).filter(tr => tr.querySelectorAll('td').length >= 5);
      if (!rows.length) return;

      const topCells = Array.from(rows[0].querySelectorAll('td'));
      const top = topCells.map(x => x.textContent.trim());
      const mode = top[1] || 'DMR';
      state.mode = mode;
      state.modeKey = mode.toLowerCase().includes('d-star') ? 'dstar'
                    : mode.toLowerCase().includes('ysf') ? 'ysf'
                    : mode.toLowerCase().includes('nxdn') ? 'nxdn'
                    : mode.toLowerCase().includes('p25') ? 'p25' : 'dmr';

      const call = ((topCells[2]?.querySelector('a')?.textContent) || top[2] || '—').trim().split(/\s+/)[0].toUpperCase();
      const dur = top[5] || '';
      const isMergedTx = topCells[5] && parseInt(topCells[5].getAttribute('colspan') || '1', 10) >= 3;
      state.isTx = isMergedTx || /tx|listening/i.test(dur);

      state.history = rows.slice(0, 10).map((tr, i) => {
        const tdCells = Array.from(tr.querySelectorAll('td'));
        const td = tdCells.map(x => x.textContent.trim());
        const rCall = (td[2] || '').split(/\s+/)[0].toUpperCase();
        const rClean = rCall.split('/')[0];
        const rCached = opCache[rClean] || {};
        const merged = tdCells[5] && parseInt(tdCells[5].getAttribute('colspan') || '1', 10) >= 3;
        const rawLoss = (!merged && td[6]) ? td[6].replace(/\s+/g, '') : '';
        const rawBer  = (!merged && td[7]) ? td[7].replace(/\s+/g, '') : '';
        const lossVal = rawLoss ? (rawLoss.endsWith('%') ? rawLoss : rawLoss + '%') : '';
        const berVal  = rawBer  ? (rawBer.endsWith('%')  ? rawBer  : rawBer + '%')  : '';
        const metrics = (berVal || lossVal)
          ? `B${berVal || '0.0%'} L${lossVal || '0.0%'}`
          : (merged || (i === 0 && state.isTx) ? 'LIVE' : '');
        return {
          isLive: i === 0 && state.isTx,
          call: rCall,
          iso: callToIso(rCall, rCached.country),
          name: rCached.name || '',
          tg: formatTg(td[3] || ''),
          metrics,
          dur: td[5] && !/tx|listening/i.test(td[5]) ? td[5] : 'TX',
          ago: fmtCompactAgo(td[0] || '')
        };
      });

      if (call !== activeCall && call !== '—') {
        activeCall = call;
        state.call = call;
        state.tg = formatTg(top[3] || '');
        state.iso = callToIso(call);

        const coords = appData.COUNTRY_COORDS || {};
        const fallbackCoord = coords[state.iso];
        if (fallbackCoord) {
          state.coord = fallbackCoord;
          state.label = call;
        }
        emit();

        const info = await lookupOp(call);
        if (info && call === activeCall) {
          state.name = info.name || '';
          state.location = info.location || '';
          state.dmrId = info.id || '';
          if (info.iso && info.iso !== 'un') state.iso = info.iso;

          const coord = gridToLatLon(info.grid) || coords[state.iso] || fallbackCoord;
          if (coord) {
            state.coord = coord;
            state.label = info.grid ? `${info.grid} • ${info.location || call}` : (info.location || call);
            const { km, brg } = haversine(state.homeCoord, coord);
            state.distKm = km;
            state.bearing = brg;

            const tKey = `${call}|${coord.lat.toFixed(1)},${coord.lon.toFixed(1)}`;
            if (tKey !== lastTalkerKey) {
              lastTalkerKey = tKey;
              const w = await fetchWeather(coord.lat, coord.lon);
              if (w && w.temp !== null) {
                state.talkerWeather = w;
                state.talkerTz = w.tz;
                tickClocks();
              }
            }
          }
          emit();
          return;
        }
      }
      emit();
    } catch {}
  }

  // Shared API exposed to layouts
  window.__webtion = {
    getState: () => state,
    onUpdate: (fn) => {
      updateListener = fn;
      fn(state);
    },
    disconnect: disconnectActive,
    gridToLatLon,
    haversine
  };

  async function fetchDataJson(forceRefresh = false) {
    if (!forceRefresh && localStorage.getItem(LS_DATA)) {
      appData = JSON.parse(localStorage.getItem(LS_DATA));
    }
    try {
      const r = await fetch(baseUrl() + 'data.json?_=' + Date.now(), { cache: 'no-store' });
      if (r.ok) {
        const fresh = await r.json();
        appData = fresh;
        localStorage.setItem(LS_DATA, JSON.stringify(fresh));
      }
    } catch {}
    state.homeGrid = (cfg.homeGrid || (appData.defaults && appData.defaults.homeGrid) || DEFAULT_HOME_GRID).toUpperCase();
    state.homeCoord = gridToLatLon(state.homeGrid) || (appData.defaults && appData.defaults.homeCoords) || { lat: 25.075, lon: 55.145 };
    state.coord = { ...state.homeCoord };
    state.label = `${state.homeGrid} • Home`;
  }

  function applyLayout(html) {
    if (typeof window.__webtionCleanup === 'function') {
      try { window.__webtionCleanup(); } catch {}
      window.__webtionCleanup = null;
    }
    updateListener = null;

    const host = document.getElementById('app');
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    window.__webtionRoot = root;
    window.__webtionHomeGrid = state.homeGrid;

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const styles = Array.from(doc.querySelectorAll('style')).map(s => s.outerHTML).join('\n');
    const scripts = Array.from(doc.querySelectorAll('script')).map(s => s.textContent);
    doc.querySelectorAll('script, style').forEach(el => el.remove());

    root.innerHTML = styles + (doc.body ? doc.body.innerHTML : html);
    currentRoot = root;

    scripts.forEach(code => {
      try {
        const s = document.createElement('script');
        s.textContent = code;
        document.body.appendChild(s);
        s.remove();
      } catch (err) {
        console.error('Layout script error:', err);
      }
    });
  }

  async function loadLayout(file, forceRefresh = false) {
    if (!forceRefresh && cachedLayouts[file]) {
      applyLayout(cachedLayouts[file]);
      return;
    }
    try {
      const r = await fetch(baseUrl() + 'layouts/' + file + '?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const html = await r.text();
      cachedLayouts[file] = html;
      localStorage.setItem(LS_LAYOUTS, JSON.stringify(cachedLayouts));
      applyLayout(html);
    } catch {
      applyLayout(`<div style="display:flex;height:100vh;align-items:center;justify-content:center;color:#e2e8f0;font-family:sans-serif;">Could not load layouts/${file}. Click ⚙ → Refresh from GitHub.</div>`);
    }
  }

  // Convert "blue-globe.htm" -> "Blue Globe"
  function fileToLabel(file) {
    return file
      .replace(/\.html?$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase());
  }

  // Extract owner/repo from "https://judhi.github.io/webtion/"
  function getRepoFromPagesUrl(url) {
    const m = url.match(/^https?:\/\/([^.]+)\.github\.io\/([^/]+)/i);
    return m ? `${m[1]}/${m[2]}` : null;
  }

  async function fetchRepoLayouts() {
    const repo = getRepoFromPagesUrl(baseUrl());
    if (!repo) return null;
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/contents/layouts?_=${Date.now()}`, {
        cache: 'no-store'
      });
      if (!r.ok) return null;
      const items = await r.json();
      if (!Array.isArray(items)) return null;
      const layouts = items
        .filter(it => it.type === 'file' && /\.html?$/i.test(it.name))
        .map(it => ({ file: it.name, name: fileToLabel(it.name) }));
      return layouts.length ? layouts : null;
    } catch {
      return null;
    }
  }
    
  function refreshDropdown() {
    const sel = document.getElementById('layout-select');
    if (!sel) return;
    const list = Array.isArray(appData.layouts) && appData.layouts.length
      ? appData.layouts
      : [{ file: DEFAULT_LAYOUT, name: 'World Map' }];
    sel.innerHTML = '';
    list.forEach(item => {
      const file = typeof item === 'string' ? item : item.file;
      const label = typeof item === 'string' ? item : (item.name || item.file);
      const opt = document.createElement('option');
      opt.value = file;
      opt.textContent = cachedLayouts[file] ? `${label} (cached)` : `${label} (remote)`;
      if (file === cfg.layout) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  async function refreshFromGitHub() {
    const st = document.getElementById('settings-status');
    const btn = document.getElementById('refresh-btn');
    const autoLayouts = await fetchRepoLayouts();
    if (autoLayouts) {
      appData.layouts = autoLayouts;
      localStorage.setItem(LS_DATA, JSON.stringify(appData));
    }
    btn.disabled = true;
    st.textContent = 'Syncing data.json & layouts…';

    cfg.baseUrl = document.getElementById('base-url').value.trim().replace(/\/+$/, '/') || DEFAULT_BASE_URL;
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));

    await fetchDataJson(true);

    const list = (appData.layouts || []).map(l => typeof l === 'string' ? l : l.file).filter(Boolean);
    let ok = 0;
    const fresh = {};
    for (const file of list) {
      try {
        const r = await fetch(baseUrl() + 'layouts/' + file + '?_=' + Date.now(), { cache: 'no-store' });
        if (r.ok) { fresh[file] = await r.text(); ok++; }
      } catch {}
    }

    if (ok > 0) {
      cachedLayouts = Object.assign({}, cachedLayouts, fresh);
      localStorage.setItem(LS_LAYOUTS, JSON.stringify(cachedLayouts));
      if (fresh[cfg.layout]) applyLayout(fresh[cfg.layout]);
      st.textContent = `Updated data.json and ${ok} layout(s).`;
    } else {
      st.textContent = 'Updated data.json; no layouts downloaded.';
    }
    refreshDropdown();
    btn.disabled = false;
  }

  // Wire Settings UI
  const overlay = document.getElementById('settings-overlay');
  document.getElementById('gear-btn').onclick = () => {
    document.getElementById('base-url').value = cfg.baseUrl;
    document.getElementById('home-grid').value = cfg.homeGrid;
    document.getElementById('bm-api-key').value = '';
    document.getElementById('settings-status').textContent = '';
    refreshDropdown();
    overlay.classList.add('open');
  };
  document.getElementById('close-btn').onclick = () => overlay.classList.remove('open');
  document.getElementById('refresh-btn').onclick = refreshFromGitHub;
  document.getElementById('save-btn').onclick = async () => {
    const st = document.getElementById('settings-status');
    const keyInput = document.getElementById('bm-api-key');
    const newKey = keyInput.value.trim();

    cfg.baseUrl = document.getElementById('base-url').value.trim().replace(/\/+$/, '/') || DEFAULT_BASE_URL;
    cfg.homeGrid = (document.getElementById('home-grid').value.trim().toUpperCase()) || DEFAULT_HOME_GRID;
    cfg.layout = document.getElementById('layout-select').value || DEFAULT_LAYOUT;
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));

    state.homeGrid = cfg.homeGrid;
    state.homeCoord = gridToLatLon(state.homeGrid) || state.homeCoord;

    if (newKey) {
      st.textContent = 'Saving API key…';
      try {
        const r = await fetch('index.php?save_key=1', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ api_key: newKey })
        });
        const res = await r.json();
        if (!res.ok) { st.textContent = 'API key error: ' + (res.error || 'failed'); return; }
      } catch { st.textContent = 'API key error: request failed'; return; }
      finally { keyInput.value = ''; }
    }

    overlay.classList.remove('open');
    await loadLayout(cfg.layout);
    updateHomeWeather();
  };

  // Boot sequence
  (async () => {
    await fetchDataJson(false);
    refreshDropdown();
    await loadLayout(cfg.layout, false);
    tickClocks();
    updateHomeWeather();
    pollFreq();
    pollPiStar();
    setInterval(tickClocks, 1000);
    setInterval(updateHomeWeather, 20 * 60 * 1000);
    setInterval(pollPiStar, 1500);
    setInterval(pollFreq, 30000);
  })();
})();

  const LS_CFG = 'webtion_cfg_v2';
  const LS_DATA = 'webtion_data_v2';
  const LS_LAYOUTS = 'webtion_layouts_v2';
  const LS_OPS = 'webtion_ops_v3';

  let cfg = Object.assign({
    baseUrl: DEFAULT_BASE_URL,
    layout: DEFAULT_LAYOUT,
    homeGrid: DEFAULT_HOME_GRID
  }, JSON.parse(localStorage.getItem(LS_CFG) || '{}'));

  let appData = JSON.parse(localStorage.getItem(LS_DATA) || 'null') || {
    layouts: [{ file: 'world-map.htm', name: 'World Map' }],
    defaults: { homeGrid: DEFAULT_HOME_GRID, homeCoords: { lat: 25.075, lon: 55.145 } },
    TG_NAMES: {},
    PREFIX_MAP: {},
    COUNTRY_NAMES_TO_ISO: {},
    COUNTRY_COORDS: {}
  };

  let cachedLayouts = JSON.parse(localStorage.getItem(LS_LAYOUTS) || '{}');
  let opCache = JSON.parse(localStorage.getItem(LS_OPS) || '{}');
  const weatherCache = new Map();

  let currentRoot = null;
  let updateListener = null;
  let activeCall = '';
  let lastTalkerKey = '';

  const state = {
    isTx: false,
    mode: 'DMR',
    modeKey: 'dmr',
    freq: '-- MHz',
    homeGrid: cfg.homeGrid || DEFAULT_HOME_GRID,
    homeCoord: { lat: 25.075, lon: 55.145 },
    homeWeather: null,
    homeClock: '',
    call: '—',
    name: 'Standby',
    location: 'Waiting for transmission…',
    dmrId: '',
    iso: 'un',
    tg: 'TG —',
    coord: { lat: 25.075, lon: 55.145 },
    label: '',
    distKm: null,
    bearing: null,
    talkerWeather: null,
    talkerTz: null,
    talkerTime: '--:--',
    talkerDate: '—',
    history: []
  };

  function baseUrl() {
    return (cfg.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '/');
  }

  function gridToLatLon(grid) {
    if (!grid || grid.length < 4) return null;
    const g = grid.trim().toUpperCase();
    if (!/^[A-R]{2}[0-9]{2}/.test(g)) return null;
    const lon = (g.charCodeAt(0) - 65) * 20 - 180 + parseInt(g[2], 10) * 2 + (g.length >= 6 ? (g.charCodeAt(4) - 65 + 0.5) * (2 / 24) : 1);
    const lat = (g.charCodeAt(1) - 65) * 10 - 90 + parseInt(g[3], 10) * 1 + (g.length >= 6 ? (g.charCodeAt(5) - 65 + 0.5) * (1 / 24) : 0.5);
    return { lat, lon };
  }

  function haversine(a, b) {
    const R = 6371, rad = Math.PI / 180, deg = 180 / Math.PI;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    const km = Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
    const y = Math.sin(dLon) * Math.cos(b.lat * rad);
    const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(dLon);
    return { km, brg: Math.round((Math.atan2(y, x) * deg + 360) % 360) };
  }

  function countryToIso(country) {
    if (!country) return null;
    const key = country.trim().toLowerCase();
    return (appData.COUNTRY_NAMES_TO_ISO && appData.COUNTRY_NAMES_TO_ISO[key]) || null;
  }

  function callToIso(call, countryHint) {
    const clean = (call || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const baseCall = (call || '').toUpperCase().split('/')[0].trim();
    const map = appData.PREFIX_MAP || {};
    for (const len of [3, 2, 1]) {
      if (map[clean.slice(0, len)]) return map[clean.slice(0, len)];
    }
    if (opCache[baseCall] && opCache[baseCall].iso) return opCache[baseCall].iso;
    return countryToIso(countryHint) || 'un';
  }

  function formatTg(raw) {
    if (!raw) return '—';
    const names = appData.TG_NAMES || {};
    const m = raw.match(/TG\s*(\d+)/i);
    if (m && names[m[1]]) return names[m[1]];
    return raw.replace(/\u00a0/g, ' ').trim();
  }

  function fmtCompactAgo(timeStr) {
    if (!timeStr) return '—';
    const m = timeStr.match(/(\d{2}):(\d{2}):(\d{2})/);
    if (!m) return timeStr;
    const now = new Date();
    const d = new Date(now);
    d.setHours(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10), 0);
    let sec = Math.floor((now - d) / 1000);
    if (sec < 0) sec += 86400;
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h`;
  }

  function wmoToIcon(code, isDay) {
    if (code === 0) return isDay ? '☀️' : '🌙';
    if (code <= 2) return isDay ? '⛅' : '☁️';
    if (code === 3) return '☁️';
    if (code >= 45 && code <= 48) return '🌫️';
    if (code >= 51 && code <= 67) return '🌧️';
    if (code >= 71 && code <= 77) return '❄️';
    if (code >= 80 && code <= 82) return '🌦️';
    if (code >= 95) return '⛈️';
    return isDay ? '🌤️' : '🌙';
  }

  function emit() {
    if (typeof updateListener === 'function') {
      try { updateListener(state); } catch (e) { console.error('Layout render error:', e); }
    }
  }

  async function fetchWeather(lat, lon) {
    const key = `${lat.toFixed(1)},${lon.toFixed(1)}`;
    const cached = weatherCache.get(key);
    if (cached && Date.now() - cached.ts < 20 * 60 * 1000) return cached;
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,weather_code,is_day&timezone=auto`);
      if (!r.ok) return null;
      const j = await r.json();
      const c = j.current || {};
      const data = {
        ts: Date.now(),
        temp: typeof c.temperature_2m === 'number' ? Math.round(c.temperature_2m) : null,
        icon: wmoToIcon(c.weather_code ?? 0, c.is_day ?? 1),
        tz: j.timezone || null
      };
      weatherCache.set(key, data);
      return data;
    } catch { return null; }
  }

  async function updateHomeWeather() {
    const w = await fetchWeather(state.homeCoord.lat, state.homeCoord.lon);
    if (w && w.temp !== null) {
      state.homeWeather = w;
      emit();
    }
  }

  function tickClocks() {
    const now = new Date();
    const dayDate = now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }).replace(',', '');
    state.homeClock = `${dayDate} ${now.toLocaleTimeString('en-GB', { hour12: false })}`;
    if (state.talkerTz) {
      try {
        state.talkerTime = new Intl.DateTimeFormat('en-GB', { timeZone: state.talkerTz, hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
        state.talkerDate = new Intl.DateTimeFormat('en-GB', { timeZone: state.talkerTz, weekday: 'short', day: '2-digit', month: 'short' }).format(now).replace(',', '');
      } catch {}
    }
    emit();
  }

  async function lookupOp(call) {
    const clean = (call || '').toUpperCase().split('/')[0].trim();
    if (!clean || /^\d+$/.test(clean)) return null;
    if (opCache[clean] && opCache[clean].id && opCache[clean].iso) return opCache[clean];

    const info = { name: '', location: '', country: '', iso: '', id: '', grid: '' };
    try {
      const r = await fetch(`index.php?lookup=${encodeURIComponent(clean)}`, { cache: 'no-store' });
      if (r.ok) {
        const d = await r.json();
        if (d.results && d.results[0]) {
          const u = d.results[0];
          info.name = [u.fname, u.surname].filter(Boolean).join(' ').trim();
          info.country = u.country || '';
          info.location = [u.city, u.state, u.country].filter(Boolean).join(', ');
          if (u.id) info.id = `DMR ID: ${u.id}`;
        }
      }
    } catch {}
    try {
      const r = await fetch(`https://api.hamdb.org/v1/${encodeURIComponent(clean)}/json/webtion`);
      if (r.ok) {
        const d = await r.json();
        const c = d.hamdb && d.hamdb.callsign;
        if (c && c.call && c.call !== 'NOT_FOUND') {
          if (!info.name) info.name = [c.fname, c.name].filter(Boolean).join(' ').trim();
          if (!info.country) info.country = c.country || '';
          if (!info.location) info.location = [c.addr2, c.state, c.country].filter(Boolean).join(', ');
          if (c.grid) info.grid = c.grid;
        }
      }
    } catch {}

    info.iso = callToIso(clean, info.country);
    if (info.name || info.location || info.grid || info.id) {
      opCache[clean] = info;
      localStorage.setItem(LS_OPS, JSON.stringify(opCache));
    }
    return info;
  }

  async function disconnectActive() {
    const slot = state.modeKey === 'dmr' ? '&slot=0' : '';
    const r = await fetch(`index.php?mode=${encodeURIComponent(state.modeKey)}${slot}`, { cache: 'no-store' });
    return await r.json();
  }

  async function pollFreq() {
    try {
      const html = await (await fetch('/mmdvmhost/repeaterinfo.php?_=' + Date.now(), { cache: 'no-store' })).text();
      const txt = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      const m = txt.match(/(\d{2,3}\.\d{3,6})\s*MHz/i) || txt.match(/(?:RX|TX|Freq(?:uency)?)\s*:?\s*(\d{2,3}\.\d{3,6})/i);
      if (m) {
        state.freq = `${parseFloat(m[1]).toFixed(3)} MHz`;
        emit();
      }
    } catch {}
  }

  async function pollPiStar() {
    try {
      const html = await (await fetch('/mmdvmhost/lh.php?_=' + Date.now(), { cache: 'no-store' })).text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const rows = Array.from(doc.querySelectorAll('table tr')).slice(1).filter(tr => tr.querySelectorAll('td').length >= 5);
      if (!rows.length) return;

      const topCells = Array.from(rows[0].querySelectorAll('td'));
      const top = topCells.map(x => x.textContent.trim());
      const mode = top[1] || 'DMR';
      state.mode = mode;
      state.modeKey = mode.toLowerCase().includes('d-star') ? 'dstar'
                    : mode.toLowerCase().includes('ysf') ? 'ysf'
                    : mode.toLowerCase().includes('nxdn') ? 'nxdn'
                    : mode.toLowerCase().includes('p25') ? 'p25' : 'dmr';

      const call = ((topCells[2]?.querySelector('a')?.textContent) || top[2] || '—').trim().split(/\s+/)[0].toUpperCase();
      const dur = top[5] || '';
      const isMergedTx = topCells[5] && parseInt(topCells[5].getAttribute('colspan') || '1', 10) >= 3;
      state.isTx = isMergedTx || /tx|listening/i.test(dur);

      state.history = rows.slice(0, 10).map((tr, i) => {
        const td = Array.from(tr.querySelectorAll('td')).map(x => x.textContent.trim());
        const rCall = (td[2] || '').split(/\s+/)[0].toUpperCase();
        const rClean = rCall.split('/')[0];
        const rCached = opCache[rClean] || {};
        return {
          isLive: i === 0 && state.isTx,
          call: rCall,
          iso: callToIso(rCall, rCached.country),
          name: rCached.name || '',
          tg: formatTg(td[3] || ''),
          dur: td[5] && !/tx|listening/i.test(td[5]) ? td[5] : 'TX',
          ago: fmtCompactAgo(td[0] || '')
        };
      });

      if (call !== activeCall && call !== '—') {
        activeCall = call;
        state.call = call;
        state.tg = formatTg(top[3] || '');
        state.iso = callToIso(call);

        const coords = appData.COUNTRY_COORDS || {};
        const fallbackCoord = coords[state.iso];
        if (fallbackCoord) {
          state.coord = fallbackCoord;
          state.label = call;
        }
        emit();

        const info = await lookupOp(call);
        if (info && call === activeCall) {
          state.name = info.name || '';
          state.location = info.location || '';
          state.dmrId = info.id || '';
          if (info.iso && info.iso !== 'un') state.iso = info.iso;

          const coord = gridToLatLon(info.grid) || coords[state.iso] || fallbackCoord;
          if (coord) {
            state.coord = coord;
            state.label = info.grid ? `${info.grid} • ${info.location || call}` : (info.location || call);
            const { km, brg } = haversine(state.homeCoord, coord);
            state.distKm = km;
            state.bearing = brg;

            const tKey = `${call}|${coord.lat.toFixed(1)},${coord.lon.toFixed(1)}`;
            if (tKey !== lastTalkerKey) {
              lastTalkerKey = tKey;
              const w = await fetchWeather(coord.lat, coord.lon);
              if (w && w.temp !== null) {
                state.talkerWeather = w;
                state.talkerTz = w.tz;
                tickClocks();
              }
            }
          }
          emit();
          return;
        }
      }
      emit();
    } catch {}
  }

  // Shared API exposed to layouts
  window.__webtion = {
    getState: () => state,
    onUpdate: (fn) => {
      updateListener = fn;
      fn(state);
    },
    disconnect: disconnectActive,
    gridToLatLon,
    haversine
  };

  async function fetchDataJson(forceRefresh = false) {
    if (!forceRefresh && localStorage.getItem(LS_DATA)) {
      appData = JSON.parse(localStorage.getItem(LS_DATA));
    }
    try {
      const r = await fetch(baseUrl() + 'data.json?_=' + Date.now(), { cache: 'no-store' });
      if (r.ok) {
        const fresh = await r.json();
        appData = fresh;
        localStorage.setItem(LS_DATA, JSON.stringify(fresh));
      }
    } catch {}
    state.homeGrid = (cfg.homeGrid || (appData.defaults && appData.defaults.homeGrid) || DEFAULT_HOME_GRID).toUpperCase();
    state.homeCoord = gridToLatLon(state.homeGrid) || (appData.defaults && appData.defaults.homeCoords) || { lat: 25.075, lon: 55.145 };
    state.coord = { ...state.homeCoord };
    state.label = `${state.homeGrid} • Home`;
  }

  function applyLayout(html) {
    if (typeof window.__webtionCleanup === 'function') {
      try { window.__webtionCleanup(); } catch {}
      window.__webtionCleanup = null;
    }
    updateListener = null;

    const host = document.getElementById('app');
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    window.__webtionRoot = root;
    window.__webtionHomeGrid = state.homeGrid;

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const styles = Array.from(doc.querySelectorAll('style')).map(s => s.outerHTML).join('\n');
    const scripts = Array.from(doc.querySelectorAll('script')).map(s => s.textContent);
    doc.querySelectorAll('script, style').forEach(el => el.remove());

    root.innerHTML = styles + (doc.body ? doc.body.innerHTML : html);
    currentRoot = root;

    scripts.forEach(code => {
      try {
        const s = document.createElement('script');
        s.textContent = code;
        document.body.appendChild(s);
        s.remove();
      } catch (err) {
        console.error('Layout script error:', err);
      }
    });
  }

  async function loadLayout(file, forceRefresh = false) {
    if (!forceRefresh && cachedLayouts[file]) {
      applyLayout(cachedLayouts[file]);
      return;
    }
    try {
      const r = await fetch(baseUrl() + 'layouts/' + file + '?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const html = await r.text();
      cachedLayouts[file] = html;
      localStorage.setItem(LS_LAYOUTS, JSON.stringify(cachedLayouts));
      applyLayout(html);
    } catch {
      applyLayout(`<div style="display:flex;height:100vh;align-items:center;justify-content:center;color:#e2e8f0;font-family:sans-serif;">Could not load layouts/${file}. Click ⚙ → Refresh from GitHub.</div>`);
    }
  }

  function refreshDropdown() {
    const sel = document.getElementById('layout-select');
    if (!sel) return;
    const list = Array.isArray(appData.layouts) && appData.layouts.length
      ? appData.layouts
      : [{ file: DEFAULT_LAYOUT, name: 'World Map' }];
    sel.innerHTML = '';
    list.forEach(item => {
      const file = typeof item === 'string' ? item : item.file;
      const label = typeof item === 'string' ? item : (item.name || item.file);
      const opt = document.createElement('option');
      opt.value = file;
      opt.textContent = cachedLayouts[file] ? `${label} (cached)` : `${label} (remote)`;
      if (file === cfg.layout) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  async function refreshFromGitHub() {
    const st = document.getElementById('settings-status');
    const btn = document.getElementById('refresh-btn');
    btn.disabled = true;
    st.textContent = 'Syncing data.json & layouts…';

    cfg.baseUrl = document.getElementById('base-url').value.trim().replace(/\/+$/, '/') || DEFAULT_BASE_URL;
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));

    await fetchDataJson(true);

    const list = (appData.layouts || []).map(l => typeof l === 'string' ? l : l.file).filter(Boolean);
    let ok = 0;
    const fresh = {};
    for (const file of list) {
      try {
        const r = await fetch(baseUrl() + 'layouts/' + file + '?_=' + Date.now(), { cache: 'no-store' });
        if (r.ok) { fresh[file] = await r.text(); ok++; }
      } catch {}
    }

    if (ok > 0) {
      cachedLayouts = Object.assign({}, cachedLayouts, fresh);
      localStorage.setItem(LS_LAYOUTS, JSON.stringify(cachedLayouts));
      if (fresh[cfg.layout]) applyLayout(fresh[cfg.layout]);
      st.textContent = `Updated data.json and ${ok} layout(s).`;
    } else {
      st.textContent = 'Updated data.json; no layouts downloaded.';
    }
    refreshDropdown();
    btn.disabled = false;
  }

  // Wire Settings UI
  const overlay = document.getElementById('settings-overlay');
  document.getElementById('gear-btn').onclick = () => {
    document.getElementById('base-url').value = cfg.baseUrl;
    document.getElementById('home-grid').value = cfg.homeGrid;
    document.getElementById('bm-api-key').value = '';
    document.getElementById('settings-status').textContent = '';
    refreshDropdown();
    overlay.classList.add('open');
  };
  document.getElementById('close-btn').onclick = () => overlay.classList.remove('open');
  document.getElementById('refresh-btn').onclick = refreshFromGitHub;
  document.getElementById('save-btn').onclick = async () => {
    const st = document.getElementById('settings-status');
    const keyInput = document.getElementById('bm-api-key');
    const newKey = keyInput.value.trim();

    cfg.baseUrl = document.getElementById('base-url').value.trim().replace(/\/+$/, '/') || DEFAULT_BASE_URL;
    cfg.homeGrid = (document.getElementById('home-grid').value.trim().toUpperCase()) || DEFAULT_HOME_GRID;
    cfg.layout = document.getElementById('layout-select').value || DEFAULT_LAYOUT;
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));

    state.homeGrid = cfg.homeGrid;
    state.homeCoord = gridToLatLon(state.homeGrid) || state.homeCoord;

    if (newKey) {
      st.textContent = 'Saving API key…';
      try {
        const r = await fetch('index.php?save_key=1', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ api_key: newKey })
        });
        const res = await r.json();
        if (!res.ok) { st.textContent = 'API key error: ' + (res.error || 'failed'); return; }
      } catch { st.textContent = 'API key error: request failed'; return; }
      finally { keyInput.value = ''; }
    }

    overlay.classList.remove('open');
    await loadLayout(cfg.layout);
    updateHomeWeather();
  };

  // Boot sequence
  (async () => {
    await fetchDataJson(false);
    refreshDropdown();
    await loadLayout(cfg.layout, false);
    tickClocks();
    updateHomeWeather();
    pollFreq();
    pollPiStar();
    setInterval(tickClocks, 1000);
    setInterval(updateHomeWeather, 20 * 60 * 1000);
    setInterval(pollPiStar, 1500);
    setInterval(pollFreq, 30000);
  })();
})();
