@echo off
chcp 65001 >nul
rem 新電腦第一次使用：下載桌面版需要的 Electron（需要先安裝 Node.js）
cd /d "%~dp0desktop"
where npm >nul 2>nul || (echo 找不到 npm，請先安裝 Node.js：https://nodejs.org & pause & exit /b 1)
call npm install
if errorlevel 1 (echo 安裝失敗 & pause & exit /b 1)
echo.
echo 完成！之後雙擊「龍德幻境.vbs」即可。
pause
