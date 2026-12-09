@echo off
setlocal
pushd "%~dp0" || exit /b 1
node tools\split-card-catalog.cjs
set "exportStatus=%errorlevel%"
popd
pause
exit /b %exportStatus%
