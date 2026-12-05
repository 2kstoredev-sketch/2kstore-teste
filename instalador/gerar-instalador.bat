@echo off
rem Gera o 2kStore-Setup.exe na pasta instalador\saida. Precisa do Inno Setup 6 (gratuito): https://jrsoftware.org/isdl.php
rem Para instalar no cliente SEM internet, rode antes: powershell -ExecutionPolicy Bypass -File scripts\baixar-terceiros.ps1
cd /d "%~dp0"
set ISCC=
for %%P in ("%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" "%ProgramFiles%\Inno Setup 6\ISCC.exe" "%LocalAppData%\Programs\Inno Setup 6\ISCC.exe") do if exist %%P set ISCC=%%P
if not defined ISCC (
  echo Inno Setup 6 nao encontrado. Instale em https://jrsoftware.org/isdl.php e rode de novo.
  pause & exit /b 1
)
%ISCC% 2kStore.iss
if errorlevel 1 ( echo Falhou. Veja as mensagens acima. & pause & exit /b 1 )
echo.
echo Pronto: instalador\saida\
explorer saida
pause
