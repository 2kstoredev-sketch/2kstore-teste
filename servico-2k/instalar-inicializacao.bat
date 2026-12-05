@echo off
rem Faz o 2K Service ligar sozinho quando o Windows iniciar (tarefa agendada, sem janela). Execute como Administrador.
cd /d "%~dp0"
set SERVICO_ESCUTA=0.0.0.0
schtasks /Create /TN "2K Service" /TR "cmd /c cd /d \"%~dp0\" && set SERVICO_ESCUTA=0.0.0.0&& node servico.js" /SC ONSTART /RU SYSTEM /RL HIGHEST /F
schtasks /Run /TN "2K Service"
echo Pronto. O token esta em %~dp0dados\token.txt
pause
