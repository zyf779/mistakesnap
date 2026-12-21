@echo off
rem Start MistakeSnap with a local static server and open it in the browser.
rem Requires Python 3 (py or python on PATH).
setlocal
cd /d "%~dp0"

set "PORT=8080"
set "URL=http://localhost:%PORT%/"

rem If MistakeSnap is already running on the port, just open the browser.
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:%PORT%/' -UseBasicParsing -TimeoutSec 2; if ($r.Content -match 'MistakeSnap') { exit 0 } } catch {}; exit 1"
if %errorlevel%==0 (
  start "" "%URL%"
  exit /b
)

where py >nul 2>nul
if %errorlevel%==0 (
  start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 1200; Start-Process '%URL%'"
  py -3 -m http.server %PORT% --bind 127.0.0.1
  exit /b
)

where python >nul 2>nul
if %errorlevel%==0 (
  start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Milliseconds 1200; Start-Process '%URL%'"
  python -m http.server %PORT% --bind 127.0.0.1
  exit /b
)

echo Python 3 was not found.
echo Install Python 3, or use GitHub Pages / VS Code Live Server.
pause
