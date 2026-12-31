@echo off
rem Rebuilds and restarts SafeTrip from THIS folder. Your data stays in Docker volumes.
cd /d "%~dp0.."
if not exist .env (
  echo The .env file is missing. Copy .env from your old SafeTrip folder into this folder, then run this again.
  pause
  exit /b 1
)
docker compose up -d --build --force-recreate
if errorlevel 1 (
  echo.
  echo The update FAILED. An older copy may still be running. Run "docker compose ls" to see which folder it uses.
) else (
  echo.
  echo Done. Open http://127.0.0.1:8080 and press Ctrl+Shift+R. The menu should show the new version number.
)
pause
