; Instalador de Cóndor Táctico 3D (Inno Setup 6). Instala por usuario, sin permisos de administrador.
#define Version "5.4.0"
[Setup]
AppId={{6E0B2C52-7B3C-4F0E-9C1D-5A40C0D0E540}
AppName=Cóndor Táctico 3D
AppVersion={#Version}
AppPublisher=Equipo Cóndor Táctico - UNAJ
VersionInfoVersion={#Version}
VersionInfoDescription=Instalador de Cóndor Táctico 3D
DefaultDirName={autopf}\CondorTactico
DefaultGroupName=Cóndor Táctico 3D
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=.
OutputBaseFilename=Setup_CondorTactico_{#Version}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\CondorTactico.exe
LicenseFile=..\LICENSE.md
CloseApplications=yes
SignTool=firma
SignedUninstaller=yes
[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"
[Tasks]
Name: "escritorio"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
[Files]
Source: "..\dist\CondorTactico\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\herramientas\MicrosoftEdgeWebview2Setup.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: FaltaWebView2
[Icons]
Name: "{group}\Cóndor Táctico 3D"; Filename: "{app}\CondorTactico.exe"
Name: "{autodesktop}\Cóndor Táctico 3D"; Filename: "{app}\CondorTactico.exe"; Tasks: escritorio
[Run]
Filename: "{tmp}\MicrosoftEdgeWebview2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Instalando Microsoft Edge WebView2..."; Check: FaltaWebView2
Filename: "{app}\CondorTactico.exe"; Description: "{cm:LaunchProgram,Cóndor Táctico 3D}"; Flags: nowait postinstall skipifsilent
[Code]
function FaltaWebView2: Boolean;
var V: String;
begin
  Result := not (
    (RegQueryStringValue(HKLM32, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) and (V <> '') and (V <> '0.0.0.0')) or
    (RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) and (V <> '') and (V <> '0.0.0.0')));
end;
