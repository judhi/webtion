<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Webtion v3.1 — Pi-Star / MMDVM Display</title>
<style>
  :root {
    --bg: #050a14;
    --panel: #0b1628;
    --panel-2: #081120;
    --border: rgba(56, 189, 248, 0.25);
    --cyan: #38bdf8;
    --emerald: #34d399;
    --amber: #fbbf24;
    --rose: #fb7185;
    --text: #f1f5f9;
    --muted: #94a3b8;
  }  
  *, *::before, *::after { box-sizing: border-box; }
  body {  
    margin: 0;
    min-height: 100vh;
    background: radial-gradient(circle at top, #0f2547 0%, var(--bg) 65%);
    color: var(--text);
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
    padding: 18px;
  }
  .shell {
    max-width: 1080px;
    margin: 0 auto;
    display: grid;
    gap: 14px;
  }
  .topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 14px 18px;
  }
  .brand-wrap {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .version-badge {
    display: inline-flex;
    align-items: center;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: #04101f;
    background: var(--cyan);
  }
  .title {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 700;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  select, button, input {
    border-radius: 8px;
    font-family: inherit;
    font-size: 0.86rem;
  }
  select, input {
    background: var(--panel-2);
    color: var(--text);
    border: 1px solid rgba(148, 163, 184, 0.3);
    padding: 8px 10px;
  }
  button {
    border: none;
    padding: 8px 13px;
    font-weight: 600;
    cursor: pointer;
    background: rgba(148, 163, 184, 0.16);
    color: var(--text);
    border: 1px solid rgba(148, 163, 184, 0.28);
  }
  button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .btn-disconnect {
    background: rgba(251, 113, 133, 0.18);
    color: #fecdd3;
    border-color: rgba(251, 113, 133, 0.5);
  }
  .btn-disconnect.is-alert {
    background: var(--rose);
    color: #1f060c;
  }
  .grid-2 {
    display: grid;
    grid-template-columns: 1.1fr 1.4fr;
    gap: 14px;
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 16px 18px;
  }
  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .card-title {
    margin: 0;
    font-size: 0.82rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  .tx-call {
    font-size: 2.1rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    color: var(--emerald);
    line-height: 1.1;
  }
  .tx-meta {
    margin-top: 6px;
    color: var(--muted);
    font-size: 0.9rem;
  }
  .quality-line {
    margin-top: 12px;
    padding: 9px 12px;
    border-radius: 9px;
    background: var(--panel-2);
    border: 1px solid rgba(148, 163, 184, 0.2);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--emerald);
  }
  .quality-line.is-bad {
    color: #ffe4e6;
    background: rgba(251, 113, 133, 0.18);
    border-color: rgba(251, 113, 133, 0.75);
  }
  .status-msg {
    margin-top: 10px;
    min-height: 1.2em;
    font-size: 0.84rem;
    color: var(--cyan);
  }
  .status-msg.err { color: var(--rose); }
  .heard-toolbar {
    display: flex;
    gap: 8px;
    margin-bottom: 10px;
  }
  .heard-toolbar input { flex: 1; }
  .table-wrap {
    max-height: 460px;
    overflow: auto;
    border: 1px solid rgba(148, 163, 184, 0.18);
    border-radius: 10px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.84rem;
  }
  th, td {
    padding: 7px 10px;
    text-align: left;
    border-bottom: 1px solid rgba(148, 163, 184, 0.12);
    white-space: nowrap;
  }
  th {
    position: sticky;
    top: 0;
    background: #071121;
    color: var(--muted);
    font-size: 0.74rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .bad-val {
    color: var(--rose);
    font-weight: 700;
  }
  .modal-backdrop {
    display: none;
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 14, 0.75);
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 50;
  }
  .modal-backdrop.open { display: flex; }
  .modal {
    width: 100%;
    max-width: 460px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 20px;
    display: grid;
    gap: 10px;
  }
  .modal label {
    font-size: 0.76rem;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 8px;
  }
  @media (max-width: 820px) {
    .grid-2 { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div class="brand-wrap">
        <span class="version-badge" id="version-badge">v3.1</span>
        <h1 class="title">Webtion Dashboard</h1>
      </div>
      <div class="controls">
        <label for="mode-select" class="sr-only" style="position:absolute;left:-9999px;">Mode</label>
        <select id="mode-select">
          <option value="DMR">DMR</option>
          <option value="DSTAR">D-STAR</option>
          <option value="YSF">YSF / C4FM</option>
          <option value="NXDN">NXDN</option>
        </select>
        <button type="button" id="disconnect-btn" class="btn-disconnect">DISCONNECT</button>
        <button type="button" id="sim-tx-btn">Simulate TX</button>
        <button type="button" id="open-settings-btn">Settings</button>
      </div>
    </header>

    <div class="grid-2">
      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Active / Latest Talker</h2>
          <span id="active-mode-pill" style="font-size:0.78rem;color:var(--cyan);font-weight:700;">DMR</span>
        </div>
        <div class="tx-call" id="tx-call">A65IV</div>
        <div class="tx-meta" id="tx-meta">TG 424 · TS2 · Ready</div>

        <div class="quality-line" id="quality-line">BER: 0.0% - LOSS: 0.0%</div>
        <div class="status-msg" id="action-status">Mode-routed disconnect active (no broadcast fan-out).</div>
      </section>

      <section class="card">
        <div class="card-head">
          <h2 class="card-title">Last Heard (Max 100)</h2>
          <span id="heard-count" style="font-size:0.78rem;color:var(--muted);">0 / 100</span>
        </div>
        <div class="heard-toolbar">
          <input type="text" id="heard-filter" placeholder="Filter by callsign, mode, or TG...">
          <button type="button" id="clear-heard-btn">Clear</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Time</th>
                <th>Mode</th>
                <th>Callsign</th>
                <th>Target</th>
                <th>Quality</th>
              </tr>
            </thead>
            <tbody id="heard-tbody"></tbody>
          </table>
        </div>
      </section>
    </div>
  </div>

  <div class="modal-backdrop" id="settings-modal" aria-hidden="true">
    <div class="modal" role="dialog" aria-modal="true" aria-label="Webtion Settings">
      <h2 class="card-title" style="color:var(--text);font-size:0.95rem;">Settings — Webtion v3.1</h2>
      <label for="cfg-ber-max">Max Acceptable BER (%)</label>
      <input type="number" id="cfg-ber-max" step="0.1" min="0" value="1.0">
      <label for="cfg-loss-max">Max Acceptable LOSS (%)</label>
      <input type="number" id="cfg-loss-max" step="0.1" min="0" value="1.0">
      <label for="cfg-grid">QTH Locator</label>
      <input type="text" id="cfg-grid" value="LL75NB">
      <div class="modal-actions">
        <button type="button" id="save-settings-btn">Save</button>
        <button type="button" id="close-settings-btn">Close</button>
      </div>
    </div>
  </div>

<script>
(() => {
  const VERSION = 'v3.1';
  const MAX_LAST_HEARD = 100;
  const LS_HEARD = 'webtion_last_heard_v31';
  const LS_CFG = 'webtion_cfg_v31';

  const DEFAULT_CFG = {
    berMax: 1.0,
    lossMax: 1.0,
    grid: 'LL75NB',
    mode: 'DMR'
  };

  let cfg = loadCfg();
  let lastHeard = loadHeard();

  const els = {
    versionBadge: document.getElementById('version-badge'),
    modeSelect: document.getElementById('mode-select'),
    activeModePill: document.getElementById('active-mode-pill'),
    disconnectBtn: document.getElementById('disconnect-btn'),
    simTxBtn: document.getElementById('sim-tx-btn'),
    openSettingsBtn: document.getElementById('open-settings-btn'),
    closeSettingsBtn: document.getElementById('close-settings-btn'),
    saveSettingsBtn: document.getElementById('save-settings-btn'),
    settingsModal: document.getElementById('settings-modal'),
    cfgBerMax: document.getElementById('cfg-ber-max'),
    cfgLossMax: document.getElementById('cfg-loss-max'),
    cfgGrid: document.getElementById('cfg-grid'),
    txCall: document.getElementById('tx-call'),
    txMeta: document.getElementById('tx-meta'),
    qualityLine: document.getElementById('quality-line'),
    actionStatus: document.getElementById('action-status'),
    heardCount: document.getElementById('heard-count'),
    heardFilter: document.getElementById('heard-filter'),
    clearHeardBtn: document.getElementById('clear-heard-btn'),
    heardTbody: document.getElementById('heard-tbody')
  };

  els.versionBadge.textContent = VERSION;
  document.title = `Webtion ${VERSION} — Pi-Star / MMDVM Display`;

  function loadCfg() {
    try {
      return { ...DEFAULT_CFG, ...(JSON.parse(localStorage.getItem(LS_CFG)) || {}) };
    } catch {
      return { ...DEFAULT_CFG };
    }
  }

  function saveCfg() {
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));
  }

  function loadHeard() {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_HEARD));
      return Array.isArray(arr) ? arr.slice(0, MAX_LAST_HEARD) : [];
    } catch {
      return [];
    }
  }

  function saveHeard() {
    try {
      localStorage.setItem(LS_HEARD, JSON.stringify(lastHeard.slice(0, MAX_LAST_HEARD)));
    } catch {}
  }

  function formatQuality(ber, loss) {
    const b = Number.isFinite(Number(ber)) ? Number(ber) : 0;
    const l = Number.isFinite(Number(loss)) ? Number(loss) : 0;
    const isBad = b > cfg.berMax || l > cfg.lossMax;
    return {
      text: `BER: ${b.toFixed(1)}% - LOSS: ${l.toFixed(1)}%`,
      isBad
    };
  }

  function setStatus(msg, isErr = false) {
    els.actionStatus.textContent = msg;
    els.actionStatus.className = isErr ? 'status-msg err' : 'status-msg';
  }

  function syncDisconnectButtonState() {
    const mode = cfg.mode;
    els.modeSelect.value = mode;
    els.activeModePill.textContent = mode;

    // Mode-routed disconnect: only DMR uses BrandMeister API; other modes are explicitly guarded.
    if (mode === 'DMR') {
      els.disconnectBtn.disabled = false;
      els.disconnectBtn.textContent = 'DISCONNECT (BM)';
      els.disconnectBtn.title = 'Drop active BrandMeister DMR link via api.key';
    } else if (mode === 'DSTAR') {
      els.disconnectBtn.disabled = false;
      els.disconnectBtn.textContent = 'UNLINK (D-STAR)';
      els.disconnectBtn.title = 'Route to local D-STAR unlink handler (not BrandMeister)';
    } else {
      els.disconnectBtn.disabled = true;
      els.disconnectBtn.textContent = `DISCONNECT (${mode})`;
      els.disconnectBtn.title = `${mode} disconnect is not wired`;
    }
  }

  // Mode-routed disconnect (never fans out to BM + D-STAR + YSF + NXDN at once)
  async function disconnectActiveMode() {
    const mode = cfg.mode;
    els.disconnectBtn.disabled = true;
    try {
      if (mode === 'DMR') {
        const res = await fetch('index.php?action=bm_disconnect', { method: 'POST' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setStatus('BrandMeister DMR disconnect sent.');
      } else if (mode === 'DSTAR') {
        const res = await fetch('index.php?action=dstar_unlink', { method: 'POST' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setStatus('Local D-STAR unlink sent.');
      } else {
        setStatus(`${mode} disconnect is not supported on this build.`, true);
      }
    } catch (err) {
      setStatus(`${mode} disconnect ERR: ${err && err.message ? err.message : 'request failed'}`, true);
    } finally {
      syncDisconnectButtonState();
    }
  }

  function pushTalker(entry) {
    const normalized = {
      time: entry.time || new Date().toLocaleTimeString([], { hour12: false }),
      mode: String(entry.mode || cfg.mode || 'DMR').toUpperCase(),
      callsign: String(entry.callsign || 'N0CALL').toUpperCase(),
      target: String(entry.target || 'TG 91'),
      ber: Number.isFinite(Number(entry.ber)) ? Number(entry.ber) : 0,
      loss: Number.isFinite(Number(entry.loss)) ? Number(entry.loss) : 0
    };

    lastHeard = [normalized, ...lastHeard].slice(0, MAX_LAST_HEARD);
    saveHeard();
    renderAll(normalized);
  }

  function renderQuality(ber, loss) {
    const q = formatQuality(ber, loss);
    els.qualityLine.textContent = q.text;
    els.qualityLine.classList.toggle('is-bad', q.isBad);
    els.disconnectBtn.classList.toggle('is-alert', q.isBad);
  }

  function renderLastHeard() {
    const query = (els.heardFilter.value || '').trim().toLowerCase();
    const filtered = query
      ? lastHeard.filter(r =>
          r.callsign.toLowerCase().includes(query) ||
          r.mode.toLowerCase().includes(query) ||
          r.target.toLowerCase().includes(query)
        )
      : lastHeard;

    els.heardCount.textContent = `${lastHeard.length} / ${MAX_LAST_HEARD}`;

    const frag = document.createDocumentFragment();
    filtered.slice(0, MAX_LAST_HEARD).forEach((row, idx) => {
      const tr = document.createElement('tr');
      const q = formatQuality(row.ber, row.loss);

      const cells = [
        String(idx + 1),
        row.time,
        row.mode,
        row.callsign,
        row.target
      ];
      cells.forEach(text => {
        const td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });

      const qTd = document.createElement('td');
      qTd.textContent = q.text;
      if (q.isBad) qTd.className = 'bad-val';
      tr.appendChild(qTd);

      frag.appendChild(tr);
    });

    els.heardTbody.replaceChildren(frag);
  }

  function renderAll(latest = null) {
    const top = latest || lastHeard[0] || {
      callsign: 'A65IV',
      mode: cfg.mode,
      target: 'TG 424',
      ber: 0,
      loss: 0
    };
    els.txCall.textContent = top.callsign;
    els.txMeta.textContent = `${top.mode} · ${top.target}`;
    renderQuality(top.ber, top.loss);
    renderLastHeard();
  }

  els.modeSelect.addEventListener('change', () => {
    cfg.mode = els.modeSelect.value;
    saveCfg();
    syncDisconnectButtonState();
    setStatus(`Switched active mode to ${cfg.mode}.`);
  });

  els.disconnectBtn.addEventListener('click', disconnectActiveMode);

  els.simTxBtn.addEventListener('click', () => {
    const sampleCalls = ['A65IV', 'YD1BCL', 'JH1AAA', 'K2XYZ', 'G4ABC', 'VK3DEF'];
    const call = sampleCalls[Math.floor(Math.random() * sampleCalls.length)];
    const ber = Number((Math.random() * 2.4).toFixed(1));
    const loss = Number((Math.random() * 2.2).toFixed(1));
    const target = cfg.mode === 'DSTAR' ? 'REF001C' : cfg.mode === 'YSF' ? 'FCS002' : 'TG 424';
    pushTalker({ callsign: call, mode: cfg.mode, target, ber, loss });
  });

  els.heardFilter.addEventListener('input', renderLastHeard);

  els.clearHeardBtn.addEventListener('click', () => {
    lastHeard = [];
    saveHeard();
    renderLastHeard();
    setStatus('Cleared Last Heard buffer.');
  });

  els.openSettingsBtn.addEventListener('click', () => {
    els.cfgBerMax.value = cfg.berMax;
    els.cfgLossMax.value = cfg.lossMax;
    els.cfgGrid.value = cfg.grid;
    els.settingsModal.classList.add('open');
    els.settingsModal.setAttribute('aria-hidden', 'false');
  });

  function closeSettings() {
    els.settingsModal.classList.remove('open');
    els.settingsModal.setAttribute('aria-hidden', 'true');
  }

  els.closeSettingsBtn.addEventListener('click', closeSettings);
  els.saveSettingsBtn.addEventListener('click', () => {
    cfg.berMax = Math.max(0, Number(els.cfgBerMax.value) || 0);
    cfg.lossMax = Math.max(0, Number(els.cfgLossMax.value) || 0);
    cfg.grid = (els.cfgGrid.value || 'LL75NB').trim().toUpperCase();
    saveCfg();
    closeSettings();
    renderAll();
    setStatus(`Saved thresholds (BER <= ${cfg.berMax.toFixed(1)}%, LOSS <= ${cfg.lossMax.toFixed(1)}%).`);
  });

  // Expose a clean hook for your polling/WebSocket bridge in core.js or index.php
  window.WebtionDisplay = Object.freeze({
    version: VERSION,
    pushTalker,
    setMode(mode) {
      cfg.mode = String(mode || 'DMR').toUpperCase();
      saveCfg();
      syncDisconnectButtonState();
    }
  });

  syncDisconnectButtonState();
  renderAll();
})();
</script>
</body>
</html>
