@echo off
rem 2K Service - modo SERVIDOR: aceita conexoes dos caixas da rede (todo acesso exige o token de dados\token.txt)
cd /d "%~dp0"
title 2K Service (servidor)
set SERVICO_ESCUTA=0.0.0.0
node servico.js
pause
