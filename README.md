# Webtion

**Webtion** is a lightweight, zero-backend, Nextion-inspired web display for **Pi-Star / MMDVMHost** digital voice hotspots.

Use your phone/tablet/computer/smart TV as MMDVM display. Just connect them to the same WiFi as your MMDVM and browse to http://pi-star/webtion and you will see something like this

![Webtion Panel](images/world-map.png)
![Webtion Panel](images/webtion-panel-2.png)

## Quick Install on Pi-Star

SSH into your Pi-Star console and run:
([Windows Installation Guide (PuTTY/SSH)](installation.md))

```bash
rpi-rw 
cd /var/www/dashboard 
sudo mkdir -p webtion 
cd webtion 
sudo wget https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php -O index.php
ls -la index.php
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
rpi-rw 
cd /var/www/dashboard/webtion/
sudo wget https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php -O index.php
```
Make sure that your device is connected to the same WiFi SSID as your pi-star

![Webtion connectivity](images/webtion_diagram.jpeg)

## Features

- **Zero Backend:** Pure HTML, CSS, and JavaScript encapsulated in PHP — no Python scripts or extra services required on your Pi-Star.
- **Live Traffic Polling:** Automatically reads `/mmdvmhost/lh.php` (with fallback to `/mmdvmhost/live_caller_table.php`), `/mmdvmhost/localtx.php`, and `/mmdvmhost/repeaterinfo.php`.
- **Active State Indication:** Visual `IDLE`, `RX`, and `TX` states driven by `data-state` attributes.
- **Last 5 Talkers:** Compact history showing flag emoji, callsign, talkgroup/reflector, mode, source (RF/Net), duration, and timestamp.
- **Operator Lookup & Caching:** Fetches operator names, locations, and DMR IDs via **RadioID** (with **HamDB** fallback) and caches results in browser `localStorage`.
- **Instant Country Flags:** Maps amateur callsign prefixes to ISO country codes for crisp flag icons and emojis.
- **Friendly Talkgroup Labels:** Built-in dictionary to display readable names alongside common TG numbers.
- **Pluggable GitHub Templates:** Loads `.htm` layout templates from GitHub Pages inside an isolated Shadow DOM and caches them locally for offline resilience.

## More screenshots

![Webtion dark layout](images/webtion_panel.jpeg)

![Webtion light layout](images/webtion_light.jpeg)

![Webtion mobile layout](images/webtion_mobile.jpeg)

## Change log:
- v2.00 25-Dec-2027 changed to PHP from HTML. Added DISCONNECT button, helpful to quit from DMR TG91 :)
- v1.00 24-Dec-2026 built in Dubai by vibe-coding on Gemini Helium

```

## License

MIT — feel free to fork, customize, and share your own templates.
