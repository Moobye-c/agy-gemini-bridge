#Requires -Version 5.1
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    [Console]::InputEncoding = [System.Text.Encoding]::UTF8
} catch {
    # Ignore when running in non-interactive hosts without a console handle
}

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls13
} catch {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$TemplatePath = Join-Path $RepoRoot "mcp-config.template.json"
$ConfigPath = Join-Path $RepoRoot "mcp-config.json"
$ProfileDir = Join-Path $RepoRoot "chrome-profile"
$BrowserBaseDir = Join-Path $RepoRoot "browser"
$BrowserTargetDir = Join-Path $BrowserBaseDir "chrome-win64"
$PortableChromePath = Join-Path $BrowserTargetDir "chrome.exe"
$StartBridgePath = Join-Path $RepoRoot "start-bridge.bat"
$LiteManifestPath = Join-Path $RepoRoot "extension\mcp-superassistant-lite\manifest.json"
$DefaultWorkspace = "D:\Develop\Projects"
$CftManifestUrl = "https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json"

Write-Host "[1/6] 正在检查 Node.js 环境..." -ForegroundColor Cyan
$NodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $NodeCmd) {
    Write-Host "[错误] 未检测到 Node.js。请先安装 Node.js (>= 18): https://nodejs.org/" -ForegroundColor Red
    exit 1
}

$NodeVersionRaw = (& node -v).Trim()
if ($NodeVersionRaw -match '^v?(\d+)\.') {
    $NodeMajor = [int]$Matches[1]
} else {
    Write-Host "[错误] 无法解析 Node.js 版本号: $NodeVersionRaw" -ForegroundColor Red
    exit 1
}

if ($NodeMajor -lt 18) {
    Write-Host "[错误] 当前 Node.js 版本为 $NodeVersionRaw，要求 >= 18。请升级后重试。" -ForegroundColor Red
    exit 1
}
Write-Host "      已检测到 Node.js $NodeVersionRaw ($($NodeCmd.Source))" -ForegroundColor Green

$NpmCmd = Get-Command npm -ErrorAction SilentlyContinue
if (-not $NpmCmd) {
    Write-Host "[错误] 未检测到 npm，请确认 Node.js 安装完整。" -ForegroundColor Red
    exit 1
}

Write-Host "[2/6] 正在校验内置极简版扩展..." -ForegroundColor Cyan
if (-not (Test-Path -LiteralPath $LiteManifestPath -PathType Leaf)) {
    Write-Host "[错误] 未找到内置极简版扩展清单: $LiteManifestPath" -ForegroundColor Red
    Write-Host "       请确认仓库完整克隆，或先在 extension-src 中编译输出到 extension\mcp-superassistant-lite\。" -ForegroundColor Yellow
    exit 1
}
Write-Host "      内置扩展就绪: $LiteManifestPath" -ForegroundColor Green

