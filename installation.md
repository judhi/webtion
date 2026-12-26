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

![Putty](images/putty-1.png)

3. Click **Open**.
4. If a **PuTTY Security Alert** popup appears asking whether to trust the host key, click **Accept** (or **Yes**).
5. A black terminal window will open. Log in with:
   * **login as:** `pi-star` (press Enter)
   * **password:** `raspberry` *(or your custom password — note that nothing appears on screen while typing)*

![Putty](images/pistar-2.png)

Notice the prompt says **`(ro)`** — Pi-Star runs in **read-only** mode by default to protect the SD card.

---

## Step 3: Switch Pi-Star to Read-Write Mode

Type the following command and press **Enter**:

```bash
rpi-rw
```

Your prompt will change from `(ro)` to `(rw)`:

```bash
pi-star@pi-star(ro):~$ rpi-rw                                   
pi-star@pi-star(rw):~$ _                                        
```

---

## Step 4: Create the Webtion Folder and Download `index.php`

Run these commands one by one (tip: in PuTTY, **right-click** inside the black window to paste):

```bash
cd /var/www/dashboard 
sudo mkdir -p webtion 
cd webtion 
sudo wget https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php -O index.php
ls -la index.php
```

You should see a download confirmation similar to this:

```bash
pi-star@pi-star(rw):webtion$ sudo wget https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php -O index.php
--2026-12-25 23:07:39--  https://raw.githubusercontent.com/judhi/webtion/refs/heads/main/index.php
Resolving raw.githubusercontent.com (raw.githubusercontent.com)... 185.199.109.133, 185.199.108.133, 185.199.110.133, ...
Connecting to raw.githubusercontent.com (raw.githubusercontent.com)|185.199.109.133|:443... connected.
HTTP request sent, awaiting response... 200 OK
Length: 38193 (37K) [text/plain]
Saving to: ‘index.php’

index.php                    100%[===========================================>]  37.30K  --.-KB/s    in 0.03s

2026-12-25 23:07:40 (1.11 MB/s) - ‘index.php’ saved [38193/38193]
```

Verify the file is present:

```bash
ls -la /var/www/dashboard/webtion
```

---

## Step 5: Switch Pi-Star Back to Read-Only Mode and Exit

Lock the filesystem back to read-only to protect your SD card:

```bash
rpi-ro
exit
```

---

## Step 6: Open Webtion in Your Browser

Open any browser on your PC, phone, or tablet and go to:

```text
http://pi-star.local/webtion/
```

*(or `http://<your-pi-star-ip>/webtion/`, e.g., `http://192.168.1.50/webtion/`)*

---
You should see the current session on your Pi-Star MMDVM like this
![Webtion Blue Globe Layout](images/blue-globe-wide.png)

Congratulations, your MMDVM just got a Webtion!

For configuration please see README.md

## Troubleshooting

| Issue | Fix |
| :--- | :--- |
| **`pi-star.local` does not resolve** | Find your Pi-Star's IP address on your router's DHCP client list and use that IP instead. |
| **Access denied on SSH login** | Make sure you typed `pi-star` as the username. If you changed your Pi-Star dashboard password, use that new password for SSH. |
| **`Read-only file system` error** | Run `rpi-rw` before creating folders or editing files. |
| **`disconnect.php` returns `401 Unauthenticated`** | Double-check that `$BM_API_KEY` has no extra spaces or missing quotes/semicolon, and that the key was copied in full. |
| **`Call to undefined function curl_init()`** | Use the stream-wrapper version of `disconnect.php`, or run `rpi-rw && sudo apt update && sudo apt install -y php-curl && sudo systemctl restart php*-fpm`. |
