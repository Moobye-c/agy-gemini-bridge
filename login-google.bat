@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

set "CHROME_EXE=%ROOT_DIR%\browser\chrome-win64\chrome.exe"
set "PROFILE_DIR=%ROOT_DIR%\chrome-profile"
set "LOGIN_MARKER=%PROFILE_DIR%\.google-logged-in"

if not exist "%CHROME_EXE%" (
    echo [错误] 未找到便携版 Chrome 内核: "%CHROME_EXE%"
    echo 请先双击运行 setup.bat 完成初始化。
    echo.
    pause
    exit /b 1
)

if not exist "%PROFILE_DIR%" (
    mkdir "%PROFILE_DIR%"
)

echo ==================================================
echo   Google 账号纯净登录模式（防风控重登）
echo ==================================================
echo 注意：如果当前已打开 Gemini-Bridge 窗口，请先关闭该窗口以避免配置目录被占用。
echo 请在新弹出的浏览器窗口中登录 Google 账号并进入 Gemini 首页；
echo 登录成功后关闭该浏览器窗口，回到此处按任意键继续。
echo.

start "" "%CHROME_EXE%" --user-data-dir="%PROFILE_DIR%" --no-first-run --no-default-browser-check "https://gemini.google.com"
pause

echo logged-in>"%LOGIN_MARKER%"
echo.
echo [完成] Google 登录状态已更新，现在可以双击 start-bridge.bat 正常使用了。
pause
endlocal
