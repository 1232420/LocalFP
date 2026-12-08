@echo off
chcp 65001 >nul
cd /d "%~dp0"
set CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe

if not exist "%CSC%" (
    echo 未找到系统自带的 .NET Framework 4.0 C# 编译器: %CSC%
    pause
    exit /b 1
)

if exist "icon.ico" (
    echo 检测到 icon.ico，正在编译带自定义图标的 LocalFP.exe...
    "%CSC%" /nologo /target:winexe /optimize+ /win32icon:"icon.ico" /out:"..\LocalFP.exe" "launcher.cs"
) else (
    echo 正在编译无黑框静默启动器 LocalFP.exe...
    "%CSC%" /nologo /target:winexe /optimize+ /out:"..\LocalFP.exe" "launcher.cs"
)

if %errorlevel% equ 0 (
    echo 编译成功！已生成 ..\LocalFP.exe
) else (
    echo 编译失败，请检查错误信息。
)
pause
