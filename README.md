# Webtion (v3.0)

**Webtion** is a lightweight, auto-updating, Nextion-inspired upgraded dashboard for **Pi-Star / MMDVMHost** digital voice hotspots. Install it on your Pi-Star and use your phone, tablet, laptop, or smart TV as an MMDVM live monitor.

### Webtion on wide screen
![Webtion World Map Layout](images/world-map-wide.png)

![Webtion Blue Globe Layout](images/blue-globe-wide.png)

### Webtion on vertical screen
![Webtion World Map Layout](images/world-map-vertical.png)

![Webtion Blue Globe Layout](images/blue-globe-vertical.png)

## Architecture

Webtion v3.0 separates the Pi-Star bootloader from the UI assets hosted on GitHub Pages (`https://judhi.github.io/webtion/`):

- `index.php` — Thin Pi-Star proxy/bootloader (handles operator lookups, BrandMeister disconnect calls, and write-only `api.key` saving).
- `core.js` — Shared state engine, polling, caching, Shadow DOM layout loader, and Settings modal logic.
- `data.json` — Fallback layout metadata, talkgroup labels, prefix-to-ISO flag maps, and coordinates.
- `layouts/*.htm` — Pluggable layout templates (`world-map.htm`, `blue-globe.htm`, and any custom `.htm` files you add).
- `install/` — Guided browser-based installer wizard that generates a ready-to-run `.BAT` (Windows) or `.SH` (Mac/Linux) script.

## Quick Install on Pi-Star

### Option 1: Guided Installer Wizard (Recommended)

Open the Webtion Installer on a Windows 10/11 PC, Mac, or Linux computer connected to the same Wi-Fi/LAN as your Pi-Star:

**[https://judhi.github.io/webtion/install/](https://judhi.github.io/webtion/install/)**

The 4-step wizard (English & Indonesian) verifies your Pi-Star dashboard, lets you optionally set your QTH locator and BrandMeister API key, and generates a one-click installer script (`install-webtion.bat` for Windows or `install-webtion.sh` for Mac/Linux). You will enter your Pi-Star SSH password locally when prompted — it is never sent or stored by the installer.

*(Tip: Delete the downloaded script afterward if you included your BrandMeister API key.)*

### Option 2: Manual SSH Install

SSH into your Pi-Star console and run:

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

## Configuration

Click the **gear icon (`⚙`)** in the top-right corner to open **Webtion Settings**:

![Config screen](images/config.png)

- **Display Layout:** Choose which template to render (`World Map`, `Blue Globe`, or any custom `.htm` file in `/layouts/`). Layouts marked `(cached)` are stored locally in your browser for offline resilience; `(remote)` layouts will be fetched when selected.
- **GitHub Pages Base URL:** Defaults to `https://judhi.github.io/webtion/`. Change this only if you fork the repository and host your own GitHub Pages site.
- **Home Maidenhead Grid:** Enter your 4- or 6-character Maidenhead grid locator (for example, `LL75NB`) to center maps/globes, show local weather, and calculate QSO distance and bearing.
- **BrandMeister API Key (Write-Only):** Required to enable the **DISCONNECT** button for dropping active BrandMeister DMR calls (such as TG 91). For security, the saved key is never displayed back in the browser — you will only see `• Key configured on Pi-Star`.
- **Refresh from GitHub:** Fetches the latest `data.json`, discovers new `.htm` layouts in the GitHub `/layouts/` folder, and updates your local browser cache.
- **Save & Apply:** Saves your layout, base URL, home grid, and (if entered) writes the BrandMeister API key to `api.key` on your Pi-Star.

### How to Get a BrandMeister API Key

1. Log in to **BrandMeister SelfCare** (`https://brandmeister.network/`).
2. Open your account menu (top-right) and go to **Profile Settings**.
3. Scroll to the **API Keys** section and click **Add** (give it a label like `Webtion`).
4. Copy the generated API key immediately — BrandMeister only shows it once.

### Saving the API Key on Pi-Star

Before pasting your key and clicking **Save & Apply** in Webtion Settings, switch your Pi-Star filesystem to read-write via SSH:

```bash
rpi-rw
```

After saving (once you see `• Key configured on Pi-Star`), you can optionally lock the filesystem back down:

```bash
rpi-ro
```

**Alternative (manual method):** If you prefer not to save through the browser, you can edit `/var/www/dashboard/webtion/index.php` directly on your Pi-Star (after running `rpi-rw`) and paste your BrandMeister API key into the API key variable there.

## Features

- **Guided Browser Installer (`install/`):** 4-step bilingual (EN/ID) wizard with OS detection that generates ready-to-run Windows (`.BAT`) and Mac/Linux (`.SH`) SSH installer scripts.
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

- **v3.01** — 27-Dec-2026: Added the guided 4-step Webtion Installer Wizard at `https://judhi.github.io/webtion/install/` (EN/ID, OS detection, `.BAT` and `.SH` script generator with OpenSSH check and optional QTH locator & BrandMeister API key setup).
- **v3.00** — 26-Dec-2026: Moved to auto-updating GitHub Pages architecture (`index.php` + `core.js` + `data.json` + `/layouts/*.htm`), added dynamic `/layouts` discovery via GitHub API, write-only `api.key` handling, Natural Earth TopoJSON caching (`webtion_world_110m_v1`), Great-Circle arcs, `B0.0% L0.0%` history metrics, responsive 50% desktop cards, 1/3-1/3-1/3 portrait `blue-globe.htm`, and flag-aligned DMR ID badges.
- **v2.00** — 25-Dec-2026: Switched from HTML to PHP and added the `DISCONNECT` button for dropping active DMR TG 91 calls.
- **v1.00** — 24-Dec-2026: Initial release, built in Dubai.

## License

MIT — feel free to fork, customize, and share your own templates.
