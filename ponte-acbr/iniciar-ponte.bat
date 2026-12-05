@echo off
title Ponte 2kStore - ACBrMonitor
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js 16 ou mais novo em nodejs.org e abra de novo. & pause & exit /b 1)
node ponte.js
pause
