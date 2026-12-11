@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

set "PROXY_PORT=3006"
set "FOUND=0"
set "LAST_PID="

for /f "tokens=5" %%a in ('netstat -ano ^| findstr /R /C:":%PROXY_PORT% .*LISTENING"') do (
    set "PID=%%a"
    if not "!PID!"=="0" (
        if not "!PID!"=="!LAST_PID!" (
            set "FOUND=1"
            set "LAST_PID=!PID!"
            echo [停止] 正在关闭监听 %PROXY_PORT% 端口的 Proxy 进程 ^(PID: !PID!^)...
            taskkill /F /T /PID !PID! >nul 2>&1
            if errorlevel 1 (
                echo [警告] 关闭 PID !PID! 失败，可能需要管理员权限或进程已退出。
            ) else (
                echo [成功] 已终止 PID !PID! 及其子进程。
            )
        )
    )
)

if "%FOUND%"=="0" (
    echo [提示] 当前没有进程正在监听 %PROXY_PORT% 端口。
    endlocal
    exit /b 0
)

timeout /t 1 /nobreak >nul 2>&1 || ping -n 2 127.0.0.1 >nul
set "STILL_OPEN=0"
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /R /C:":%PROXY_PORT% .*LISTENING"') do (
    if not "%%a"=="0" set "STILL_OPEN=1"
)

if "%STILL_OPEN%"=="1" (
    echo [警告] %PROXY_PORT% 端口似乎仍被占用，请检查是否仍有残留进程。
    endlocal
    exit /b 1
) else (
    echo [完成] %PROXY_PORT% 端口已干净释放。
)

endlocal
