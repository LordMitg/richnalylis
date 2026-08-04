@echo off
setlocal EnableExtensions

rem ===========================================================================
rem  RICHNALYSIS QUANT TERMINAL - INICIALIZADOR PARA WINDOWS
rem
rem  Duplo clique neste arquivo sobe o terminal completo em http://localhost:3000
rem
rem  O terminal e AUTOSSUFICIENTE: os dados (mercados, sinais, posicoes, risco)
rem  vem das rotas /api/v1 do proprio Next.js. O backend Python em .\backend e
rem  opcional e NAO precisa estar rodando para o terminal funcionar.
rem
rem  Tudo fica no seu PC: o cofre criptografado e o estado de trading sao
rem  gravados na pasta .data (ignorada pelo git).
rem ===========================================================================

title Richnalysis Quant Terminal

rem Roda sempre a partir da pasta do .bat, mesmo se aberto de outro diretorio.
cd /d "%~dp0"

set "PORT=3000"
set "APP_URL=http://localhost:%PORT%"

echo.
echo  ==========================================================
echo   RICHNALYSIS - QUANT TERMINAL
echo  ==========================================================
echo.

rem ---------------------------------------------------------------------------
rem  1) Node.js
rem ---------------------------------------------------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo  [X] Node.js nao encontrado.
  echo.
  echo      Instale a versao LTS em https://nodejs.org/
  echo      Depois de instalar, FECHE e abra este .bat novamente
  echo      (o PATH so atualiza em um terminal novo^).
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do set "NODE_VERSION=%%v"
echo  [ok] Node.js %NODE_VERSION%

rem ---------------------------------------------------------------------------
rem  2) pnpm (gerenciador usado pelo projeto)
rem
rem  O pnpm-lock.yaml deste repo e do pnpm. Instalar com npm geraria uma arvore
rem  de dependencias diferente da testada, entao o pnpm e ativado via corepack
rem  (ja vem com o Node) e, se isso falhar, instalado globalmente pelo npm.
rem ---------------------------------------------------------------------------
set "PNPM_CMD=pnpm"

where pnpm >nul 2>nul
if errorlevel 1 (
  echo  [..] pnpm nao encontrado. Ativando via corepack...
  call corepack enable >nul 2>nul
  call corepack prepare pnpm@latest --activate >nul 2>nul

  where pnpm >nul 2>nul
  if errorlevel 1 (
    echo  [..] corepack indisponivel. Instalando pnpm com npm...
    call npm install -g pnpm >nul 2>nul

    where pnpm >nul 2>nul
    if errorlevel 1 (
      echo  [X] Nao foi possivel instalar o pnpm automaticamente.
      echo      Rode manualmente:  npm install -g pnpm
      echo.
      pause
      exit /b 1
    )
  )
)

for /f "delims=" %%v in ('pnpm -v') do set "PNPM_VERSION=%%v"
echo  [ok] pnpm %PNPM_VERSION%

rem ---------------------------------------------------------------------------
rem  3) Dependencias
rem
rem  Instala quando node_modules nao existe OU quando o lockfile mudou depois da
rem  ultima instalacao (o marcador .data\.deps-stamp guarda a data do lock).
rem ---------------------------------------------------------------------------
set "NEEDS_INSTALL="

if not exist "node_modules" set "NEEDS_INSTALL=1"
if not exist ".data\.deps-stamp" set "NEEDS_INSTALL=1"

if not defined NEEDS_INSTALL (
  rem XCOPY /L /D compara datas: se o lock e mais novo que o marcador, reinstala.
  for /f %%c in ('xcopy /L /D /Y "pnpm-lock.yaml" ".data\.deps-stamp" 2^>nul ^| find /c "pnpm-lock.yaml"') do (
    if not "%%c"=="0" set "NEEDS_INSTALL=1"
  )
)

if defined NEEDS_INSTALL (
  echo  [..] Instalando dependencias (pode levar alguns minutos na primeira vez^)...
  echo.
  call pnpm install
  if errorlevel 1 (
    echo.
    echo  [X] A instalacao das dependencias falhou.
    echo      Verifique sua conexao e rode novamente.
    echo.
    pause
    exit /b 1
  )

  if not exist ".data" mkdir ".data"
  copy /y "pnpm-lock.yaml" ".data\.deps-stamp" >nul
  echo.
  echo  [ok] Dependencias instaladas
) else (
  echo  [ok] Dependencias em dia
)

rem ---------------------------------------------------------------------------
rem  4) Porta ocupada
rem
rem  Sem este aviso o Next sobe sozinho na 3001 e o navegador abre na 3000
rem  errada, mostrando o terminal antigo (ou uma pagina em branco^).
rem ---------------------------------------------------------------------------
netstat -ano | findstr /r /c:"LISTENING" | findstr /c:":%PORT% " >nul 2>nul
if not errorlevel 1 (
  echo.
  echo  [!] A porta %PORT% ja esta em uso.
  echo      Provavelmente o terminal ja esta aberto em %APP_URL%
  echo      Feche a outra janela antes de continuar, ou o Next vai usar outra porta.
  echo.
  pause
)

rem ---------------------------------------------------------------------------
rem  5) Estado do cofre
rem ---------------------------------------------------------------------------
echo.
if exist ".data\vault.json" (
  echo  [i] Cofre encontrado. Voce vai cair na tela de login.
  echo      Perdeu a senha E o codigo de recuperacao? Use o botao
  echo      "Apagar cofre e comecar do zero" na propria tela de login.
) else (
  echo  [i] Nenhum cofre encontrado. Voce vai cair na tela de configuracao
  echo      inicial para criar a senha mestra.
)

rem ---------------------------------------------------------------------------
rem  6) Sobe o servidor e abre o navegador
rem
rem  O navegador abre em paralelo, com um atraso: se abrisse antes do Next
rem  compilar, a primeira carga daria "conexao recusada".
rem ---------------------------------------------------------------------------
echo.
echo  ==========================================================
echo   Terminal:  %APP_URL%
echo   Parar:     feche esta janela ou pressione Ctrl+C
echo  ==========================================================
echo.
echo  [..] Subindo o servidor...
echo.

start "" /b cmd /c "timeout /t 8 /nobreak >nul & start "" %APP_URL%"

call pnpm dev --port %PORT%

set "EXIT_CODE=%ERRORLEVEL%"

echo.
if not "%EXIT_CODE%"=="0" (
  echo  [X] O servidor encerrou com erro (codigo %EXIT_CODE%^).
  echo      Leia as mensagens acima para saber o motivo.
) else (
  echo  [i] Servidor encerrado.
)
echo.
pause

endlocal
exit /b %EXIT_CODE%
