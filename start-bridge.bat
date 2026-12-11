@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

set "CONFIG_FILE=%ROOT_DIR%\mcp-config.json"
set "PROXY_ENTRY=%ROOT_DIR%\node_modules\@srbhptl39\mcp-superassistant-proxy\dist\index.js"
set "CHROME_EXE=%ROOT_DIR%\browser\chrome-win64\chrome.exe"
set "EXT_DIR=%ROOT_DIR%\extension\mcp-superassistant-lite"
set "PROFILE_DIR=%ROOT_DIR%\chrome-profile"
set "LOGIN_MARKER=%PROFILE_DIR%\.google-logged-in"
set "PROXY_PORT=3006"

if not exist "%CONFIG_FILE%" (
    echo [错误] 未找到配置文件: "%CONFIG_FILE%"
    echo 请先双击运行 setup.bat 完成初始化。
    echo.
    pause
    exit /b 1
)

if not exist "%PROXY_ENTRY%" (
    echo [错误] 未找到本地 Proxy 入口: "%PROXY_ENTRY%"
    echo 请先双击运行 setup.bat 安装本地依赖。
    echo.
    pause
    exit /b 1
)

if not exist "%CHROME_EXE%" (
    echo [错误] 未找到便携版 Chrome 内核: "%CHROME_EXE%"
    echo 请先双击运行 setup.bat 下载 Chrome for Testing 内核。
    echo.
    pause
    exit /b 1
)

if not exist "%EXT_DIR%\manifest.json" (
    echo [错误] 未找到内置极简版扩展: "%EXT_DIR%\manifest.json"
    echo 请确认仓库文件完整。
    echo.
    pause
    exit /b 1
)

if not exist "%PROFILE_DIR%" (
    mkdir "%PROFILE_DIR%"
)

set "PORT_IN_USE=0"
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /R /C:":%PROXY_PORT% .*LISTENING"') do (
    if not "%%a"=="0" set "PORT_IN_USE=1"
)

if "%PORT_IN_USE%"=="1" (
    echo [提示] 检测到 %PROXY_PORT% 端口已被占用，MCP Proxy 已在运行，跳过重复启动。
) else (
    echo [启动] 正在新窗口启动 AGY-MCP-Proxy ^(http://localhost:%PROXY_PORT%/sse^)...
    start "AGY-MCP-Proxy" /D "%ROOT_DIR%" node "%PROXY_ENTRY%" --config "%CONFIG_FILE%" --port %PROXY_PORT%
)

if not exist "%LOGIN_MARKER%" (
    echo.
    echo ==================================================
    echo   首次使用：防风控纯净 Google 登录模式
    echo ==================================================
    echo 即将弹出不含任何自动化或扩展参数的纯净浏览器窗口。
    echo 请在新弹出的浏览器窗口中登录 Google 账号并进入 Gemini 首页；
    echo 登录成功后关闭该浏览器窗口，回到此处按任意键继续。
    echo.
    start "" "%CHROME_EXE%" --user-data-dir="%PROFILE_DIR%" --no-first-run --no-default-browser-check "https://gemini.google.com"
    pause
    echo logged-in>"%LOGIN_MARKER%"
    echo [提示] 已记录登录状态，正在切换到全自动模式...
)

echo [等待] 等待 2 秒后启动独立 Gemini 窗口（自动加载极简版 MCP 扩展）...
timeout /t 2 /nobreak >nul 2>&1 || ping -n 3 127.0.0.1 >nul

start "" "%CHROME_EXE%" --test-type --user-data-dir="%PROFILE_DIR%" --disable-extensions-except="%EXT_DIR%" --load-extension="%EXT_DIR%" --remote-debugging-port=9222 --no-first-run --no-default-browser-check --app=https://gemini.google.com

echo [完成] Gemini Bridge 已启动！如需停止本地 Proxy，请运行 stop-bridge.bat。
endlocal
