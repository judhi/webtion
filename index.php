<?php
// ============================================================
// Webtion — Single-File index.php
// Handles:
//   1. ?lookup=CALLSIGN      -> RadioID proxy (avoids CORS)
//   2. ?mode=dmr&slot=0|all  -> BrandMeister drop / reflector unlink
//   3. No query params       -> Serves the Webtion HTML/JS UI
// ============================================================

$BM_API_KEY = 'PASTE_YOUR_BM_API_KEY_HERE';

// Fallback: read from api.key in the same folder if not pasted above
if (!$BM_API_KEY || strpos($BM_API_KEY, 'PASTE_YOUR') !== false) {
    $keyFile = __DIR__ . '/api.key';
    if (is_readable($keyFile)) {
        $BM_API_KEY = (string)@file_get_contents($keyFile);
    }
}
$BM_API_KEY = trim(preg_replace('/\s+/', '', $BM_API_KEY));

// 0. Save BrandMeister API Key to api.key (write-only)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_GET['save_key'])) {
    header('Content-Type: application/json');
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    $newKey = trim(preg_replace('/\s+/', '', (string)($data['api_key'] ?? '')));
    if ($newKey === '') {
        echo json_encode(['ok' => false, 'error' => 'Empty API key']);
        exit;
    }
    $keyFile = __DIR__ . '/api.key';
    if (@file_put_contents($keyFile, $newKey) === false) {
        echo json_encode(['ok' => false, 'error' => 'Cannot write api.key (check permissions or run rpi-rw)']);
        exit;
    }
    @chmod($keyFile, 0600);
    echo json_encode(['ok' => true]);
    exit;
}

// 1. RadioID Lookup Proxy
if (isset($_GET['lookup'])) {
    header('Content-Type: application/json');
    $q = preg_replace('/[^A-Z0-9]/i', '', $_GET['lookup']);
    if (!$q) {
        echo json_encode(['results' => []]);
        exit;
    }
    $param = ctype_digit($q) ? "id={$q}" : "callsign={$q}";
    $ctx = stream_context_create([
        'http' => [
            'method'  => 'GET',
            'timeout' => 5,
            'header'  => "User-Agent: Webtion/1.0\r\n"
        ]
    ]);
    $res = @file_get_contents("https://radioid.net/api/dmr/user/?{$param}", false, $ctx);
    echo $res ?: json_encode(['results' => []]);
    exit;
}

