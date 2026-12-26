<?php
// ============================================================
// Webtion — Thin Pi-Star Proxy & Bootloader (index.php)
// Endpoints:
//   POST ?save_key=1          -> Save BrandMeister API key to api.key
//   GET  ?lookup=CALLSIGN     -> RadioID lookup proxy (avoids CORS)
//   GET  ?mode=dmr&slot=0|all -> BrandMeister drop / reflector unlink
//   GET  (no params)          -> Serves minimal shell & boots core.js
// ============================================================

$BM_API_KEY = 'PASTE_YOUR_BM_API_KEY_HERE';
$keyFile = __DIR__ . '/api.key';

if (!$BM_API_KEY || strpos($BM_API_KEY, 'PASTE_YOUR') !== false) {
    if (is_readable($keyFile)) {
        $BM_API_KEY = (string)@file_get_contents($keyFile);
    }
}
$BM_API_KEY = trim(preg_replace('/\s+/', '', $BM_API_KEY));
$HAS_BM_KEY = ($BM_API_KEY !== '' && strpos($BM_API_KEY, 'PASTE_YOUR') === false);

// 0. Save BrandMeister API Key to api.key (write-only)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_GET['save_key'])) {
    header('Content-Type: application/json');
    $data = json_decode(file_get_contents('php://input'), true);
    $newKey = trim(preg_replace('/\s+/', '', (string)($data['api_key'] ?? '')));
    if ($newKey === '') {
        echo json_encode(['ok' => false, 'error' => 'Empty API key']);
        exit;
    }
    if (@file_put_contents($keyFile, $newKey) === false) {
        echo json_encode(['ok' => false, 'error' => 'Cannot write api.key (run rpi-rw first or check permissions)']);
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
            'header'  => "User-Agent: Webtion/2.0\r\n"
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
        if (!$HAS_BM_KEY) {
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
                        "User-Agent: Webtion/2.0 (Pi-Star)",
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
      background: #050a14;
      color: #e6edf3;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      overflow: hidden;
    }
    #app { width: 100vw; height: 100vh; }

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
      transition: transform 0.2s ease, background 0.2s ease;
    }
    #gear-btn:hover { background: rgba(30, 41, 59, 0.92); transform: rotate(30deg); }

    #settings-overlay {
      position: fixed; inset: 0; z-index: 10000;
      background: rgba(2, 6, 23, 0.78);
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
    .modal label { font-size: 0.76rem; color: #94a3b8; display: block; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.06em; }
    .modal input, .modal select {
      width: 100%; padding: 9px 11px;
      border-radius: 8px; border: 1px solid #334155;
      background: #020617; color: #f1f5f9;
      font-size: 0.92rem;
    }
    .key-status { font-size: 0.75rem; margin-top: 4px; color: <?= $HAS_BM_KEY ? "'#34d399'" : "'#f59e0b'" ?>; }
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
        <label for="layout-select">Display Layout</label>
        <select id="layout-select"></select>
      </div>
      <div>
        <label for="base-url">GitHub Pages Base URL</label>
        <input id="base-url" type="text" placeholder="https://judhi.github.io/webtion/">
      </div>
      <div>
        <label for="home-grid">Home Maidenhead Grid</label>
        <input id="home-grid" type="text" placeholder="LL75NB">
      </div>
      <div>
        <label for="bm-api-key">BrandMeister API Key (write-only)</label>
        <input id="bm-api-key" type="password" autocomplete="new-password" placeholder="Paste new key to save to api.key">
        <div class="key-status"><?= $HAS_BM_KEY ? '● Key configured on Pi-Star' : '● No BM API key configured' ?></div>
      </div>
      <div class="btn-row">
        <button id="refresh-btn" type="button" class="btn btn-secondary">Refresh from GitHub</button>
        <button id="save-btn" type="button" class="btn btn-primary">Save &amp; Apply</button>
      </div>
      <div id="settings-status"></div>
    </div>
  </div>

  <script>
    window.__WEBTIONS_BOOT = {
      defaultBaseUrl: 'https://judhi.github.io/webtion/',
      hasBmKey: <?= $HAS_BM_KEY ? 'true' : 'false' ?>
    };

    (async function bootCore() {
      const LS_CFG = 'webtion_cfg_v2';
      const LS_CORE = 'webtion_core_v2';
      const cfg = Object.assign({
        baseUrl: window.__WEBTIONS_BOOT.defaultBaseUrl,
        layout: 'world-map.htm',
        homeGrid: 'LL75NB'
      }, JSON.parse(localStorage.getItem(LS_CFG) || '{}'));

      const base = (cfg.baseUrl || window.__WEBTIONS_BOOT.defaultBaseUrl).replace(/\/+$/, '/');
      let code = '';
      try {
        const r = await fetch(base + 'core.js?_=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        code = await r.text();
        localStorage.setItem(LS_CORE, code);
      } catch {
        code = localStorage.getItem(LS_CORE) || '';
      }

      if (code) {
        const s = document.createElement('script');
        s.textContent = code;
        document.body.appendChild(s);
        s.remove();
      } else {
        document.getElementById('app').innerHTML =
          '<div style="display:flex;height:100vh;align-items:center;justify-content:center;color:#94a3b8;font-family:sans-serif;padding:24px;text-align:center;">' +
          'Could not load core.js from ' + base + ' and no cached copy exists. Check your internet connection or click ⚙.</div>';
      }
    })();
  </script>
</body>
</html>
