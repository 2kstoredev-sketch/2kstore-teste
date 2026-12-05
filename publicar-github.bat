@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title Publicar o 2kStore no GitHub
echo.
echo === Publicar o 2kStore no GitHub ===
echo.
where git >nul 2>nul
if errorlevel 1 ( echo Instale o Git primeiro: https://git-scm.com/download/win & pause & exit /b 1 )
if not exist ".git" ( echo Esta pasta nao e um repositorio Git. Rode este arquivo dentro da pasta 2kStore. & pause & exit /b 1 )

rem Autoria sempre em nome de Gleison Forte (so neste repositorio)
git config user.name "Gleison Forte"
git config user.email "gleison@kinfor.com.br"
git branch -M main >nul 2>nul

rem ---- 1) Guarda o que mudou ----
git add -A
git diff --cached --quiet
if errorlevel 1 (
  set "MSG="
  set /p "MSG=Descreva a mudanca (Enter para usar a data): "
  if "!MSG!"=="" set "MSG=Atualizacao %date% %time:~0,5%"
  git commit -q -m "!MSG!"
  if errorlevel 1 ( echo Nao consegui guardar as mudancas. & pause & exit /b 1 )
  echo Mudancas guardadas.
) else (
  echo Nada novo para guardar.
)

rem ---- 2) Ja existe repositorio no GitHub? Entao so envia ----
git remote get-url origin >nul 2>nul
if not errorlevel 1 (
  echo Enviando para o GitHub...
  git push -u origin main
  if errorlevel 1 ( echo. & echo Falhou. O Git abre uma janela para entrar na sua conta GitHub; confira o login e tente de novo. & pause & exit /b 1 )
  echo. & echo Pronto! Tudo enviado.
  pause & exit /b 0
)

rem ---- 3) Primeira vez: cria o repositorio privado e envia ----
echo Primeira vez: vamos criar o repositorio no GitHub.
set "USUARIO="
set /p "USUARIO=Seu usuario do GitHub: "
set "REPO=2kStore"
set /p "REPO=Nome do repositorio [2kStore]: "
if "!REPO!"=="" set "REPO=2kStore"

where gh >nul 2>nul
if not errorlevel 1 (
  gh auth status >nul 2>nul
  if not errorlevel 1 (
    gh repo create "!USUARIO!/!REPO!" --private --source=. --remote=origin --push
    if not errorlevel 1 ( echo. & echo Pronto! Repositorio criado e enviado. & pause & exit /b 0 )
  )
)

echo.
echo Cole um token de acesso pessoal do GitHub com permissao "repo".
echo Para criar: GitHub ^> Settings ^> Developer settings ^> Personal access tokens ^> Generate new token
set "TOKEN="
set /p "TOKEN=Token (comeca com ghp_ ou github_pat_): "
if "!TOKEN!"=="" ( echo Sem token nao da para criar o repositorio. & pause & exit /b 1 )

set "RESP=%TEMP%\kinfor-github.json"
for /f %%C in ('curl -s -o "!RESP!" -w "%%{http_code}" -X POST -H "Authorization: Bearer !TOKEN!" -H "Accept: application/vnd.github+json" https://api.github.com/user/repos -d "{\"name\":\"!REPO!\",\"private\":true}"') do set "COD=%%C"
if "!COD!"=="201" ( echo Repositorio criado. ) else if "!COD!"=="422" ( echo O repositorio ja existe; vou enviar para ele. ) else (
  echo Nao consegui criar o repositorio. Codigo: !COD!
  echo 401 = token invalido ou sem permissao ^| 403 = sem acesso ^| 000 = sem internet
  type "!RESP!" 2>nul
  del "!RESP!" 2>nul
  pause & exit /b 1
)
del "!RESP!" 2>nul

git remote add origin "https://github.com/!USUARIO!/!REPO!.git"
git push -u "https://!USUARIO!:!TOKEN!@github.com/!USUARIO!/!REPO!.git" main
if errorlevel 1 ( echo Falhou o envio. Confira usuario, nome e permissao do token. & git remote remove origin & pause & exit /b 1 )
git fetch origin main >nul 2>nul
git branch --set-upstream-to=origin/main main >nul 2>nul
echo.
echo Pronto! Repositorio criado e enviado: https://github.com/!USUARIO!/!REPO!
echo Nas proximas vezes, e so rodar este arquivo de novo.
pause