// 2. Disconnect / Unlink Handler
if (isset($_GET['mode'])) {
    header('Content-Type: application/json');
    $mode = strtolower(trim($_GET['mode']));
    $slot = strtolower(trim($_GET['slot'] ?? ''));

    if ($mode === 'dmr') {
        if (!$BM_API_KEY || strpos($BM_API_KEY, 'PASTE_YOUR') !== false) {
            echo json_encode(['ok' => false, 'error' => 'BM_API_KEY not configured']);
            exit;
        }
        $dmrId = '';
        $mmdvm = @file_get_contents('/etc/mmdvmhost');
        if ($mmdvm && preg_match('/^\s*Id\s*=\s*(\d{8,10})/m', $mmdvm, $m)) {
            $dmrId = $m[1];
        }
        if (!$dmrId) {
            $gw = @file_get_contents('/etc/dmrgateway');
            if ($gw && preg_match('/^\s*Id\s*=\s*(\d{8,10})/m', $gw, $m)) {
                $dmrId = $m[1];
            }
        }
        if (!$dmrId && $mmdvm && preg_match('/^\s*Id\s*=\s*(\d+)/m', $mmdvm, $m)) {
            $dmrId = $m[1];
        }
        if (!$dmrId) {
            echo json_encode(['ok' => false, 'error' => 'Could not read DMR Id from /etc/mmdvmhost or /etc/dmrgateway']);
            exit;
        }

        $slots = ($slot === 'all') ? [0, 1, 2]
               : (($slot === '0' || $slot === '1' || $slot === '2') ? [(int)$slot] : [0]);

        $results = [];
        $anyOk = false;
        foreach ($slots as $s) {
            $url = "https://api.brandmeister.network/v2/device/{$dmrId}/action/dropDynamicGroups/{$s}";
            $ctx = stream_context_create([
                'http' => [
                    'method'           => 'GET',
                    'protocol_version' => 1.1,
                    'timeout'          => 6,
                    'ignore_errors'    => true,
                    'header'           => implode("\r\n", [
                        "Authorization: Bearer {$BM_API_KEY}",
                        "Accept: application/json",
                        "User-Agent: Webtion/1.0 (Pi-Star)",
                        "Connection: close"
                    ]) . "\r\n"
                ]
            ]);
            $body = @file_get_contents($url, false, $ctx);
            $code = 0;
            if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $hm)) {
                $code = (int)$hm[1];
            }
            $ok = ($code >= 200 && $code < 300);
            if ($ok) $anyOk = true;
            $results[$s] = ['http' => $code, 'ok' => $ok, 'body' => $body];
        }
        echo json_encode(['ok' => $anyOk, 'mode' => 'dmr', 'dmr_id' => $dmrId, 'slots' => $results]);
        exit;
    }

    $map = [
        'dstar'  => 'dstar-unlink',
        'd-star' => 'dstar-unlink',
        'ysf'    => 'ysf-unlink',
        'nxdn'   => 'nxdn-unlink',
        'p25'    => 'p25-unlink'
    ];
    if (!isset($map[$mode])) {
        echo json_encode(['ok' => false, 'error' => "Unsupported mode: {$mode}"]);
        exit;
    }
    $out = shell_exec('sudo /usr/local/sbin/pistar-remote ' . escapeshellarg($map[$mode]) . ' 2>&1');
    echo json_encode(['ok' => true, 'mode' => $mode, 'output' => trim((string)$out)]);
    exit;
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Webtion — MMDVM Live Display</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%;
      background: #070a0f;
      color: #e6edf3;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      overflow: hidden;
    }
    #app { width: 100vw; height: 100vh; }

    /* Floating Settings Gear */
    #gear-btn {
      position: fixed;
      top: 12px; right: 14px;
      z-index: 9999;
      width: 34px; height: 34px;
      border-radius: 50%;
      border: 1px solid rgba(148, 163, 184, 0.35);
      background: rgba(15, 23, 42, 0.72);
      color: #cbd5e1;
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      backdrop-filter: blur(6px);
      transition: transform 0.2s ease, background 0.2s ease;
    }
    #gear-btn:hover { background: rgba(30, 41, 59, 0.92); transform: rotate(30deg); }

    /* Settings Modal */
    #settings-overlay {
      position: fixed; inset: 0; z-index: 10000;
      background: rgba(2, 6, 23, 0.78);
      backdrop-filter: blur(4px);
      display: none;
      align-items: center; justify-content: center;
      padding: 16px;
    }
    #settings-overlay.open { display: flex; }
    .modal {
      width: 100%; max-width: 420px;
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 14px;
      padding: 20px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
      display: flex; flex-direction: column; gap: 14px;
    }
    .modal h2 { font-size: 1.1rem; color: #f8fafc; display: flex; justify-content: space-between; align-items: center; }
    .modal label { font-size: 0.78rem; color: #94a3b8; display: block; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.06em; }
    .modal input, .modal select {
      width: 100%; padding: 9px 11px;
      border-radius: 8px; border: 1px solid #334155;
      background: #020617; color: #f1f5f9;
      font-size: 0.92rem;
    }
    .btn-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .btn {
      flex: 1; padding: 9px 12px;
      border-radius: 8px; border: none;
      font-weight: 600; font-size: 0.85rem;
      cursor: pointer;
    }
    .btn-primary { background: #0284c7; color: #fff; }
    .btn-primary:hover { background: #0369a1; }
    .btn-secondary { background: #1e293b; color: #cbd5e1; border: 1px solid #334155; }
    .btn-secondary:hover { background: #334155; }
    #settings-status { font-size: 0.78rem; color: #38bdf8; min-height: 1.1em; }
  </style>
</head>
<body>
  <div id="app"></div>

  <button id="gear-btn" title="Webtion Settings">⚙</button>

  <div id="settings-overlay">
    <div class="modal">
      <h2>
        <span>Webtion Settings</span>
        <button id="close-btn" type="button" class="btn-secondary" style="padding:2px 9px;border-radius:6px;cursor:pointer;">✕</button>
      </h2>
      <div>
        <label for="tpl-select">Display Template</label>
        <select id="tpl-select"></select>
      </div>
      <div>
        <label for="base-url">GitHub Pages Template URL</label>
        <input id="base-url" type="text" placeholder="https://judhi.github.io/webtion/">
      </div>
      <div>
        <label for="home-grid">Home Maidenhead Grid</label>
        <input id="home-grid" type="text" placeholder="LL75NB">
      </div>
      <div>
        <label for="bm-api-key">BrandMeister API Key (write-only)</label>
        <input id="bm-api-key" type="password" autocomplete="new-password" placeholder="Paste new key to save to api.key (never shown again)">
      </div>
      <div class="btn-row">
        <button id="refresh-tpl-btn" type="button" class="btn btn-secondary">Refresh Templates from GitHub</button>
        <button id="save-btn" type="button" class="btn btn-primary">Save & Apply</button>
      </div>
      <div id="settings-status"></div>
    </div>
  </div>

  <script>
  (() => {
    const DEFAULT_BASE_URL = 'https://judhi.github.io/webtion/';
    const DEFAULT_TPL = 'world-map.htm';
    const DEFAULT_HOME_GRID = 'LL75NB';
    const BUILTIN_TPLS = ['default.htm', 'light.htm', 'globe.htm', 'globe-blue.htm', 'world-map.htm', 'mobile.htm'];

    const LS_CFG = 'webtion_cfg_v1';
    const LS_TPLS = 'webtion_tpls_v1';
    const LS_OPS = 'webtion_ops_v2';

    let cfg = Object.assign({
      baseUrl: DEFAULT_BASE_URL,
      template: DEFAULT_TPL,
      homeGrid: DEFAULT_HOME_GRID
    }, JSON.parse(localStorage.getItem(LS_CFG) || '{}'));

    let cachedTpls = JSON.parse(localStorage.getItem(LS_TPLS) || '{}');
    let opCache = JSON.parse(localStorage.getItem(LS_OPS) || '{}');
    let currentRoot = null;
    let activeCall = '';
    let activeMode = 'dmr';
    let activeFreq = '-- MHz';
    let lastPayload = {};

    const TG_NAMES = {
      '91': 'TG 91 — World-wide', '9': 'TG 9 — Local', '9990': 'TG 9990 — Parrot',
      '510': 'TG 510 — Indonesia', '502': 'TG 502 — Malaysia', '525': 'TG 525 — Singapore',
      '424': 'TG 424 — UAE', '4241': 'TG 4241 — UAE English', '4242': 'TG 4242 — UAE Arabic',
      '520': 'TG 520 — Thailand', '515': 'TG 515 — Philippines', '3100': 'TG 3100 — USA Nationwide',
      '235': 'TG 235 — UK Nationwide', '262': 'TG 262 — Germany', '208': 'TG 208 — France',
      '440': 'TG 440 — Japan', '505': 'TG 505 — Australia'
    };

    const PREFIX_MAP = {
      'A6':'ae','A7':'qa','A4':'om','A9':'bh','9K':'kw','HZ':'sa','7Z':'sa','OD':'lb','JY':'jo','YI':'iq','EP':'ir','SU':'eg','4X':'il','4Z':'il','AP':'pk','5B':'cy','C4':'cy','P3':'cy',
      'ZS':'za','ZR':'za','ZU':'za','5Z':'ke','5H':'tz','CN':'ma','7X':'dz','3V':'tn','ST':'sd','ET':'et','5N':'ng','9G':'gh',
      'YB':'id','YC':'id','YD':'id','YE':'id','YF':'id','YG':'id','YH':'id','PK':'id',
      '9M':'my','9W':'my','9V':'sg','HS':'th','E2':'th','DU':'ph','DW':'ph','DX':'ph','DY':'ph','DZ':'ph','4F':'ph',
      'VU':'in','AT':'in','S2':'bd','4S':'lk','9N':'np','A5':'bt','8Q':'mv',
      'JA':'jp','JE':'jp','JF':'jp','JG':'jp','JH':'jp','JI':'jp','JJ':'jp','JK':'jp','JL':'jp','JM':'jp','JN':'jp','JO':'jp','JP':'jp','JQ':'jp','JR':'jp','JS':'jp',
      'HL':'kr','DS':'kr','DT':'kr','BY':'cn','BA':'cn','BD':'cn','BG':'cn','BH':'cn','BI':'cn','BV':'tw','VR':'hk','XX':'mo',
      'VK':'au','AX':'au','ZL':'nz','ZM':'nz',
      'G':'gb','M':'gb','2E':'gb','2M':'gb','2W':'gb','EI':'ie','D':'de','DA':'de','DL':'de','DO':'de','F':'fr','ON':'be','PA':'nl','HB':'ch','OE':'at',
      'I':'it','IK':'it','IU':'it','IW':'it','IZ':'it','EA':'es','CT':'pt','SM':'se','LA':'no','OZ':'dk','OH':'fi','SP':'pl','OK':'cz','OM':'sk','HA':'hu','YO':'ro','LZ':'bg','SV':'gr',
      '9A':'hr','S5':'si','E7':'ba','YU':'rs','TA':'tr','R':'ru','UA':'ru','UR':'ua','EW':'by','ES':'ee','YL':'lv','LY':'lt',
      'W':'us','K':'us','N':'us','AA':'us','AB':'us','AC':'us','AD':'us','AE':'us','AF':'us','AG':'us','AH':'us','AI':'us','AJ':'us','AK':'us','AL':'us',
      'VA':'ca','VE':'ca','XE':'mx','PY':'br','LU':'ar','CE':'cl','YV':'ve','HK':'co','OA':'pe'
    };

    const COUNTRY_COORDS = {
      ae:[24.4,54.4], id:[-2.5,118], my:[4.2,101.9], sg:[1.35,103.8], th:[15.8,100.9], ph:[12.8,121.7],
      in:[20.5,78.9], jp:[36.2,138.2], kr:[35.9,127.7], cn:[35.8,104.1], tw:[23.7,120.9], hk:[22.3,114.1],
      au:[-25.2,133.7], nz:[-40.9,174.8], gb:[55.3,-3.4], ie:[53.4,-8.2], de:[51.1,10.4], fr:[46.2,2.2],
      be:[50.5,4.4], nl:[52.1,5.3], ch:[46.8,8.2], at:[47.5,14.5], it:[41.8,12.5], es:[40.4,-3.7], pt:[39.4,-8.2],
      se:[60.1,18.6], no:[60.4,8.4], dk:[56.2,9.5], fi:[61.9,25.7], pl:[51.9,19.1], cz:[49.8,15.4],
      us:[39.8,-98.5], ca:[56.1,-106.3], mx:[23.6,-102.5], br:[-14.2,-51.9], ar:[-38.4,-63.6], za:[-30.5,22.9]
    };

    function callToIso(call) {
      if (!call) return 'un';
      const clean = call.toUpperCase().replace(/[^A-Z0-9]/g, '');
      for (const len of [3, 2, 1]) {
        if (PREFIX_MAP[clean.slice(0, len)]) return PREFIX_MAP[clean.slice(0, len)];
      }
      return 'un';
    }

    function gridToLatLon(grid) {
      if (!grid || grid.length < 4) return null;
      const g = grid.toUpperCase();
      const lon = (g.charCodeAt(0) - 65) * 20 - 180 + parseInt(g[2], 10) * 2 + (g.length >= 6 ? (g.charCodeAt(4) - 65 + 0.5) * (2/24) : 1);
      const lat = (g.charCodeAt(1) - 65) * 10 - 90 + parseInt(g[3], 10) * 1 + (g.length >= 6 ? (g.charCodeAt(5) - 65 + 0.5) * (1/24) : 0.5);
      return (isNaN(lat) || isNaN(lon)) ? null : [lat, lon];
    }

    function haversineKm(a, b) {
      if (!a || !b) return null;
      const R = 6371, rad = Math.PI / 180;
      const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
      const s = Math.sin(dLat/2)**2 + Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLon/2)**2;
      return Math.round(2 * R * Math.asin(Math.sqrt(s)));
    }

    // Legacy Orthographic Globe (for globe.htm / globe-blue.htm)
    const globe = { canvas: null, lat: 24.4, lon: 54.4, targetLat: 24.4, targetLon: 54.4, home: gridToLatLon(cfg.homeGrid) || [25.08, 55.15], dest: null, t: 0 };
    const CONTINENTS = [
      [[10,-15],[35,-5],[36,10],[32,32],[12,43],[-34,18],[-20,12],[5,0]],
      [[36,-9],[44,-9],[51,2],[55,10],[60,5],[70,25],[60,40],[45,40],[38,24]],
      [[42,28],[68,40],[70,130],[55,140],[35,130],[22,120],[8,105],[10,77],[25,60],[36,36]],
      [[-12,130],[-18,145],[-36,150],[-34,115],[-20,114]],
      [[70,-165],[70,-60],[48,-55],[25,-80],[15,-85],[30,-115],[50,-130]],
      [[10,-75],[5,-50],[-10,-35],[-34,-55],[-55,-70],[-18,-72]]
    ];
    function proj(lat, lon, cLat, cLon, r, cx, cy) {
      const rad = Math.PI / 180;
      const p = lat * rad, l = lon * rad, p0 = cLat * rad, l0 = cLon * rad;
      const cosC = Math.sin(p0)*Math.sin(p) + Math.cos(p0)*Math.cos(p)*Math.cos(l - l0);
      return { x: cx + r * Math.cos(p) * Math.sin(l - l0), y: cy - r * (Math.cos(p0)*Math.sin(p) - Math.sin(p0)*Math.cos(p)*Math.cos(l - l0)), vis: cosC >= 0 };
    }
    function drawGlobe() {
      if (!globe.canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = globe.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      if (globe.canvas.width !== Math.round(rect.width * dpr)) {
        globe.canvas.width = Math.round(rect.width * dpr);
        globe.canvas.height = Math.round(rect.height * dpr);
      }
      const ctx = globe.canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      globe.lat += (globe.targetLat - globe.lat) * 0.08;
      globe.lon += (globe.targetLon - globe.lon) * 0.08;
      globe.t += 0.04;
      const cx = rect.width / 2, cy = rect.height / 2, r = Math.min(cx, cy) - 4;
      const grad = ctx.createRadialGradient(cx - r*0.3, cy - r*0.3, r*0.1, cx, cy, r);
      grad.addColorStop(0, '#1e3a5f'); grad.addColorStop(1, '#09111f');
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'; ctx.stroke();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)'; ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)'; ctx.lineWidth = 1;
      for (const poly of CONTINENTS) {
        ctx.beginPath(); let started = false;
        for (const [lat, lon] of poly) {
          const p = proj(lat, lon, globe.lat, globe.lon, r, cx, cy);
          if (p.vis) { started ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); started = true; }
        }
        if (started) { ctx.closePath(); ctx.fill(); ctx.stroke(); }
      }
    }
    (function loop() { drawGlobe(); requestAnimationFrame(loop); })();

    async function lookupOperator(call, dmrId) {
      const cleanCall = (call || '').toUpperCase().split('/')[0].split(' ')[0].trim();
      const key = cleanCall || dmrId;
      if (!key) return null;
      if (opCache[key] && opCache[key].id) return opCache[key];
      const info = { name: '', location: '', id: dmrId ? `DMR ID: ${dmrId}` : '', grid: '' };
      try {
        const r = await fetch(`index.php?lookup=${encodeURIComponent(cleanCall)}`, { cache: 'no-store' });
        if (r.ok) {
          const d = await r.json();
          if (d.results && d.results[0]) {
            const u = d.results[0];
            info.name = [u.fname, u.surname].filter(Boolean).join(' ').trim();
            info.location = [u.city, u.state, u.country].filter(Boolean).join(', ');
            if (u.id) info.id = `DMR ID: ${u.id}`;
          }
        }
      } catch {}
      if (cleanCall && !/^\d+$/.test(cleanCall)) {
        try {
          const r = await fetch(`https://api.hamdb.org/v1/${encodeURIComponent(cleanCall)}/json/webtion`);
          if (r.ok) {
            const d = await r.json();
            const c = d.hamdb && d.hamdb.callsign;
            if (c && c.call && c.call !== 'NOT_FOUND') {
              if (!info.name) info.name = [c.fname, c.name].filter(Boolean).join(' ').trim();
              if (!info.location) info.location = [c.addr2, c.state, c.country].filter(Boolean).join(', ');
              if (c.grid) info.grid = c.grid;
            }
          }
        } catch {}
      }
      if (info.name || info.location || info.grid || info.id) {
        opCache[key] = info;
        localStorage.setItem(LS_OPS, JSON.stringify(opCache));
      }
      return info;
    }

    function bind(state, data) {
      if (!currentRoot) return;
      Object.assign(lastPayload, data);
      if (state) {
        const scr = currentRoot.querySelector('.nx-screen');
        if (scr) scr.setAttribute('data-state', state);
      }
      for (const [k, v] of Object.entries(data)) {
        const el = currentRoot.querySelector(`[data-bind="${k}"]`);
        if (!el) continue;
        if (el.tagName === 'IMG') el.src = v;
        else if (k === 'last_heard') el.innerHTML = v;
        else el.textContent = v;
      }
    }

    function formatTg(raw) {
      if (!raw) return 'No Active Traffic';
      const m = raw.match(/TG\s*(\d+)/i);
      if (m && TG_NAMES[m[1]]) return TG_NAMES[m[1]];
      return raw.replace(/TG\s*(\d+)/i, (_, n) => TG_NAMES[n] || `TG ${n}`);
    }

    async function fetchText(path) {
      const r = await fetch(path + (path.includes('?') ? '&' : '?') + '_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    }

    async function pollFreq() {
      try {
        const html = await fetchText('/mmdvmhost/repeaterinfo.php');
        const txt = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const m = txt.match(/(\d{2,3}\.\d{3,6})\s*MHz/i) || txt.match(/(?:RX|TX|Freq(?:uency)?)\s*:?\s*(\d{2,3}\.\d{3,6})/i);
        if (m) { activeFreq = `${parseFloat(m[1]).toFixed(3)} MHz`; bind(null, { freq: activeFreq }); }
      } catch {}
    }

    async function pollPiStar() {
      bind(null, { clock: new Date().toTimeString().slice(0, 8), freq: activeFreq });
      try {
        const html = await fetchText('/mmdvmhost/lh.php');
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const rows = Array.from(doc.querySelectorAll('table tr')).slice(1).filter(tr => tr.querySelectorAll('td').length >= 5);
        if (!rows.length) return;

        const lhHtml = rows.slice(0, 10).map(tr => {
          const td = Array.from(tr.querySelectorAll('td')).map(x => x.textContent.trim());
          const call = (td[2] || '').split(' ')[0];
          const iso = callToIso(call);
          const flag = `<img src="https://flagcdn.com/w20/${iso}.png" alt="" style="width:16px;height:11px;vertical-align:-1px;margin-right:5px;border-radius:2px;">`;
          return `<tr>
            <td class="nx-lh-call">${flag}${call}</td>
            <td class="nx-lh-tg">${formatTg(td[3] || '')}</td>
            <td class="nx-lh-src">${td[1] || ''} • ${td[4] || ''}</td>
            <td class="nx-lh-right">${td[5] || ''}</td>
            <td class="nx-lh-right">${(td[0] || '').split(' ')[0] || ''}</td>
          </tr>`;
        }).join('');

        const topCells = Array.from(rows[0].querySelectorAll('td'));
        const top = topCells.map(x => x.textContent.trim());
        const mode = top[1] || 'DMR';
        const call = ((topCells[2]?.querySelector('a')?.textContent) || top[2] || '---').trim().split(/\s+/)[0];
        const dur = top[5] || '--';
        const isMergedTx = topCells[5] && parseInt(topCells[5].getAttribute('colspan') || '1', 10) >= 3;
        const isTx = isMergedTx || /tx|listening/i.test(dur);
        const iso = callToIso(call);

        bind(isTx ? 'tx' : 'idle', {
          status: isTx ? 'TX' : 'IDLE', mode, slot: isTx ? 'ACTIVE' : 'STANDBY',
          callsign: call, target: formatTg(top[3] || ''), duration: dur,
          ber: !isMergedTx && top[7] ? top[7].trim() : (isTx ? 'Live' : '--'),
          loss: !isMergedTx && top[6] ? top[6].trim() : (isTx ? 'Live' : '--'),
          last_heard: lhHtml, flag_url: `https://flagcdn.com/w160/${iso}.png`
        });

        if (currentRoot) {
          currentRoot.querySelectorAll('[data-mode]').forEach(el => {
            el.classList.toggle('active', isTx && mode.toUpperCase().includes(el.getAttribute('data-mode')));
          });
        }

        if (call !== activeCall && call !== '---') {
          activeCall = call;
          const dest = COUNTRY_COORDS[iso] || null;
          if (dest) {
            globe.dest = dest; globe.targetLat = dest[0]; globe.targetLon = dest[1];
            bind(null, { distance: `${haversineKm(globe.home, dest)} km`, grid: cfg.homeGrid });
          }
          lookupOperator(call, '').then(info => {
            if (!info || call !== activeCall) return;
            bind(null, { name: info.name || 'Operator', location: info.location || '', dmr_id: info.id || '' });
          });
        }
      } catch {}
    }

    const FALLBACK_HTML = `<style>:host{display:flex;align-items:center;justify-content:center;width:100vw;height:100vh;background:#070a0f;color:#e2e8f0;font-family:sans-serif;}</style><div>Loading template… Click ⚙ → Refresh Templates from GitHub.</div>`;

    // Automatically injects HTML AND executes any <script> tags inside the template
    function applyTemplate(html) {
      // Tear down previous template intervals/loops if registered
      if (typeof window.__webtionCleanup === 'function') {
        try { window.__webtionCleanup(); } catch {}
        window.__webtionCleanup = null;
      }

      const host = document.getElementById('app');
      const isNewRoot = !host.shadowRoot;
      const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
      window.__webtionRoot = root;
      window.__webtionHomeGrid = cfg.homeGrid || DEFAULT_HOME_GRID;

      // Strip any scripts before assigning innerHTML, then re-create them so the browser runs them
      const parser = new DOMParser();
      const doc = parser.parseFromString(html || FALLBACK_HTML, 'text/html');
      const styles = Array.from(doc.querySelectorAll('style')).map(s => s.outerHTML).join('\n');
      const scripts = Array.from(doc.querySelectorAll('script')).map(s => s.textContent);
      doc.querySelectorAll('script, style').forEach(el => el.remove());

      root.innerHTML = styles + (doc.body ? doc.body.innerHTML : (html || FALLBACK_HTML));
      currentRoot = root;
      globe.canvas = root.querySelector('canvas[data-globe]');
      bind(null, lastPayload);

      // Run template scripts automatically
        scripts.forEach(code => {
          try {
            const s = document.createElement('script');
            s.textContent = code.replaceAll('document.getElementById(', '(window.__webtionRoot||document).getElementById(');
            document.body.appendChild(s);
            s.remove();
          } catch (err) {
            console.error('Template script error:', err);
          }
        });

      if (isNewRoot) {
        root.addEventListener('click', async (e) => {
          const btn = e.target.closest('[data-action="disconnect"]');
          if (!btn || btn.classList.contains('dropping')) return;
          const modeAttr = (btn.getAttribute('data-mode') || activeMode || 'dmr').toLowerCase();
          const modeParam = modeAttr === 'd-star' ? 'dstar' : modeAttr;
          const slotParam = modeParam === 'dmr' ? '0' : '';
          const orig = btn.textContent;
          btn.classList.add('dropping');
          btn.textContent = '…';
          try {
            const res = await fetch(`index.php?mode=${encodeURIComponent(modeParam)}${slotParam ? `&slot=${encodeURIComponent(slotParam)}` : ''}`, { cache: 'no-store' });
            const data = await res.json();
            btn.textContent = data.ok ? 'OK!' : 'ERR';
          } catch { btn.textContent = 'ERR'; }
          setTimeout(() => { btn.textContent = orig; btn.classList.remove('dropping'); }, 1500);
        });
      }
    }

    async function loadTemplate(name) {
      if (cachedTpls[name]) { applyTemplate(cachedTpls[name]); return; }
      try {
        const url = cfg.baseUrl.replace(/\/+$/, '/') + name;
        const r = await fetch(url + '?_=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const html = await r.text();
        cachedTpls[name] = html;
        localStorage.setItem(LS_TPLS, JSON.stringify(cachedTpls));
        applyTemplate(html);
      } catch { applyTemplate(FALLBACK_HTML); }
    }

    function refreshDropdown(extraNames = []) {
      const sel = document.getElementById('tpl-select');
      const names = new Set([...BUILTIN_TPLS, ...extraNames, ...Object.keys(cachedTpls)]);
      sel.innerHTML = '';
      for (const n of names) {
        const opt = document.createElement('option');
        opt.value = n;
        opt.textContent = cachedTpls[n] ? `${n} (cached)` : `${n} (remote)`;
        if (n === cfg.template) opt.selected = true;
        sel.appendChild(opt);
      }
    }

    async function refreshFromGitHub() {
      const st = document.getElementById('settings-status');
      const btn = document.getElementById('refresh-tpl-btn');
      btn.disabled = true;
      st.textContent = 'Syncing from GitHub…';
      const base = document.getElementById('base-url').value.trim().replace(/\/+$/, '/') || DEFAULT_BASE_URL;
      cfg.baseUrl = base;
      localStorage.setItem(LS_CFG, JSON.stringify(cfg));

      let list = [...BUILTIN_TPLS];
      try {
        const mr = await fetch(base + 'manifest.json?_=' + Date.now(), { cache: 'no-store' });
        if (mr.ok) {
          const mj = await mr.json();
          if (Array.isArray(mj.templates)) {
            list = Array.from(new Set([...list, ...mj.templates.map(t => typeof t === 'string' ? t : t.file).filter(Boolean)]));
          }
        }
      } catch {}

      let ok = 0;
      const freshCache = {};
      for (const file of list) {
        try {
          const r = await fetch(base + file + '?_=' + Date.now(), { cache: 'no-store' });
          if (r.ok) { freshCache[file] = await r.text(); ok++; }
        } catch {}
      }

      if (ok > 0) {
        cachedTpls = Object.assign({}, cachedTpls, freshCache);
        localStorage.setItem(LS_TPLS, JSON.stringify(cachedTpls));
        if (freshCache[cfg.template]) applyTemplate(freshCache[cfg.template]);
        st.textContent = `Updated ${ok} template(s) from GitHub.`;
      } else {
        st.textContent = 'No templates downloaded (check URL or network).';
      }
      refreshDropdown(list);
      btn.disabled = false;
    }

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
    document.getElementById('refresh-tpl-btn').onclick = refreshFromGitHub;
    document.getElementById('save-btn').onclick = async () => {
      const st = document.getElementById('settings-status');
      const keyInput = document.getElementById('bm-api-key');
      const newKey = keyInput.value.trim();

      cfg.baseUrl = document.getElementById('base-url').value.trim().replace(/\/+$/, '/') || DEFAULT_BASE_URL;
      cfg.homeGrid = (document.getElementById('home-grid').value.trim().toUpperCase()) || DEFAULT_HOME_GRID;
      cfg.template = document.getElementById('tpl-select').value || DEFAULT_TPL;
      globe.home = gridToLatLon(cfg.homeGrid) || globe.home;
      localStorage.setItem(LS_CFG, JSON.stringify(cfg));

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
      loadTemplate(cfg.template);
    };

    refreshDropdown();
    loadTemplate(cfg.template);
    pollFreq();
    pollPiStar();
    setInterval(pollPiStar, 1500);
    setInterval(pollFreq, 30000);
  })();
  </script>
</body>
</html>
