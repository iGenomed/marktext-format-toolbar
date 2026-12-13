@echo off
setlocal
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
if not exist "%CSC%" (
  echo [ERROR] csc.exe not found. .NET Framework 4.x is required.
  pause
  exit /b 1
)
"%CSC%" /nologo /target:winexe /optimize+ /win32icon:app.ico /out:MarkTextToolbarSetup.exe /r:System.Windows.Forms.dll /r:System.Drawing.dll Setup.cs
if errorlevel 1 (
  echo [ERROR] Build failed.
  pause
  exit /b 1
)
echo [OK] installer\MarkTextToolbarSetup.exe
pause
