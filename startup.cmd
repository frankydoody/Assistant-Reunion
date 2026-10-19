@echo off
rem Double-cliquer ici pour vérifier, installer et démarrer l'application.
chcp 65001 >nul
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0startup.ps1" %*
