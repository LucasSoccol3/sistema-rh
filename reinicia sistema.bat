@echo off
title Reiniciar Sistema de RH
color 0B

echo ==========================================
echo    REINICIANDO PARA APLICAR ALTERACOES (RH)
echo ==========================================
echo.

cd /d C:\Sistemas\sistema-rh
call pm2 restart rh-pantaneiro

echo.
echo Sistema de RH reiniciado com sucesso! As novas mudancas ja estao no ar.
echo.
pause