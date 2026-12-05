@echo off
title KPixel - servidor de contratos e backups
cd /d "%~dp0"
echo Defina KPIXEL_URL_PUBLICA com o endereco https publico, se houver (ex.: set KPIXEL_URL_PUBLICA=https://kpixel.kinfor.com.br)
node servidor.js
pause
