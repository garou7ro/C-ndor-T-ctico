; ==============================================================================
; Instalador oficial de Cóndor Táctico 3D (Inno Setup 6.7+)
; - Modo dual de permisos: instalación por usuario sin UAC (predeterminado) o
;   para todos los usuarios con elevación administrativa opcional.
; - Arte multi-DPI (100%, 150%, 200%) e iconos multi-resolución (16px a 256px).
; - Configuración opcional de Firewall UDP 15050, confianza de certificado X.509,
;   detección/instalación automática de WebView2 y desinstalación limpia firmada.
; ==============================================================================
#define Version "5.4.0"
#define AppName "Cóndor Táctico 3D"
#define AppPublisher "Equipo Cóndor Táctico - UNAJ (garou7ro)"
#define AppURL "https://github.com/garou7ro/C-ndor-T-ctico"
#define AppExeName "CondorTactico.exe"

[Setup]
AppId={{6E0B2C52-7B3C-4F0E-9C1D-5A40C0D0E540}
AppName={#AppName}
AppVersion={#Version}
AppVerName={#AppName} {#Version}
AppPublisher={#AppPublisher}
AppPublisherURL={#AppURL}
AppSupportURL={#AppURL}/issues
AppUpdatesURL={#AppURL}/releases
AppComments=Videojuego de combate aéreo 3D con campaña andina, hangar PBR y multijugador UDP

VersionInfoVersion={#Version}.0
VersionInfoTextVersion={#Version}
VersionInfoCompany=Equipo Cóndor Táctico - UNAJ
VersionInfoCopyright=Copyright (C) 2026 garou7ro · Universidad Nacional de Juliaca
VersionInfoDescription=Instalador oficial de {#AppName}
VersionInfoProductName={#AppName}
VersionInfoProductVersion={#Version}.0

DefaultDirName={autopf}\CondorTactico
DefaultGroupName={#AppName}

; Permisos: mínimo privilegio por defecto (compatible con /CURRENTUSER silencioso),
; permitiendo elegir "Solo para mí" o "Todos los usuarios" en modo interactivo.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog commandline

MinVersion=10.0.17763
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

OutputDir=.
OutputBaseFilename=Setup_CondorTactico_{#Version}

; Iconos y presentación visual multi-DPI Kuntur
SetupIconFile=recursos\SetupCondorTactico.ico
UninstallDisplayIcon={app}\{#AppExeName}
UninstallDisplayName={#AppName}
WizardStyle=modern
WizardSizePercent=115,115
WizardImageStretch=yes
DisableWelcomePage=no
DisableProgramGroupPage=yes
WizardImageFile=recursos\wizard_banner_100.bmp,recursos\wizard_banner_150.bmp,recursos\wizard_banner_200.bmp
WizardSmallImageFile=recursos\wizard_small_100.bmp,recursos\wizard_small_150.bmp,recursos\wizard_small_200.bmp

; Compresión máxima LZMA2 Ultra64 sólida
Compression=lzma2/ultra64
SolidCompression=yes
LZMAUseSeparateProcess=yes
LZMADictionarySize=65536

LicenseFile=..\LICENSE.md
CloseApplications=yes
CloseApplicationsFilter=*.exe,*.dll
RestartApplications=no

SignTool=firma
SignedUninstaller=yes

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[CustomMessages]
es.GrupoRedSeguridad=Permisos de red y seguridad:
es.TareaFirewallAdmin=Autorizar multijugador LAN en el Firewall de Windows (puerto UDP 15050 y aplicación)
es.TareaFirewallUAC=Autorizar multijugador LAN en el Firewall de Windows (UDP 15050 · solicitará permiso de administrador)
es.TareaCertificado=Instalar certificado digital del equipo desarrollador (UNAJ) en las entidades de confianza

[Tasks]
Name: "escritorio"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "firewall"; Description: "{cm:TareaFirewallAdmin}"; GroupDescription: "{cm:GrupoRedSeguridad}"; Check: IsAdminInstallMode
Name: "firewall_uac"; Description: "{cm:TareaFirewallUAC}"; GroupDescription: "{cm:GrupoRedSeguridad}"; Flags: unchecked; Check: not IsAdminInstallMode
Name: "certificado"; Description: "{cm:TareaCertificado}"; GroupDescription: "{cm:GrupoRedSeguridad}"; Flags: unchecked

[Dirs]
; Carpeta de perfil, base de datos SQLite y telemetría local del jugador (se conserva al actualizar)
Name: "{localappdata}\CondorTactico"; Flags: uninsneveruninstall

[InstallDelete]
; Limpieza preventiva de artefactos antiguos al actualizar sobre una versión previa
Type: files; Name: "{app}\*.pdb"
Type: files; Name: "{app}\Microsoft.Web.WebView2*.xml"

[Files]
Source: "..\dist\CondorTactico\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "CertificadoCondor.cer"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\herramientas\MicrosoftEdgeWebview2Setup.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: FaltaWebView2

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"; IconFilename: "{app}\{#AppExeName}"; Comment: "Iniciar Cóndor Táctico 3D — Combate aéreo y multijugador"
Name: "{group}\Desinstalar {#AppName}"; Filename: "{uninstallexe}"; Comment: "Desinstalar Cóndor Táctico 3D de este equipo"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"; IconFilename: "{app}\{#AppExeName}"; Comment: "Iniciar Cóndor Táctico 3D — Combate aéreo y multijugador"; Tasks: escritorio

[Run]
Filename: "{tmp}\MicrosoftEdgeWebview2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Instalando Microsoft Edge WebView2 Runtime..."; Check: FaltaWebView2
Filename: "{app}\{#AppExeName}"; WorkingDir: "{app}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent

[Code]
const
  ReglaFirewallApp = 'Cóndor Táctico 3D (Aplicación)';
  ReglaFirewallUdp = 'Cóndor Táctico 3D (Multijugador UDP 15050)';

function FaltaWebView2: Boolean;
var
  V: String;
begin
  Result := not (
    (RegQueryStringValue(HKLM32, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) and (V <> '') and (V <> '0.0.0.0')) or
    (RegQueryStringValue(HKLM64, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) and (V <> '') and (V <> '0.0.0.0')) or
    (RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) and (V <> '') and (V <> '0.0.0.0')));
end;

procedure ConfigurarFirewallAdmin(const RutaExe: String);
var
  Codigo: Integer;
  Netsh: String;
begin
  Netsh := ExpandConstant('{sys}\netsh.exe');
  Exec(Netsh, 'advfirewall firewall delete rule name="' + ReglaFirewallApp + '"', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
  Exec(Netsh, 'advfirewall firewall delete rule name="' + ReglaFirewallUdp + '"', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
  Exec(Netsh, 'advfirewall firewall add rule name="' + ReglaFirewallApp + '" dir=in action=allow program="' + RutaExe + '" enable=yes profile=private,domain', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
  Exec(Netsh, 'advfirewall firewall add rule name="' + ReglaFirewallUdp + '" dir=in action=allow protocol=UDP localport=15050 enable=yes profile=private,domain', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
end;

procedure ConfigurarFirewallElevadoUAC(const RutaExe: String);
var
  Codigo: Integer;
  CmdArgs: String;
begin
  CmdArgs :=
    '/c netsh advfirewall firewall delete rule name="' + ReglaFirewallApp + '" >nul 2>&1 & ' +
    'netsh advfirewall firewall delete rule name="' + ReglaFirewallUdp + '" >nul 2>&1 & ' +
    'netsh advfirewall firewall add rule name="' + ReglaFirewallApp + '" dir=in action=allow program="' + RutaExe + '" enable=yes profile=private,domain & ' +
    'netsh advfirewall firewall add rule name="' + ReglaFirewallUdp + '" dir=in action=allow protocol=UDP localport=15050 enable=yes profile=private,domain';
  ShellExec('runas', ExpandConstant('{sys}\cmd.exe'), CmdArgs, '', SW_HIDE, ewWaitUntilTerminated, Codigo);
end;

procedure InstalarCertificadoConfianza(const RutaCer: String);
var
  Codigo: Integer;
  CertUtil: String;
begin
  CertUtil := ExpandConstant('{sys}\certutil.exe');
  if IsAdminInstallMode then
    Exec(CertUtil, '-f -addstore Root "' + RutaCer + '"', '', SW_HIDE, ewWaitUntilTerminated, Codigo)
  else
    Exec(CertUtil, '-user -f -addstore Root "' + RutaCer + '"', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  RutaExe, RutaCer: String;
begin
  if CurStep = ssPostInstall then
  begin
    RutaExe := ExpandConstant('{app}\{#AppExeName}');
    RutaCer := ExpandConstant('{app}\CertificadoCondor.cer');

    if IsAdminInstallMode and WizardIsTaskSelected('firewall') then
      ConfigurarFirewallAdmin(RutaExe)
    else if (not IsAdminInstallMode) and (not WizardSilent) and WizardIsTaskSelected('firewall_uac') then
      ConfigurarFirewallElevadoUAC(RutaExe);

    if (not WizardSilent) and WizardIsTaskSelected('certificado') and FileExists(RutaCer) then
      InstalarCertificadoConfianza(RutaCer);
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Codigo: Integer;
  Netsh, DatosDir: String;
begin
  if CurUninstallStep = usPostUninstall then
  begin
    if IsAdminInstallMode then
    begin
      Netsh := ExpandConstant('{sys}\netsh.exe');
      Exec(Netsh, 'advfirewall firewall delete rule name="' + ReglaFirewallApp + '"', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
      Exec(Netsh, 'advfirewall firewall delete rule name="' + ReglaFirewallUdp + '"', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
    end;

    DatosDir := ExpandConstant('{localappdata}\CondorTactico');
    if (not UninstallSilent) and DirExists(DatosDir) then
    begin
      if MsgBox('¿Deseas eliminar también tus partidas guardadas, cuentas locales y configuraciones de Cóndor Táctico 3D?' + #13#10 + #13#10 +
                'Ubicación: ' + DatosDir, mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
      begin
        DelTree(DatosDir, True, True, True);
      end;
    end;
  end;
end;
