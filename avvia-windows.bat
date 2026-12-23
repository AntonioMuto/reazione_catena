@echo off
chcp 65001 >nul
title Reazione
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Manca Node.js: scaricalo da https://nodejs.org e riprova.
  pause
  exit /b 1
)
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000/tv"
node server.js
pause
