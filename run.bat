@echo off
cd /d "%~dp0"
echo Sheba Point preview: http://localhost:8080/customer/
echo Admin preview: http://localhost:8080/admin/
py -m http.server 8080
pause
