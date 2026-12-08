@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing LabGuard, this needs internet once...
  call npm install
)
if not exist dist call npm run build
call npm start
pause
