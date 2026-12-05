#!/usr/bin/env bash
# 2Kcloud — instalação numa VPS Ubuntu 22.04/24.04 (pode ser a mesma do 2Kclick; usa a porta interna 3700).
#   GIT_TOKEN=github_pat_xxx EMAIL=voce@kinfor.com.br DOMINIO=cloud.kinfor.com.br bash instalar-cloud.sh
# GIT_TOKEN: token só de leitura do repositório 2kStore (não fica gravado). Rodar de novo atualiza, sem apagar dados.
set -euo pipefail
REPO="github.com/2kstoredev-sketch/2kStore.git"
PASTA=/opt/2kstore
USUARIO=kinfor
DOMINIO="${DOMINIO:-}"
EMAIL="${EMAIL:-}"
passo() { printf '\n\033[1;35m== %s\033[0m\n' "$1"; }
falha() { printf '\n\033[1;31mERRO: %s\033[0m\n' "$1" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || falha "Rode como root: sudo -i e depois o comando de novo."
[[ "$EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || falha "Informe EMAIL=seu@email (vira o usuário K'INFOR da Cloud e o contato do HTTPS)."
[ -d "$PASTA/.git" ] || [ -n "${GIT_TOKEN:-}" ] || falha "Informe GIT_TOKEN=... (token só de leitura do repositório 2kStore)."

passo "1/6 Básico e Node.js 22"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q && apt-get install -y -q curl git ca-certificates nginx unattended-upgrades
if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' 2>/dev/null; then curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y -q nodejs; fi

passo "2/6 Código"
id "$USUARIO" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$USUARIO"
git config --global --add safe.directory "$PASTA" 2>/dev/null || true
if [ -d "$PASTA/.git" ]; then [ -n "${GIT_TOKEN:-}" ] && git -C "$PASTA" pull -q "https://x-access-token:${GIT_TOKEN}@${REPO}" main || echo "Sem GIT_TOKEN: mantive o código instalado."
else git clone -q "https://x-access-token:${GIT_TOKEN}@${REPO}" "$PASTA" && git -C "$PASTA" remote set-url origin "https://${REPO}"; fi
mkdir -p "$PASTA/cloud/dados/backups"; chown -R "$USUARIO:$USUARIO" "$PASTA"; chmod 750 "$PASTA/cloud/dados"

passo "3/6 Serviço 2Kcloud"
if [ -n "$DOMINIO" ]; then HTTPS=1; URL="https://$DOMINIO"; else HTTPS=0; URL="http://$(curl -fsS --max-time 8 https://api.ipify.org || hostname -I | awk '{print $1}'):8080"; fi
cat > /etc/systemd/system/2kstore-cloud.service <<EOT
[Unit]
Description=2Kcloud - matriz e filiais K'INFOR
After=network.target
[Service]
User=$USUARIO
WorkingDirectory=$PASTA
ExecStart=$(command -v node) cloud/servidor/servidor.js
Environment=PORTA=3700
Environment=BANCO=$PASTA/cloud/dados/cloud.db
Environment=HTTPS=$HTTPS
Environment=PROXY=1
Environment=NODE_NO_WARNINGS=1
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true
[Install]
WantedBy=multi-user.target
EOT
SENHA_INFO=""
[ -f "$PASTA/cloud/dados/cloud.db" ] || SENHA_INFO=$(sudo -u "$USUARIO" env BANCO="$PASTA/cloud/dados/cloud.db" NODE_NO_WARNINGS=1 node "$PASTA/cloud/servidor/admin.js" "$EMAIL")
systemctl daemon-reload; systemctl enable -q 2kstore-cloud; systemctl restart 2kstore-cloud

passo "4/6 Nginx"
if [ -n "$DOMINIO" ]; then sed "s/server_name cloud.exemplo.com.br;/server_name $DOMINIO;/" "$PASTA/cloud/deploy/nginx-cloud.conf" > /etc/nginx/sites-available/2kstore-cloud
else sed "s/listen 80;/listen 8080;/; s/server_name cloud.exemplo.com.br;/server_name _;/" "$PASTA/cloud/deploy/nginx-cloud.conf" > /etc/nginx/sites-available/2kstore-cloud; fi
ln -sf /etc/nginx/sites-available/2kstore-cloud /etc/nginx/sites-enabled/2kstore-cloud
nginx -t -q && systemctl reload nginx

passo "5/6 Firewall"
if command -v ufw >/dev/null && ufw status | grep -q active; then ufw allow 'Nginx Full' >/dev/null; [ -z "$DOMINIO" ] && ufw allow 8080/tcp >/dev/null; fi

passo "6/6 HTTPS"
if [ -n "$DOMINIO" ]; then apt-get install -y -q certbot python3-certbot-nginx; certbot --nginx -d "$DOMINIO" --non-interactive --agree-tos -m "$EMAIL" --redirect || echo "Certificado não saiu: confira se $DOMINIO aponta para esta VPS e rode certbot --nginx -d $DOMINIO"; fi
sleep 2
curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:3700/entrar && ESTADO="no ar" || ESTADO="NÃO respondeu (journalctl -u 2kstore-cloud -n 50)"
printf '\n\033[1;32m2Kcloud %s\033[0m\nEntrar: %s/entrar\n' "$ESTADO" "$URL"
[ -n "$SENHA_INFO" ] && printf '\n%s\nAnote agora: aparece só esta vez.\n' "$SENHA_INFO"
echo "Backups: $PASTA/cloud/dados/backups (todo dia às 3h, 14 dias)"
