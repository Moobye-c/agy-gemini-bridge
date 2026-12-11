@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

for %%I in ("%~dp0..") do set "ROOT_DIR=%%~fI"

set "EXT_DIR=%ROOT_DIR%\extension\mcp-superassistant-lite"
set "MANIFEST_FILE=%EXT_DIR%\manifest.json"
set "PROFILE_DIR=%ROOT_DIR%\chrome-profile"

if not exist "%MANIFEST_FILE%" (
    echo [错误] 未找到扩展清单文件: "%MANIFEST_FILE%"
    echo 请确认仓库中的 extension\mcp-superassistant-lite 目录完整。
    echo.
    pause
    exit /b 1
)

if not exist "%PROFILE_DIR%" (
    mkdir "%PROFILE_DIR%"
)

set "AGY_EXT_DIR=%EXT_DIR%"
powershell.exe -NoProfile -STA -Command "Set-Clipboard -Value $env:AGY_EXT_DIR"
if errorlevel 1 (
    echo [警告] 复制路径到剪贴板失败，请手动复制下方路径：
    echo "%EXT_DIR%"
) else (
    echo [已复制] 扩展目录路径已自动复制到剪贴板：
    echo          "%EXT_DIR%"
)
echo.

set "CHROME_EXE="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    set "CHROME_EXE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    set "CHROME_EXE=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
) else if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
    set "CHROME_EXE=%LocalAppData%\Google\Chrome\Application\chrome.exe"
)

if not defined CHROME_EXE (
    echo [错误] 未在标准安装路径找到本机系统 chrome.exe，请改用内置 Chrome for Testing 方案。
    echo.
    pause
    exit /b 1
)

start "" "%CHROME_EXE%" --user-data-dir="%PROFILE_DIR%" --no-first-run --no-default-browser-check "chrome://extensions/"

echo ==================================================
echo   备用方案：使用本机系统 Chrome 手动加载极简版扩展
echo ==================================================
echo 1. 开启右上角「开发者模式」
echo 2. 点击「加载已解压的扩展程序」
echo 3. 在路径栏直接 Ctrl+V 回车选中文件夹即可
echo.
pause
endlocal
