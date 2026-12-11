@echo off
rem Longde card game: start the match server and open the game in the browser.
cd /d "%~dp0"
set NODE=node
where node >nul 2>nul || set NODE=%USERPROFILE%\node-v22.23.2-win-x64\node.exe
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:8377"
"%NODE%" server.js
pause
