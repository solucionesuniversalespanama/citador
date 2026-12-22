@echo off
cd /d "%~dp0"
echo Iniciando el Citador en http://localhost:8000
echo Para detener el servidor, presiona Ctrl+C.
py -m http.server 8000
pause
