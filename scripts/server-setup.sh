#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 22.04/24.04 server for AI Debate Arena.
# Read it first, then run it as root:
#
#   curl -fsSL https://raw.githubusercontent.com/sumitbariya807-jpg/AI-Debate-Arena/main/scripts/server-setup.sh -o setup.sh
#   less setup.sh
#   sudo bash setup.sh
#
# What it does:
#   1. installs Docker Engine + Compose from Docker's official apt repository
#   2. opens only SSH, HTTP and HTTPS in the firewall; adds swap on small servers
#   3. creates a "deploy" user (no password, no sudo, docker access) with an
#      SSH key that GitHub Actions uses to redeploy after each push
#   4. clones the repository to /opt/ai-debate-arena and writes .env with
#      freshly generated secrets (asks for your domain and optional API keys)
#   5. schedules a daily database backup and starts the site with HTTPS
#   6. prints the values to add as GitHub repository secrets
#
# Safe to re-run: existing .env, keys and users are kept.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/sumitbariya807-jpg/AI-Debate-Arena.git}"
APP_DIR="${APP_DIR:-/opt/ai-debate-arena}"
DEPLOY_USER="${DEPLOY_USER:-deploy}"
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.prod.yml"

say() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }
[ "$(id -u)" -eq 0 ] || { echo "Run as root: sudo bash $0" >&2; exit 1; }
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || echo "Warning: tested on Ubuntu; continuing on ${PRETTY_NAME:-unknown}."

# ---------------------------------------------------------------- questions
if [ -f "$APP_DIR/.env" ]; then
  DOMAIN=$(grep -E '^DOMAIN=' "$APP_DIR/.env" | cut -d= -f2- || true)
