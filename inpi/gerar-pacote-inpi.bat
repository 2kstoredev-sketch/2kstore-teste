@echo off
rem Gera o pacote do codigo-fonte e o resumo (hash) para o registro no INPI.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0gerar-pacote-inpi.ps1"
pause
