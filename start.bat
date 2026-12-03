@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto missing
set EASY_LOCAL_AI_OPEN=1
node server\index.js
if errorlevel 1 pause
exit /b %errorlevel%

:missing
echo.
echo Falta o Node.js neste computador.
echo Node.js is missing on this computer.
echo.
echo A pagina oficial vai abrir. Instale e clique neste arquivo de novo.
echo The official page will open. Install it, then double-click this file again.
echo.
start "" https://nodejs.org/
pause
exit /b 1
