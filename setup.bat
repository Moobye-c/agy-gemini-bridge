@echo off
chcp 65001 >nul
setlocal

echo ==================================================
echo   AGY Gemini Bridge - 一键初始化向导
echo ==================================================
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup.ps1"
set "EXIT_CODE=%errorlevel%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo [错误] 初始化未完成（退出码: %EXIT_CODE%）。请根据上方提示处理后重试。
    pause
    exit /b %EXIT_CODE%
)

echo.
pause
