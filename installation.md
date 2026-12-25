# Installing Webtion on Pi-Star (Detailed Windows Guide)

This guide walks Windows users step by step through installing **Webtion** onto a Pi-Star hotspot using **PuTTY** (SSH). It takes about 5 minutes and does not modify any core Pi-Star files.

---

## Prerequisites

* A working **Pi-Star** hotspot connected to your local Wi-Fi or Ethernet network.
* Your Pi-Star **IP address** (e.g. `192.168.1.50`) or hostname (`pi-star.local`).
* Your Pi-Star **SSH password** (default is `raspberry` unless you changed it).
* A Windows 10/11 PC on the same network.

---

## Step 1: Download and Install PuTTY

1. Open your browser and go to the official PuTTY download page:  
   **https://www.chiark.greenend.org.uk/~sgtatham/putty/latest.html**
2. Under **Package files → MSI ('Windows Installer')**, download the **64-bit x86** installer (`putty-64bit-X.XX-installer.msi`).
3. Run the installer and click **Next → Next → Install → Finish** (default settings are fine).

> **Tip:** You can also install PuTTY quickly via Windows Terminal / PowerShell without downloading an installer:
> ```powershell
> winget install PuTTY.PuTTY
> ```

---

## Step 2: Connect to Pi-Star via SSH

