@echo off
rem Starts Shoal and opens it in its own window. Close this window to stop it.
title Shoal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Shoal needs Node.js 24 or newer: https://nodejs.org & pause & exit /b 1)
node server.mjs --open
if errorlevel 1 pause
