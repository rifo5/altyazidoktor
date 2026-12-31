@echo off
setlocal EnableExtensions
chcp 65001 >nul
title AltyaziDoktor

rem Suruklenen dosyanin adinda ve isareti varsa cmd adi oradan keser, ham komut satirini da iletiyoruz
setlocal EnableDelayedExpansion
set "ALTYAZI_KOMUT=!cmdcmdline!"
set "ALTYAZI_BAT=%~nx0"
set "ALTYAZI_CIFT="
if not "!cmdcmdline!"=="!cmdcmdline:/c=!" set "ALTYAZI_CIFT=1"
setlocal DisableDelayedExpansion

if not exist "%~dp0altyazidoktor.mjs" (
  echo.
  echo  altyazidoktor.mjs bulunamadi.
  echo  ZIP dosyasinin icinden actiysan once klasoru disari cikar, sonra bu dosyayi tekrar ac.
  echo.
  if not defined ALTYAZI_SESSIZ pause
  if defined ALTYAZI_CIFT exit 1
  exit /b 1
)
node -e "process.exit(parseInt(process.versions.node) < 20 ? 1 : 0)" >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js 20 ya da ustu bulunamadi. https://nodejs.org adresinden LTS surumunu kur,
  echo  sonra bu dosyayi tekrar ac. Baska bir sey kurman gerekmez.
  echo.
  if not defined ALTYAZI_SESSIZ pause
  if defined ALTYAZI_CIFT exit 1
  exit /b 1
)

rem Kurulacak paket yok, dogrudan acilir
node "%~dp0altyazidoktor.mjs" %ALTYAZI_EK% %*
if errorlevel 1 (
  if not defined ALTYAZI_SESSIZ pause
  if defined ALTYAZI_CIFT exit 1
  exit /b 1
)
if defined ALTYAZI_CIFT exit
