@echo off
chcp 65001 >nul
title geoweek (port 3012)
cd /d "%~dp0"
set PORT=3012

where npm >nul 2>nul || (echo [오류] Node.js가 설치되어 있지 않습니다. https://nodejs.org & pause & exit /b 1)

netstat -ano | findstr /r /c:":3012 .*LISTENING" >nul && (
  echo [안내] 포트 3012 이 이미 사용 중입니다. 브라우저만 엽니다.
  start "" http://localhost:3012
  timeout /t 3 >nul
  exit /b 0
)

if not exist "node_modules" (
  echo [1/2] 처음 실행: 패키지 설치 중... 잠시 기다려 주세요.
  call npm install || (echo [오류] npm install 실패 & pause & exit /b 1)
)

echo.
echo  geoweek 시작
echo  접속 주소: http://localhost:3012
echo  종료하려면 이 창을 닫으세요.
echo.
start "" /b cmd /c "ping -n 7 127.0.0.1 >nul & start http://localhost:3012"
call npm run dev -- -p %PORT%
pause
