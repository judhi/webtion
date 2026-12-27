# Webtion (v3.0)

**Webtion** is a lightweight, auto-updating, Nextion-inspired web display for **Pi-Star / MMDVMHost** digital voice hotspots.

Use your phone, tablet, laptop, or smart TV as an MMDVM live monitor. Connect it to the same Wi-Fi network as your Pi-Star and open `http://pi-star.local/webtion/` (or `http://pi-star/webtion`).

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

**`https://judhi.github.io/webtion/install/`**

The 4-step wizard (English & Indonesian) verifies your Pi-Star dashboard, lets you optionally set your QTH locator and BrandMeister API key, and generates a one-click installer script (`install-webtion.bat` for Windows or `install-webtion.sh` for Mac/Linux). You will enter your Pi-Star SSH password locally when prompted — it is never sent or stored by the installer.

### Option 2: Manual SSH Install

SSH into your Pi-Star console and run:

```bash
rpi-rw
cd /var/www/dashboard
sudo mkdir -p webtion
cd webtion
sudo wget [https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php](https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php) -O index.php
ls -la index.php
