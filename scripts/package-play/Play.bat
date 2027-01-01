@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required to play this game.
  echo Install it from https://nodejs.org/ and try again.
  pause
  exit /b 1
)

if not exist "index.html" (
  echo This folder is not a packaged game. index.html is missing.
  pause
  exit /b 1
)

node play-server.mjs
if errorlevel 1 (
  echo The game server stopped with an error.
  pause
  exit /b 1
)
