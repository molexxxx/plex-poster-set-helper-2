# Plex Poster Helper - Docker Guide

Run Plex Poster Helper on a server (unraid, a NAS, any computer with Docker) so it's
always available and can sync posters on a schedule. No coding required - follow the
steps below in order.

**You only need one container: the web UI.** It serves the full app in your browser
(no VNC) and runs the scheduler 24/7. Sign in with Plex to access the app.

**In this guide:**
[Setup](#step-1---get-the-files) · [unraid](#unraid) · [Updating](#updating-to-a-new-version) · [Everyday commands](#everyday-commands) · [FAQ](#faq--help)

---

## Before you start

You need **Docker** installed and running:

- **Windows / Mac:** install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it.
- **unraid / Linux / NAS:** Docker is built in (unraid) or install Docker Engine.

You'll also want your **Plex login** ready (you sign in during setup - no token hunting needed).

---

## Step 1 - Get the files

```bash
git clone https://github.com/molexxxx/plex-poster-set-helper-2.git
cd plex-poster-set-helper-2
```

---

## Step 2 - Start the web UI

**Windows (PowerShell):**
```powershell
./docker/run.ps1
```
**Mac / Linux:**
```bash
./docker/run.sh
```

**Docker Compose:**
```bash
docker compose -f docker/docker-compose.yml up -d --build
```

When it finishes, open in your browser:

### → http://localhost:3939

> **Running this on a server, NAS, or unraid box?** Open `http://YOUR-SERVER-IP:3939`
> from any device on your network. Sign in with Plex when prompted.

---

## Step 3 - Sign in to Plex

1. In the app, go to **Settings → Plex → Account → Sign in with Plex**.
2. Click **Copy** on the sign-in link, open it in a browser, sign in, and click **Approve**.
3. The app connects automatically. All libraries are included by default.
   To exclude a library, switch it off in **Settings → Plex → Libraries**.

That's it - open **Library Browser** and start applying posters. Schedules run 24/7
in this container.

---

## unraid

No build needed - runs from the prebuilt image
[`tonywied17/plex-poster-helper-2`](https://hub.docker.com/r/tonywied17/plex-poster-helper-2).

### Easiest: Community Applications

1. Open **Apps** and search **Plex Poster Helper**.
2. Click **Install**. Map a host path (e.g. `/mnt/user/appdata/plex-poster-helper-2`) to
   **/config**, set **TZ**, and leave the port at **3939** unless taken.
3. Apply, click **WebUI**, and do [Step 3](#step-3---sign-in-to-plex).

### Manual template import

1. **Docker → Add Container → Template:** import [`docker/unraid-template.xml`](unraid-template.xml).
2. Map **/config**, set **TZ**, start, and click **WebUI**.

---

## Updating to a new version

Your settings, schedules, and history live in the config volume, so they survive every update.

**Run script:**
```bash
git pull
./docker/run.sh --build          # Windows: ./docker/run.ps1 -Build
```

**Docker Compose:**
```bash
git pull
docker compose -f docker/docker-compose.yml up -d --build
```

**unraid:** **Docker** tab → container → **Force update**.

---

## Everyday commands

Run script:
```bash
./docker/run.sh                           # start (or restart) the web UI
./docker/run.sh --stop                    # stop & remove (data stays)
PORT=8095 ./docker/run.sh               # different host port
docker logs -f plex-poster-helper-2       # live logs
```

Docker Compose:
```bash
docker compose -f docker/docker-compose.yml up -d        # start (or restart)
docker compose -f docker/docker-compose.yml down         # stop & remove (data stays)
docker compose -f docker/docker-compose.yml logs -f      # live logs
```

---

## FAQ & Help

<details>
<summary><b>What is the data folder / volume?</b></summary>

Everything the app remembers - Plex login, schedules, and applied-poster history - lives
under `/config` (mapped to a host folder or the `ppsh-config` volume). Back it up and
you've backed up the app. With a shared data folder set (next question), the history lives
in that folder instead.
</details>

<details>
<summary><b>Can the container share history with the desktop app or another server?</b></summary>

Yes. Mount a folder they can all reach, such as a synced folder on the host, into the
container (`-v /path/to/synced:/shared`, or a second path mapping on Unraid), then enter
`/shared` under **Settings → Advanced → Shared data**. Point the desktop app at the same
folder on its side. Applied-poster history, linked sets, title mappings, and followed and
hidden creators are then shared; sign-in, schedules, and settings stay with each copy. Let
the folder finish syncing before you switch between them.
</details>

<details>
<summary><b>Port 3939 is taken.</b></summary>

`PORT=8095 ./docker/run.sh` or change the host side of the port mapping to `8095:3939`.
</details>

<details>
<summary><b>The page won't load on first start.</b></summary>

Give it a few seconds on first boot while the app starts. Chromium ships inside the image, so nothing is downloaded. Refresh the page.
</details>

<details>
<summary><b>The app can't reach your Plex server.</b></summary>

The app tries every address Plex lists for your server and keeps one that answers from
inside the container, and looks again whenever the saved address stops answering. If none
answers, **Settings → Plex → Server** says why: enter an address the container can reach,
for example `http://192.168.1.20:32400`. Posters load through the app, so that address only
has to work from the container, not from your browser. `docker logs` shows each address
tried and why it failed.
</details>

<details>
<summary><b>Who can access the app?</b></summary>

Only the Plex account the app is linked to. The first account to sign in links it; after
that, every browser has to sign in with that same account before it can use the app, and
any other Plex account is turned away. A browser stays signed in for 30 days after its last
visit, across container restarts too. **Settings → Plex → Account → Sign out** unlinks the
account and signs every browser out. Your Plex token stays in the config volume and is never
sent to the browser.
</details>
