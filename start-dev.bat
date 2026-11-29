@echo off
chcp 65001 >nul
setlocal
title AlgoLab 开发服务器
cd /d "%~dp0"

set "PORT=3200"
set "URL=http://127.0.0.1:%PORT%/"

echo ============================================================
echo   AlgoLab 算法动态可视化 · 一键启动开发服务器
echo ============================================================
echo.

rem ---------- 1. 检查 Node.js ----------
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js。
  echo        请先安装 LTS 版本：https://nodejs.org/
  echo.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo [1/3] Node.js %%v 已就绪

rem ---------- 2. 检查依赖 ----------
if not exist "node_modules\" (
  echo [2/3] 首次运行，正在安装依赖，请稍候...
  if exist "package-lock.json" (
    call npm ci
  ) else (
    call npm install
  )
  if errorlevel 1 (
    echo.
    echo [错误] 依赖安装失败，请检查网络或代理后重试。
    pause
    exit /b 1
  )
) else (
  echo [2/3] 依赖已就绪
)

rem ---------- 3. 端口占用检查 ----------
netstat -ano | findstr /r /c:":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo [提示] 端口 %PORT% 已被占用，服务器可能已经在运行。
  echo        将直接打开现有页面；如需重启，请先关闭占用该端口的进程。
  start "" "%URL%"
  ping -n 4 127.0.0.1 >nul
  exit /b 0
)

rem ---------- 4. 启动服务器 ----------
echo [3/3] 正在启动 Vite 开发服务器...
echo.
echo   地址：%URL%
echo   停止：关闭本窗口，或按 Ctrl+C
echo.
rem 延迟约 5 秒等 Vite 就绪后再开浏览器，避免看到连接失败页
start "" /min cmd /c "ping -n 6 127.0.0.1 >nul & start %URL%"
call npm run dev

echo.
echo 服务器已停止。
pause