Write-Host "[3/6] 正在检查并准备便携版 Chrome for Testing (win64)..." -ForegroundColor Cyan
if (Test-Path -LiteralPath $PortableChromePath -PathType Leaf) {
    Write-Host "      已存在便携内核，跳过下载: $PortableChromePath" -ForegroundColor Green
} else {
    $TempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("agy-cft-" + [System.Guid]::NewGuid().ToString("N"))
    $ZipPath = Join-Path $TempRoot "chrome-win64.zip"
    $ExtractDir = Join-Path $TempRoot "extracted"
    $DownloadUrl = $null

    try {
        Write-Host "      正在获取官方 Stable 通道下载清单..." -ForegroundColor Cyan
        $Manifest = Invoke-RestMethod -Uri $CftManifestUrl -Headers @{ "User-Agent" = "agy-gemini-bridge" } -TimeoutSec 25
        $Win64Download = $Manifest.channels.Stable.downloads.chrome | Where-Object { $_.platform -eq "win64" } | Select-Object -First 1
        if (-not $Win64Download -or -not $Win64Download.url) {
            throw "未在清单中找到 Stable 通道的 win64 Chrome 下载链接。"
        }
        $DownloadUrl = $Win64Download.url
        $ChromeVersion = $Manifest.channels.Stable.version
        Write-Host "      发现 Stable $ChromeVersion ($DownloadUrl)" -ForegroundColor Cyan
        Write-Host "      正在下载 chrome-win64.zip（约 150MB，请稍候）..." -ForegroundColor Cyan

        New-Item -ItemType Directory -Force -Path $TempRoot | Out-Null
        New-Item -ItemType Directory -Force -Path $ExtractDir | Out-Null

        $OldProgress = $ProgressPreference
        $ProgressPreference = 'SilentlyContinue'
        try {
            if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
                & curl.exe -L --fail --connect-timeout 20 --retry 2 --progress-bar -o $ZipPath $DownloadUrl
                if ($LASTEXITCODE -ne 0) {
                    throw "curl.exe 下载失败，退出码: $LASTEXITCODE"
                }
            } else {
                Invoke-WebRequest -Uri $DownloadUrl -OutFile $ZipPath -Headers @{ "User-Agent" = "agy-gemini-bridge" } -TimeoutSec 300 -UseBasicParsing
            }
        } finally {
            $ProgressPreference = $OldProgress
        }

        Write-Host "      正在解压到 browser\chrome-win64\..." -ForegroundColor Cyan
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($ZipPath, $ExtractDir)

        $SourceDir = $null
        if (Test-Path -LiteralPath (Join-Path $ExtractDir "chrome.exe") -PathType Leaf) {
            $SourceDir = $ExtractDir
        } else {
            $SubDirs = @(Get-ChildItem -LiteralPath $ExtractDir -Directory)
            foreach ($Sub in $SubDirs) {
                if (Test-Path -LiteralPath (Join-Path $Sub.FullName "chrome.exe") -PathType Leaf) {
                    $SourceDir = $Sub.FullName
                    break
                }
            }
        }

        if (-not $SourceDir) {
            throw "解压后的压缩包中未找到 chrome.exe。"
        }

        New-Item -ItemType Directory -Force -Path $BrowserBaseDir | Out-Null
        if (Test-Path -LiteralPath $BrowserTargetDir) {
            Remove-Item -LiteralPath $BrowserTargetDir -Recurse -Force
        }
        Move-Item -LiteralPath $SourceDir -Destination $BrowserTargetDir -Force

        if (-not (Test-Path -LiteralPath $PortableChromePath -PathType Leaf)) {
            throw "解压后校验失败，未找到 $PortableChromePath"
        }
        Write-Host "      便携内核就绪: $PortableChromePath" -ForegroundColor Green
    } catch {
        Write-Host ""
        Write-Host "[错误] 下载便携版 Chrome for Testing 失败：$($_.Exception.Message)" -ForegroundColor Red
        Write-Host "       请检查网络连接或系统/终端代理设置（如设置 HTTPS_PROXY 环境变量后重试）。" -ForegroundColor Yellow
        if ($DownloadUrl) {
            Write-Host "       也可手动下载下方压缩包并解压，使 chrome.exe 位于 $PortableChromePath ：" -ForegroundColor Yellow
            Write-Host "       $DownloadUrl" -ForegroundColor Cyan
        } else {
            Write-Host "       也可从官方清单查找 win64 下载链接并解压至 $BrowserTargetDir ：" -ForegroundColor Yellow
            Write-Host "       $CftManifestUrl" -ForegroundColor Cyan
        }
        exit 1
    } finally {
        if (Test-Path -LiteralPath $TempRoot) {
            Remove-Item -LiteralPath $TempRoot -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

Write-Host "[4/6] 正在安装本地 npm 依赖..." -ForegroundColor Cyan
Push-Location $RepoRoot
try {
    & npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] npm install 执行失败，退出码: $LASTEXITCODE" -ForegroundColor Red
        exit 1
    }
} finally {
    Pop-Location
}
Write-Host "      本地依赖安装完成。" -ForegroundColor Green

