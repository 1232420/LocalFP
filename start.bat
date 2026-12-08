@echo off
cd /d "%~dp0"
title LocalFP - Local Anti-Detect Browser Manager
echo Starting LocalFP local manager...
start "" http://127.0.0.1:18888
node server.mjs
pause
