@echo off
powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort 18888 -State Listen -ErrorAction SilentlyContinue; if ($c) { Stop-Process -Id $c.OwningProcess -Force; Write-Host 'LocalFP stopped.' } else { Write-Host 'LocalFP is not running.' }"
timeout /t 2 >nul
