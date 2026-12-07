@echo off
rem Konec Hry: start the LAN server (Windows). Needs Node.js 20+ on PATH,
rem or node.exe at .\node\node.exe. No internet needed.
setlocal
cd /d "%~dp0app"
set "NODE=node"
if exist "..\node\node.exe" set "NODE=..\node\node.exe"
where %NODE% >nul 2>nul || if not exist "%NODE%" (
  echo Node.js not found. Install Node.js 20 or newer, or put node.exe in the node folder.
  pause
  exit /b 1
)
if "%PORT%"=="" set "PORT=8020"
echo Konec Hry - Gonna cry?
echo Players open one of these in a browser:
powershell -NoProfile -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { '  http://' + $_.IPAddress + ':%PORT%' }"
echo   http://localhost:%PORT%   (this machine)
echo If other PCs can't connect, allow TCP %PORT% in Windows Firewall
echo (as admin: netsh advfirewall firewall add rule name="Konec Hry" dir=in action=allow protocol=TCP localport=%PORT% profile=any)
echo Press Ctrl+C to stop.
start "" "http://localhost:%PORT%"
"%NODE%" bin\curvytron.cjs
pause