1. Open the Start Menu and launch **PuTTY**.
2. In the **Session** window:
   * **Host Name (or IP address):** `pi-star.local` (or your Pi-Star's IP address, e.g., `192.168.1.50`)
   * **Port:** `22`
   * **Connection type:** `SSH`

```text
+-------------------------------------------------------------------+
|  PuTTY Configuration                                       [ _ X ]|
+-------------------------------------------------------------------+
|  Category:           |  Basic options for your PuTTY session      |
|  - Session           |                                            |
|    - Logging         |  Specify the destination you want to       |
|  - Terminal          |  connect to:                               |
|  - Window            |                                            |
|  - Connection        |  Host Name (or IP address)       Port      |
|    - SSH             |  [ pi-star.local             ]   [ 22 ]    |
|                      |                                            |
|                      |  Connection type:                          |
|                      |  ( ) Raw  ( ) Telnet  (o) SSH  ( ) Serial  |
|                      |                                            |
|                      |                     [  Open  ]  [ Cancel ] |
+-------------------------------------------------------------------+
```

3. Click **Open**.
4. If a **PuTTY Security Alert** popup appears asking whether to trust the host key, click **Accept** (or **Yes**).
5. A black terminal window will open. Log in with:
   * **login as:** `pi-star` (press Enter)
   * **password:** `raspberry` *(or your custom password — note that nothing appears on screen while typing)*

```text
+-------------------------------------------------------------------+
|  pi-star.local - PuTTY                                     [ _ X ]|
+-------------------------------------------------------------------+
|  login as: pi-star                                                |
|  pi-star@pi-star.local's password:                                |
|                                                                   |
|  Linux pi-star 5.10.103+ #1529 armv6l                             |
|  Welcome to Pi-Star!                                              |
|                                                                   |
|  pi-star@pi-star(ro):~$ _                                         |
+-------------------------------------------------------------------+
```

Notice the prompt says **`(ro)`** — Pi-Star runs in **read-only** mode by default to protect the SD card.

---

## Step 3: Switch Pi-Star to Read-Write Mode

Type the following command and press **Enter**:

```bash
rpi-rw
```

Your prompt will change from `(ro)` to `(rw)`:

```text
+-------------------------------------------------------------------+
|  pi-star@pi-star(ro):~$ rpi-rw                                    |
|  pi-star@pi-star(rw):~$ _                                         |
+-------------------------------------------------------------------+
```

---

## Step 4: Create the Webtion Folder and Download `index.html`

Run these commands one by one (tip: in PuTTY, **right-click** inside the black window to paste):

```bash
sudo mkdir -p /var/www/dashboard/webtion
cd /var/www/dashboard/webtion
sudo wget -O index.html [https://raw.githubusercontent.com/YOUR_USERNAME/YOUR_REPO/main/index.html](https://raw.githubusercontent.com/YOUR_USERNAME/YOUR_REPO/main/index.html)
sudo chmod 644 index.html
```

*(Replace `YOUR_USERNAME/YOUR_REPO` with the actual GitHub repository path if you are hosting a fork.)*

You should see a download confirmation similar to this:

```text
+-------------------------------------------------------------------+
|  pi-star@pi-star(rw):webtion$ sudo wget -O index.html https://... |
|  --2026-12-25 21:30:00--  [https://raw.githubusercontent.com/](https://raw.githubusercontent.com/)...   |
|  Connecting to raw.githubusercontent.com... connected.            |
|  HTTP request sent, awaiting response... 200 OK                   |
|  Length: 14230 (14K) [text/plain]                                 |
|  Saving to: 'index.html'                                          |
|                                                                   |
|  index.html          100%[==================>]  13.90K  --.-KB/s  |
|                                                                   |
|  pi-star@pi-star(rw):webtion$ _                                   |
+-------------------------------------------------------------------+
```

Verify the file is present:

```bash
ls -la /var/www/dashboard/webtion
```

---

## Step 5 (Optional): Install `disconnect.php` for One-Click TG Disconnect

If you want the top **DMR / D-STAR / YSF / NXDN / P25** mode badges to disconnect busy dynamic talkgroups and unlink reflectors:

1. Download `disconnect.php` into the same folder:
   ```bash
   sudo wget -O disconnect.php [https://raw.githubusercontent.com/YOUR_USERNAME/YOUR_REPO/main/disconnect.php](https://raw.githubusercontent.com/YOUR_USERNAME/YOUR_REPO/main/disconnect.php)
   sudo chmod 644 disconnect.php
   ```
2. *(For BrandMeister DMR)* Generate an API key at **[brandmeister.network](https://brandmeister.network)** → **your callsign (top-right)** → **Profile Settings** → **API Keys** → **Add**.
3. Open `disconnect.php` in nano:
   ```bash
   sudo nano disconnect.php
   ```
4. Paste your API key between the quotes on the `$BM_API_KEY` line:
   ```php
   $BM_API_KEY = 'eyJ...your_key_here...';
   ```
5. Save and exit nano: press **Ctrl + X**, then **Y**, then **Enter**.
6. Quick test from SSH (for DMO/simplex hotspots, BrandMeister uses `slot=0`):
   ```bash
   curl -s "[http://127.0.0.1/webtion/disconnect.php?mode=dmr&slot=0](http://127.0.0.1/webtion/disconnect.php?mode=dmr&slot=0)"
   ```
   A working setup returns `{"ok":true,...}`.

---

## Step 6: Switch Pi-Star Back to Read-Only Mode and Exit

Lock the filesystem back to read-only to protect your SD card:

```bash
rpi-ro
exit
```

---

## Step 7: Open Webtion in Your Browser

Open any browser on your PC, phone, or tablet and go to:

```text
[http://pi-star.local/webtion/](http://pi-star.local/webtion/)
```

*(or `http://<your-pi-star-ip>/webtion/`, e.g., `http://192.168.1.50/webtion/`)*

---

## Troubleshooting

| Issue | Fix |
| :--- | :--- |
| **`pi-star.local` does not resolve** | Find your Pi-Star's IP address on your router's DHCP client list and use that IP instead. |
| **Access denied on SSH login** | Make sure you typed `pi-star` as the username. If you changed your Pi-Star dashboard password, use that new password for SSH. |
| **`Read-only file system` error** | Run `rpi-rw` before creating folders or editing files. |
| **`disconnect.php` returns `401 Unauthenticated`** | Double-check that `$BM_API_KEY` has no extra spaces or missing quotes/semicolon, and that the key was copied in full. |
| **`Call to undefined function curl_init()`** | Use the stream-wrapper version of `disconnect.php`, or run `rpi-rw && sudo apt update && sudo apt install -y php-curl && sudo systemctl restart php*-fpm`. |
