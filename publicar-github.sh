#!/usr/bin/env bash
# Publica o 2kStore no GitHub. Primeira vez: cria o repositório privado. Depois: guarda as mudanças e envia.
set -u
cd "$(dirname "$0")"
command -v git >/dev/null || { echo "Instale o Git primeiro."; exit 1; }
[ -d .git ] || { echo "Rode este arquivo dentro da pasta 2kStore (repositório Git)."; exit 1; }
git config user.name "Gleison Forte"; git config user.email "gleison@kinfor.com.br"; git branch -M main 2>/dev/null

git add -A
if ! git diff --cached --quiet; then
  read -r -p "Descreva a mudança (Enter para usar a data): " MSG
  [ -z "$MSG" ] && MSG="Atualização $(date '+%d/%m/%Y %H:%M')"
  git commit -q -m "$MSG" || { echo "Não consegui guardar as mudanças."; exit 1; }
  echo "Mudanças guardadas."
else
  echo "Nada novo para guardar."
fi

if git remote get-url origin >/dev/null 2>&1; then
  git push -u origin main && echo "Pronto! Tudo enviado." || { echo "Falhou o envio. Confira o login no GitHub."; exit 1; }
  exit 0
fi

read -r -p "Seu usuário do GitHub: " USUARIO
read -r -p "Nome do repositório [2kStore]: " REPO; REPO=${REPO:-2kStore}
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  gh repo create "$USUARIO/$REPO" --private --source=. --remote=origin --push && { echo "Pronto! Repositório criado e enviado."; exit 0; }
fi
echo "Cole um token de acesso pessoal do GitHub com permissão \"repo\" (Settings > Developer settings > Personal access tokens)."
read -r -s -p "Token: " TOKEN; echo
[ -z "$TOKEN" ] && { echo "Sem token não dá para criar o repositório."; exit 1; }
COD=$(curl -s -o /tmp/kinfor-gh.json -w '%{http_code}' -X POST -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" https://api.github.com/user/repos -d "{\"name\":\"$REPO\",\"private\":true}")
case "$COD" in
  201) echo "Repositório criado.";;
  422) echo "O repositório já existe; vou enviar para ele.";;
  *) echo "Não consegui criar o repositório (código $COD). 401 = token inválido; 000 = sem internet."; cat /tmp/kinfor-gh.json 2>/dev/null; rm -f /tmp/kinfor-gh.json; exit 1;;
esac
rm -f /tmp/kinfor-gh.json
git remote add origin "https://github.com/$USUARIO/$REPO.git"
if git push -u "https://$USUARIO:$TOKEN@github.com/$USUARIO/$REPO.git" main; then
  git fetch origin main >/dev/null 2>&1; git branch --set-upstream-to=origin/main main >/dev/null 2>&1
  echo "Pronto! https://github.com/$USUARIO/$REPO"
else
  git remote remove origin; echo "Falhou o envio. Confira usuário, nome e permissão do token."; exit 1
fi
