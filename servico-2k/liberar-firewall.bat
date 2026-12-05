@echo off
rem Libera a porta 3636 SOMENTE para a rede local (perfil privado/dominio). Execute como Administrador no computador servidor.
netsh advfirewall firewall add rule name="2K Service" dir=in action=allow protocol=TCP localport=3636 profile=private,domain remoteip=localsubnet
pause
