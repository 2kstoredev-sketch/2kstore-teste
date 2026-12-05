@echo off
rem Arraste o AFD ou o AEJ (.txt) para cima deste arquivo. Gera o .p7s ao lado do .txt.
if "%~1"=="" (
  echo Arraste o arquivo AFD ou AEJ ^(.txt^) para cima deste arquivo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0assinar-ponto.ps1" -Arquivo "%~1"
pause
