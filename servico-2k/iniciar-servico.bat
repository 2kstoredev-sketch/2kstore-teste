@echo off
rem 2K Service - modo caixa isolado (so esta maquina). Para o servidor da rede de caixas use iniciar-servidor.bat
cd /d "%~dp0"
title 2K Service
node servico.js
pause
