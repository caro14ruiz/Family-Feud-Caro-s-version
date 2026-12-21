@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Falta instalar Node.js. Descargalo en https://nodejs.org y vuelve a abrir este archivo.
  pause
  exit /b
)
node servidor.js
pause
