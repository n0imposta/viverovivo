@echo off
chcp 65001 >nul
title Vivero Bosque Vivo
cd /d "%~dp0"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%LOCALAPPDATA%\Microsoft\WinGet\Links"

rem ---- Node.js ----
where node >nul 2>nul
if errorlevel 1 (
  echo Instalando Node.js LTS...
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  set "PATH=%PATH%;%ProgramFiles%\nodejs"
)
where node >nul 2>nul
if errorlevel 1 (
  echo [!] No se pudo instalar Node.js. Instalalo desde https://nodejs.org y vuelve a abrir este archivo.
  pause
  exit /b 1
)

rem ---- ngrok ----
where ngrok >nul 2>nul
if errorlevel 1 (
  echo Instalando ngrok...
  winget install -e --id Ngrok.Ngrok --accept-source-agreements --accept-package-agreements
)
where ngrok >nul 2>nul
if errorlevel 1 (
  echo [!] No se pudo instalar ngrok. Instalalo desde https://ngrok.com/download y vuelve a abrir este archivo.
  pause
  exit /b 1
)
ngrok config check >nul 2>nul
if errorlevel 1 (
  echo.
  echo Configura ngrok: pega tu authtoken ^(dashboard.ngrok.com - Your Authtoken^) y presiona Enter.
  set /p "NGTOKEN=Authtoken de ngrok: "
  call ngrok config add-authtoken %%NGTOKEN%%
  set "NGTOKEN="
)

rem ---- Contrasena del panel ----
if not exist admin-clave.json (
  echo.
  echo Primera vez: crea la contrasena del panel de administracion.
  node server.js clave
  if errorlevel 1 ( pause & exit /b 1 )
)

rem ---- Servidor y tunel ----
echo.
echo Iniciando el sitio en http://localhost:8080 ...
start "Bosque Vivo - servidor (no cerrar)" cmd /k node server.js
timeout /t 2 >nul
start "Bosque Vivo - ngrok (no cerrar)" ngrok http 8080
echo Esperando la direccion publica de ngrok...
del url-publica.txt >nul 2>nul
for /l %%i in (1,1,15) do (
  if not exist url-publica.txt (
    timeout /t 2 >nul
    powershell -NoProfile -Command "try { $t=(Invoke-RestMethod http://127.0.0.1:4040/api/tunnels).tunnels | Where-Object { $_.public_url -like 'https*' } | Select-Object -First 1; if ($t) { $t.public_url | Out-File -Encoding ascii url-publica.txt } } catch {}"
  )
)
echo.
if exist url-publica.txt (
  echo ============================================
  echo  Sitio publico:
  type url-publica.txt
  echo  Panel: agrega /admin a esa direccion
  echo ============================================
) else (
  echo [!] No se obtuvo la direccion. Revisa la ventana de ngrok.
)
echo.
echo Para detener el sitio, cierra las ventanas "servidor" y "ngrok".
pause
