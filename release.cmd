@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo [1/5] Locating toolchain ...
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
if not exist "%CSC%" (
  echo [ERROR] csc.exe not found. .NET Framework 4.x is required.
  pause
  exit /b 1
)

set NODE=node
where node >nul 2>nul
if errorlevel 1 (
  set NODE=
  for /d %%D in ("%USERPROFILE%\.workbuddy-ai\binaries\node\versions\*") do (
    if exist "%%D\node.exe" set NODE=%%D\node.exe
  )
)
if "%NODE%"=="" (
  echo [ERROR] node.exe not found. Install Node.js or run this on the build machine.
  pause
  exit /b 1
)
echo       csc  = %CSC%
echo       node = %NODE%

echo [2/5] Preparing icon ...
if not exist "installer\app.ico" (
  where python >nul 2>nul
  if errorlevel 1 (
    echo [ERROR] installer\app.ico missing and python not found.
    echo         Run: python tools\make-icon.py
    pause
    exit /b 1
  )
  python tools\make-icon.py
  if errorlevel 1 (
    echo [ERROR] Icon generation failed.
    pause
    exit /b 1
  )
)

echo [3/5] Compiling installer ...
pushd installer
"%CSC%" /nologo /target:winexe /optimize+ /win32icon:app.ico /out:MarkTextToolbarSetup.exe /r:System.Windows.Forms.dll /r:System.Drawing.dll Setup.cs
set BUILDERR=%ERRORLEVEL%
popd
if not "%BUILDERR%"=="0" (
  echo [ERROR] Build failed.
  pause
  exit /b 1
)

echo [4/5] Assembling release ...
"%NODE%" tools\make-release.mjs
if errorlevel 1 (
  echo [ERROR] make-release failed.
  pause
  exit /b 1
)

echo [5/5] Done. Output is in dist\
pause