Write-Host "[5/6] 配置允许 Gemini 读写的工作区根目录..." -ForegroundColor Cyan
if (-not (Test-Path -LiteralPath $TemplatePath -PathType Leaf)) {
    Write-Host "[错误] 未找到配置模板文件: $TemplatePath" -ForegroundColor Red
    exit 1
}

$WorkspaceDir = $null
while ($true) {
    $UserInput = Read-Host "请输入允许 Gemini 读写的工作区根目录 (直接回车默认: $DefaultWorkspace)"
    if ([string]::IsNullOrWhiteSpace($UserInput)) {
        $CandidateDir = $DefaultWorkspace
    } else {
        $CandidateDir = $UserInput.Trim().Trim('"').Trim("'")
    }

    if (Test-Path -LiteralPath $CandidateDir -PathType Container) {
        $ResolvedDir = (Resolve-Path -LiteralPath $CandidateDir).Path
        if ($ResolvedDir.Length -gt 3) {
            $ResolvedDir = $ResolvedDir.TrimEnd('\', '/')
        }
        $WorkspaceDir = $ResolvedDir
        break
    } else {
        Write-Host "[提示] 目录不存在或不是有效文件夹: $CandidateDir" -ForegroundColor Yellow
        Write-Host "       请输入一个本机已存在的有效目录路径（可将文件夹拖入终端）。" -ForegroundColor Yellow
    }
}

$EscapedWorkspace = $WorkspaceDir.Replace('\', '\\').Replace('"', '\"')
$Utf8NoBom = New-Object System.Text.UTF8Encoding $false
$TemplateContent = [System.IO.File]::ReadAllText($TemplatePath, $Utf8NoBom)
$ConfigContent = $TemplateContent.Replace("{{WORKSPACE_DIR}}", $EscapedWorkspace)

try {
    $null = $ConfigContent | ConvertFrom-Json
} catch {
    Write-Host "[错误] 生成的 mcp-config.json 不是合法 JSON: $_" -ForegroundColor Red
    exit 1
}

[System.IO.File]::WriteAllText($ConfigPath, $ConfigContent, $Utf8NoBom)
Write-Host "      已生成配置文件 (UTF-8 无 BOM): $ConfigPath" -ForegroundColor Green
Write-Host "      工作区白名单目录: $WorkspaceDir" -ForegroundColor Green

New-Item -ItemType Directory -Force -Path $ProfileDir | Out-Null
Write-Host "      独立 Chrome 配置目录已就绪: $ProfileDir" -ForegroundColor Green

Write-Host "[6/6] 正在创建桌面快捷方式 Gemini-Bridge.lnk..." -ForegroundColor Cyan
$DesktopDir = [Environment]::GetFolderPath('Desktop')
if (-not (Test-Path -LiteralPath $DesktopDir -PathType Container)) {
    Write-Host "[错误] 无法定位桌面目录: $DesktopDir" -ForegroundColor Red
    exit 1
}

$ShortcutPath = Join-Path $DesktopDir "Gemini-Bridge.lnk"
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $StartBridgePath
$Shortcut.Arguments = ""
$Shortcut.WorkingDirectory = $RepoRoot
if (Test-Path -LiteralPath $PortableChromePath -PathType Leaf) {
    $Shortcut.IconLocation = "$PortableChromePath,0"
}
$Shortcut.Description = "AGY Gemini Bridge (Local MCP Proxy + Portable Chrome)"
$Shortcut.Save()
Write-Host "      已创建桌面快捷方式: $ShortcutPath -> $StartBridgePath" -ForegroundColor Green

Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  初始化全部完成！开箱即用就绪" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
Write-Host "下一步：" -ForegroundColor Cyan
Write-Host "  直接双击桌面快捷方式 Gemini-Bridge.lnk（或根目录 start-bridge.bat）！" -ForegroundColor Yellow
Write-Host "  - 首次运行会自动弹出纯净登录窗口以防 Google 风控，登录一次即可。"
Write-Host "  - 登录完成后将自动注入极简版 MCP 扩展并连接 http://localhost:3006/sse，无需任何手动配置。"
Write-Host "  - 如需停止本地 Proxy，请运行 stop-bridge.bat；登录态过期请运行 login-google.bat。"
