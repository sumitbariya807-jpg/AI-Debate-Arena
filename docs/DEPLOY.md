# Going live: your own server + automatic deploys from GitHub

After this one-time setup, **every push to `main` is tested by GitHub Actions and, if the tests pass, deployed to your server automatically**. The site runs with HTTPS on your own domain.

```
git push ──► GitHub Actions CI ──(all tests pass)──► Deploy workflow ──SSH──► your server
             backend tests, build,                    git pull + docker compose up
             browser tests, sandbox test              health check on https://your-domain
```

Total time: about 30–45 minutes, most of it waiting for the first build.

---

## 1. Get a server

Any Linux VM with a public IP works. Use **Ubuntu 24.04 (or 22.04)** and **at least 2 GB RAM** (the setup script adds swap on smaller machines).

| Option | Cost | Notes |
|---|---|---|
| **Oracle Cloud "Always Free"** | Free | Ampere (ARM) VM with up to 4 CPUs / 24 GB RAM. Sign-up needs a card for verification. In the VCN's **security list**, add ingress rules for TCP **80** and **443**. |
| **DigitalOcean / Hetzner / Linode / Vultr** | ~$4–6 / month | Pick a 2 GB plan with Ubuntu 24.04. Simplest option. |
| **AWS Lightsail / EC2, Azure, Google Cloud** | Varies (free credits) | Open ports 80 and 443 in the instance's firewall / security group. |

Make sure you can log in with SSH: `ssh root@YOUR_SERVER_IP` (or `ssh ubuntu@…` then use `sudo`).

## 2. Point a domain at it

The site needs a hostname for its HTTPS certificate.

- **No domain yet (free, instant):** use **`YOUR-IP-WITH-DASHES.sslip.io`**, for example `203-0-113-7.sslip.io` for IP `203.0.113.7`. It resolves to your server automatically; nothing to sign up for.
- **Free subdomain:** [DuckDNS](https://www.duckdns.org) gives you `yourname.duckdns.org`; set its IP to your server's.
- **Your own domain:** add an **A record** (and AAAA for IPv6, if you have it) pointing to the server's IP.

## 3. Run the setup script on the server

```bash
curl -fsSL https://raw.githubusercontent.com/sumitbariya807-jpg/AI-Debate-Arena/main/scripts/server-setup.sh -o setup.sh
less setup.sh          # read what it does
sudo bash setup.sh
```

It asks for your **domain**, and optionally a **Gemini API key** (AI features fall back to built-in rules without one), an **SMTP URL** for real emails, and a **contact email** for the Privacy page. Then it:

- installs Docker from Docker's official repository, turns on the firewall (SSH, 80, 443 only), and adds swap if RAM is small;
- creates a `deploy` user (no password, no sudo) and an SSH key for GitHub Actions;
- clones the repo to `/opt/ai-debate-arena` and writes `.env` with **freshly generated secrets** (JWT, runner token, MongoDB password);
- schedules a **daily database backup** at 03:15 (kept in `/opt/ai-debate-arena/backups`, newest 14);
- builds and starts the production stack: **Caddy (automatic HTTPS)** → frontend + backend + code runner + MongoDB, with only ports 80/443 open.

When it finishes, open `https://your-domain`. The certificate is issued on the first visit, so the first load can take a few seconds.

**Make yourself an admin:** register on the site, then on the server:

```bash
cd /opt/ai-debate-arena
sudo -u deploy docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backend npm run make-admin -- YOUR_USERNAME
```

## 4. Turn on automatic deploys

At the end, the script prints six values. In GitHub open **your repo → Settings → Secrets and variables → Actions → New repository secret** and add each one:

| Secret | Value |
|---|---|
| `DEPLOY_HOST` | the server's IP |
| `DEPLOY_USER` | `deploy` |
| `DEPLOY_PATH` | `/opt/ai-debate-arena` |
| `DEPLOY_DOMAIN` | your domain (used for the post-deploy health check) |
| `DEPLOY_KNOWN_HOSTS` | the `IP ssh-ed25519 AAAA…` line (pins the server's identity) |
| `DEPLOY_SSH_KEY` | the private key block, **including** the `-----BEGIN…` and `-----END…` lines |

Then test it: **Actions → Deploy → Run workflow**. From now on, every push to `main` deploys automatically after CI passes. You can watch each run under the **Actions** tab, and the **Deploy** run ends by checking `https://your-domain/health`.

> Treat `DEPLOY_SSH_KEY` like a password: only paste it into the GitHub secret. It can log in as the `deploy` user, which can run Docker on that server.

## 5. Optional but recommended

All of these go in `/opt/ai-debate-arena/.env` on the server. After editing, re-run the deploy workflow, or on the server run `sudo -u deploy docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`.

- **Real emails** (password reset, confirmation): `SMTP_URL=smtps://USER:PASSWORD@smtp.example.com:465`. Free options include Brevo, Mailjet, or a Gmail address with an *app password* (`smtps://you%40gmail.com:APP_PASSWORD@smtp.gmail.com:465`). Without it, emails are shown to admins under **Admin → Email outbox**.
- **AI outage alerts:** `ALERT_WEBHOOK_URL=` a Slack or Discord webhook URL.
- **Off-site backups:** install [rclone](https://rclone.org) for the `deploy` user, connect Google Drive, S3 or similar, and set `BACKUP_UPLOAD_CMD="rclone copy {} remote:ada-backups"`.
- **Stronger code sandbox:** install [gVisor](https://gvisor.dev/docs/user_guide/install/) and set `RUNNER_RUNTIME=runsc`.

## Everyday operations

```bash
cd /opt/ai-debate-arena
P="docker compose -f docker-compose.yml -f docker-compose.prod.yml"
sudo -u deploy $P ps                          # status
sudo -u deploy $P logs -f --tail 100 backend  # logs
sudo -u deploy sh scripts/backup.sh           # backup now (COMPOSE="$P" for prod)
sudo -u deploy $P exec runner node test/selftest.js   # check the code sandbox
```

**Roll back:** in GitHub, revert the bad commit on `main` (it redeploys), or on the server: `sudo -u deploy git reset --hard <good-commit> && sudo -u deploy $P up -d --build`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Site doesn't load at all | Cloud firewall / security list must allow TCP 80 and 443. On Oracle, also check the VCN security list. |
| Browser warns about the certificate | DNS doesn't point at this server yet, or ports 80/443 are blocked, so Let's Encrypt couldn't verify it. Check with `sudo -u deploy $P logs caddy`. |
| Deploy workflow: `Permission denied (publickey)` | `DEPLOY_SSH_KEY` must be the full private key, including the BEGIN/END lines, and `DEPLOY_USER` must be `deploy`. |
| Deploy workflow: `Host key verification failed` | `DEPLOY_KNOWN_HOSTS` must be exactly the line the script printed. |
| Admin panel says **AI down** | Check `GEMINI_API_KEY` / `GEMINI_MODEL` in `.env`; Google retires models over time. |
| Server runs out of memory during a build | Use a 2 GB+ server, or keep the swap file the script created. |
