@echo off
chcp 65001 >nul
cd /d "%~dp0"
node "noel\serve.mjs" --open
if errorlevel 1 pause
