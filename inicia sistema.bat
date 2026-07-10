@echo off
title Iniciar Sistema de RH
color 0B

echo ==========================================
echo       INICIANDO O SISTEMA DE RH
echo ==========================================
echo.

cd /d C:\Sistemas\sistema-rh
call pm2 start server.js --name "rh-pantaneiro"

echo.
echo Sistema de RH iniciado com sucesso! (Rodando na porta 3001)
echo.
pause