fi
if [ -z "${DOMAIN:-}" ]; then
  PUBLIC_IP=$(curl -fsS4 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
  echo
  echo "Your server's public IP looks like: ${PUBLIC_IP:-unknown}"
  echo "Enter the domain for the site. Its DNS A record must point to this IP."
  echo "No domain yet? Use ${PUBLIC_IP//./-}.sslip.io (works with no sign-up)."
  read -r -p "Domain: " DOMAIN
  [ -n "$DOMAIN" ] || { echo "A domain is required for HTTPS." >&2; exit 1; }
  read -r -p "Gemini API key (Enter to skip; AI features then use fallbacks): " GEMINI_KEY
  read -r -p "SMTP URL for emails, e.g. smtps://user:pass@smtp.example.com:465 (Enter to skip): " SMTP
  read -r -p "Contact email shown in the Privacy Policy (Enter to skip): " CONTACT
fi

# ---------------------------------------------------------------- packages & Docker
say "Installing Docker (official repository)"
apt-get update -qq
apt-get install -y -qq ca-certificates curl git ufw cron openssl >/dev/null
if ! command -v docker >/dev/null || ! docker compose version >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
fi
systemctl enable --now docker >/dev/null
docker compose version

# ---------------------------------------------------------------- firewall & swap
say "Firewall: allowing SSH, HTTP and HTTPS only"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null
# Some cloud images (e.g. Oracle Cloud) also ship iptables rules that block web ports
if [ -f /etc/iptables/rules.v4 ] && command -v netfilter-persistent >/dev/null; then
  for p in 80 443; do iptables -C INPUT -p tcp --dport "$p" -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p tcp --dport "$p" -j ACCEPT; done
  netfilter-persistent save >/dev/null 2>&1 || true
fi
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$MEM_MB" -lt 3500 ] && ! swapon --show | grep -q .; then
  say "Adding a 2 GB swap file (this server has ${MEM_MB} MB RAM)"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# ---------------------------------------------------------------- deploy user
say "Creating the '$DEPLOY_USER' user for GitHub Actions"
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" "$DEPLOY_USER" >/dev/null
fi
usermod -aG docker "$DEPLOY_USER"
DEPLOY_HOME=$(getent passwd "$DEPLOY_USER" | cut -d: -f6)
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$DEPLOY_HOME/.ssh"
KEY="$DEPLOY_HOME/.ssh/github_actions"
if [ ! -f "$KEY" ]; then
  sudo -u "$DEPLOY_USER" ssh-keygen -q -t ed25519 -N "" -C "github-actions-deploy" -f "$KEY"
fi
AUTH="$DEPLOY_HOME/.ssh/authorized_keys"
touch "$AUTH" && chown "$DEPLOY_USER:$DEPLOY_USER" "$AUTH" && chmod 600 "$AUTH"
grep -qF "$(cut -d' ' -f2 "$KEY.pub")" "$AUTH" || cat "$KEY.pub" >> "$AUTH"

# ---------------------------------------------------------------- app & .env
say "Getting the code into $APP_DIR"
if [ ! -d "$APP_DIR/.git" ]; then
  git clone --quiet "$REPO_URL" "$APP_DIR"
fi
chown -R "$DEPLOY_USER:$DEPLOY_USER" "$APP_DIR"
sudo -u "$DEPLOY_USER" git config --global --add safe.directory "$APP_DIR"

if [ ! -f "$APP_DIR/.env" ]; then
  say "Writing $APP_DIR/.env with new secrets"
  rnd() { openssl rand -hex "$1"; }
  umask 077
  cat > "$APP_DIR/.env" <<EOF
# Generated by scripts/server-setup.sh on $(date -u +%F). Keep this file private.
DOMAIN=${DOMAIN}
PUBLIC_APP_URL=https://${DOMAIN}
JWT_SECRET=$(rnd 48)
RUNNER_TOKEN=$(rnd 24)
MONGO_ROOT_USER=ada
MONGO_ROOT_PASSWORD=$(rnd 24)
GEMINI_API_KEY=${GEMINI_KEY:-}
GEMINI_MODEL=gemini-3.1-flash-lite
SMTP_URL=${SMTP:-}
EMAIL_FROM="AI Debate Arena <no-reply@${DOMAIN}>"
AI_DAILY_LIMIT=150
CONTACT_EMAIL=${CONTACT:-}
# ALERT_WEBHOOK_URL=   (Slack/Discord webhook for AI outage alerts)
# BACKUP_UPLOAD_CMD=   (e.g. rclone copy {} remote:ada-backups)
EOF
  umask 022
  chown "$DEPLOY_USER:$DEPLOY_USER" "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
fi

# ---------------------------------------------------------------- backups
say "Scheduling a daily backup at 03:15"
CRON="15 3 * * * cd $APP_DIR && COMPOSE=\"$COMPOSE\" sh scripts/backup.sh >> backups/backup.log 2>&1"
( crontab -u "$DEPLOY_USER" -l 2>/dev/null | grep -v 'scripts/backup.sh' ; echo "$CRON" ) | crontab -u "$DEPLOY_USER" -
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" "$APP_DIR/backups"

# ---------------------------------------------------------------- start
say "Building and starting the site (first build takes several minutes)"
cd "$APP_DIR"
sudo -u "$DEPLOY_USER" $COMPOSE up -d --build --wait

# ---------------------------------------------------------------- summary
HOST_KEY=$(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)
SSH_HOST=$(curl -fsS4 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
cat <<EOF

────────────────────────────────────────────────────────────────────────
 Done. The site should be live at:  https://${DOMAIN}
 (the HTTPS certificate is issued on the first visit; give it a minute)

 Make yourself an admin after registering on the site:
   cd $APP_DIR && sudo -u $DEPLOY_USER $COMPOSE exec backend npm run make-admin -- <your-username>

 Now add these GitHub secrets (repo → Settings → Secrets and variables →
 Actions → New repository secret) so every push to main redeploys:

   DEPLOY_HOST          ${SSH_HOST}
   DEPLOY_USER          ${DEPLOY_USER}
   DEPLOY_PATH          ${APP_DIR}
   DEPLOY_DOMAIN        ${DOMAIN}
   DEPLOY_KNOWN_HOSTS   ${SSH_HOST} ${HOST_KEY}
   DEPLOY_SSH_KEY       the whole private key printed below, including the
                        BEGIN and END lines. Don't share it anywhere else.
────────────────────────────────────────────────────────────────────────
EOF
cat "$KEY"
echo "────────────────────────────────────────────────────────────────────────"
