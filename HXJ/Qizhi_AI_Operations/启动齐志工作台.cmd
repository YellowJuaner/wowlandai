@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\express\package.json" (
  call npm ci --omit=dev || goto failure
)
if not exist "frontend\dist\index.html" (
  call npm --prefix frontend ci || goto failure
  call npm run build || goto failure
)
node backend\src\local.mjs
if errorlevel 1 goto failure
exit /b 0
:failure
echo Check Node.js 24, npm and the ports above. See README.md.
pause
exit /b 1
