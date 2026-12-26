# Webtion (v3.0)

**Webtion** is a lightweight, auto-updating, Nextion-inspired web display for **Pi-Star / MMDVMHost** digital voice hotspots.

Use your phone, tablet, laptop, or smart TV as an MMDVM live monitor. Connect it to the same Wi-Fi network as your Pi-Star and open `http://pi-star.local/webtion/` (or `http://pi-star/webtion`).

![Webtion World Map Layout](images/world-map-wide.png)
![Webtion Blue Globe Layout](images/blue-globe-wide.png)
![Webtion World Map Layout](images/world-map-vertical.png)
![Webtion Blue Globe Layout](images/blue-globe-vertical.png)

## Architecture

Webtion v3.0 separates the Pi-Star bootloader from the UI assets hosted on GitHub Pages (`https://judhi.github.io/webtion/`):

- `index.php` — Thin Pi-Star proxy/bootloader (handles operator lookups, BrandMeister disconnect calls, and write-only `api.key` saving).
- `core.js` — Shared state engine, polling, caching, Shadow DOM layout loader, and Settings modal logic.
- `data.json` — Fallback layout metadata, talkgroup labels, prefix-to-ISO flag maps, and coordinates.
- `layouts/*.htm` — Pluggable layout templates (`world-map.htm`, `blue-globe.htm`, and any custom `.htm` files you add).

## Quick Install on Pi-Star

SSH into your Pi-Star console and run:
([Windows Installation Guide (PuTTY/SSH)](installation.md))

```bash
rpi-rw
cd /var/www/dashboard
sudo mkdir -p webtion
cd webtion
sudo wget [https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php](https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php) -O index.php
ls -la index.php
```

*(Optional)* Lock your filesystem back to read-only afterward:

```bash
rpi-ro
```

Once installed, open in any browser on your local network:

```text
[http://pi-star.local/webtion/](http://pi-star.local/webtion/)
```

## Updating

Because `index.php` boots `core.js` and layouts from GitHub Pages, you normally only need to click **Settings (⚙) -> Refresh from GitHub** inside Webtion. To update the bootloader itself:

```bash
rpi-rw
cd /var/www/dashboard/webtion/
sudo wget [https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php](https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php) -O index.php
```

Make sure your device is connected to the same Wi-Fi SSID as your Pi-Star.

![Webtion connectivity](images/webtion_diagram.jpeg)

## Features

- **Auto-Updating GitHub Pages Architecture:** `index.php` stays minimal on Pi-Star while `core.js`, `data.json`, and `/layouts/*.htm` update from `https://judhi.github.io/webtion/`.
- **Dynamic Layout Discovery:** Queries the GitHub REST API (`/contents/layouts`) on refresh so new `.htm` templates appear in the Settings dropdown without manual `data.json` edits.
- **Local Write-Only API Key Management:** Store your BrandMeister API key locally in `api.key` via the Settings modal (with `data.json` fallback support), keeping secrets off GitHub.
- **Accurate Natural Earth Maps & Globes:** Both `world-map.htm` and `blue-globe.htm` render TopoJSON `countries-110m.json` coastlines cached in `localStorage` (`webtion_world_110m_v1`) for offline resilience, complete with graticules and Great-Circle TX arcs.
- **Responsive Desktop & Mobile Layouts:**
  - **World Map (`world-map.htm`):** 50% width vertically centered callsign card on desktop, flag-aligned DMR ID badge, antimeridian wrap-around, and compact mobile stacking.
  - **Blue Globe (`blue-globe.htm`):** Deep royal-blue theme, 50/50 split callsign card and rotating orthographic globe on desktop, and a 1/3-1/3-1/3 vertical layout on portrait screens.
- **BER & LOSS Telemetry:** Parses `BER` and `LOSS` metrics (`B0.0% L0.0%`) into the last-heard history rows (with `2pt` smaller typography on portrait displays).
- **Live Traffic Polling & Disconnect:** Reads `/mmdvmhost/lh.php` and `/mmdvmhost/repeaterinfo.php`, drives `IDLE` and `TX` states, and provides a one-click `DISCONNECT` button for active BrandMeister calls.
- **Operator Lookup & Caching:** Resolves operator names, locations, grids, and DMR IDs via `index.php` lookup and **HamDB**, caching results in `localStorage`.

## Changelog

- **v3.00** — 26-Dec-2026: Moved to auto-updating GitHub Pages architecture (`index.php` + `core.js` + `data.json` + `/layouts/*.htm`), added dynamic `/layouts` discovery via GitHub API, write-only `api.key` handling, Natural Earth TopoJSON caching (`webtion_world_110m_v1`), Great-Circle arcs, `B0.0% L0.0%` history metrics, responsive 50% desktop cards, 1/3-1/3-1/3 portrait `blue-globe.htm`, and flag-aligned DMR ID badges.
- **v2.00** — 25-Dec-2026: Switched from HTML to PHP and added the `DISCONNECT` button for dropping active DMR TG 91 calls.
- **v1.00** — 24-Dec-2026: Initial release, built in Dubai.

## License

MIT — feel free to fork, customize, and share your own templates.
