@echo off
title Desligar Sistema de RH
color 0C

echo ==========================================
echo       DESLIGANDO O SISTEMA DE RH
echo ==========================================
echo.

cd /d C:\Sistemas\sistema-rh
call pm2 stop rh-pantaneiro

echo.
echo Sistema de RH desligado! Ninguem conseguira acessar ate que seja iniciado novamente.
echo.
pause