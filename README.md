# Webtion

**Webtion** is a lightweight, zero-backend, Nextion-inspired web display for **Pi-Star / MMDVMHost** digital voice hotspots.

Instead of running Python daemons, WebSockets, or virtual serial ports on your Raspberry Pi, Webtion consists of a single `index.html` file dropped into your Pi-Star dashboard directory. It polls Pi-Star's built-in PHP endpoints, looks up operator info and country flags in the browser, and loads customizable HTML/CSS layout templates directly from GitHub Pages.

## Features

- **Zero Backend:** Pure HTML, CSS, and JavaScript — no Python scripts or extra services required on your Pi-Star.
- **Live Traffic Polling:** Automatically reads `/mmdvmhost/lh.php` (with fallback to `/mmdvmhost/live_caller_table.php`), `/mmdvmhost/localtx.php`, and `/mmdvmhost/repeaterinfo.php`.
- **Active State Indication:** Visual `IDLE`, `RX`, and `TX` states driven by `data-state` attributes.
- **Last 5 Talkers:** Compact history showing flag emoji, callsign, talkgroup/reflector, mode, source (RF/Net), duration, and timestamp.
- **Operator Lookup & Caching:** Fetches operator names, locations, and DMR IDs via **RadioID** (with **HamDB** fallback) and caches results in browser `localStorage`.
- **Instant Country Flags:** Maps amateur callsign prefixes to ISO country codes for crisp flag icons and emojis.
- **Friendly Talkgroup Labels:** Built-in dictionary to display readable names alongside common TG numbers.
- **Pluggable GitHub Templates:** Loads `.htm` layout templates from GitHub Pages inside an isolated Shadow DOM and caches them locally for offline resilience.

## Quick Install on Pi-Star

SSH into your Pi-Star console and run:

```bash
rpi-rw && \
cd /var/www/dashboard && \
sudo mkdir -p webtion && \
cd webtion && \
sudo curl -fsSL https://judhi.github.io/webtion/index.html -o index.html && \
ls -la index.html
```

*(Optional)* Lock your filesystem back to read-only afterward:

```bash
rpi-ro
```

Once installed, open in any browser on your local network:

```text
http://pi-star.local/webtion/
```

## Updating

To pull the latest `index.html` onto your Pi-Star:

```bash
rpi-rw && \
sudo curl -fsSL https://judhi.github.io/webtion/index.html -o /var/www/dashboard/webtion/index.html && \
rpi-ro
```

To update templates (`default.htm` or additional layouts), click the **⚙** gear icon in the top-right corner of the Webtion screen and click **Refresh Templates from GitHub**.

## Creating Custom Templates

Templates are pure HTML + `<style>` fragments (no JavaScript required) hosted on GitHub Pages. They bind to live data using `data-bind` attributes and react to hotspot activity via `data-state="idle|rx|tx"`.

### Available `data-bind` Fields

| Attribute | Description |
| :--- | :--- |
| `status` | `IDLE`, `RX`, or `TX` |
| `mode` | Operating mode (e.g., `DMR`, `D-STAR`, `YSF`) |
| `slot` | Timeslot / status (e.g., `TS1`, `TS2`, `ACTIVE`) |
| `freq` | Hotspot frequency from `repeaterinfo.php` |
| `clock` | Local browser time (`HH:MM:SS`) |
| `callsign` | Active or last-heard callsign |
| `name` | Operator name (RadioID / HamDB) |
| `location` | City, state, country |
| `dmr_id` | DMR ID or grid square |
| `flag_url` | Country flag image URL (`<img>`) |
| `target` | Talkgroup or reflector (with friendly label if mapped) |
| `duration` | Call duration or `LIVE` |
| `ber` | Bit Error Rate |
| `loss` | Packet loss percentage |
| `last_heard` | HTML `<tr>` rows for the last 5 talkers (`<tbody>`) |

### Optional `manifest.json`

To expose multiple selectable templates in the **⚙** settings dropdown, add a `manifest.json` alongside your `.htm` files:

```json
{
  "templates": [
    { "file": "default.htm", "name": "Default Full-Screen Dark" },
    { "file": "compact.htm", "name": "Compact 3:2" }
  ]
}
```

## License

MIT — feel free to fork, customize, and share your own templates.
