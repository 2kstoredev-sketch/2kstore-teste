@echo off
rem Copia a pasta dados (diario de vendas, pedidos, configuracao) para dados-backup\AAAA-MM-DD_HHMM. Agende no Windows para rodar todo dia.
cd /d "%~dp0"
set D=%date:~6,4%-%date:~3,2%-%date:~0,2%_%time:~0,2%%time:~3,2%
set D=%D: =0%
xcopy /E /I /Y dados "dados-backup\%D%" >nul
echo Backup em dados-backup\%D%
