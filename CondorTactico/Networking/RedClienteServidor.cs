// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO 3D
// AUTOR: garou7ro
// VERSION: 5.3.0
// ==============================================================================

using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;

namespace CondorTactico
{
    /// <summary>
    /// Modos de operación de la Arquitectura Cliente-Servidor para "Juego de Aeronaves Online".
    /// </summary>
    public enum ModoRedJuego
    {
        Local_Combate_IA = 0,
        Servidor_Host_Online = 1,
        Cliente_Remoto_Online = 2
    }

    /// <summary>
    /// Información de una sala multijugador detectada en la red local (LAN) mediante UDP Broadcast.
    /// </summary>
    public sealed class SalaMultijugadorDetectada
    {
        public string CodigoSala { get; set; } = "";
        public string NombreSala { get; set; } = "";
        public string NombreHost { get; set; } = "";
        public string DireccionIp { get; set; } = "";
        public int Puerto { get; set; }
        public ModalidadPartida Modalidad { get; set; } = ModalidadPartida.Multijugador_1v1;
        public int JugadoresConectados { get; set; } = 1;
        public int MaxJugadores { get; set; } = 2;
        public bool RequierePassword { get; set; } = false;
        public string Password { get; set; } = "";
        public int VersionProtocolo { get; set; }
        public DateTime UltimoAnuncio { get; set; } = DateTime.Now;
    }

    /// <summary>
    /// Codificador determinista de Códigos de Invitación para unión rápida en LAN o Internet.
    /// Codifica IP IPv4 + Puerto + Modalidad en un token compacto verificable (ej. CT-7F000001-3ACA-3).
    /// </summary>
    public static class CodificadorSalaTactica
    {
        public static string GenerarCodigoInvitacion(string ip, int puerto, ModalidadPartida modalidad)
        {
            if (!IPAddress.TryParse(ip, out IPAddress? addr))
            {
                addr = IPAddress.Loopback;
            }
            byte[] b = addr.GetAddressBytes();
            if (b.Length != 4) b = new byte[] { 127, 0, 0, 1 };

            string hexIp = $"{b[0]:X2}{b[1]:X2}{b[2]:X2}{b[3]:X2}";
            string hexPort = $"{Math.Clamp(puerto, 1024, 65535):X4}";
            int mod = (int)modalidad;
            return $"CT-{hexIp}-{hexPort}-{mod}";
        }

        public static bool IntentarDecodificarCodigo(string codigo, out string ip, out int puerto, out ModalidadPartida modalidad)
        {
            ip = "127.0.0.1";
            puerto = 15050;
            modalidad = ModalidadPartida.Multijugador_1v1;

            if (string.IsNullOrWhiteSpace(codigo)) return false;
            string limpio = codigo.Trim().ToUpperInvariant();
            string[] partes = limpio.Split('-');
            if (partes.Length < 3 || partes[0] != "CT") return false;

            try
            {
                string hexIp = partes[1];
                if (hexIp.Length != 8) return false;
                byte b0 = Convert.ToByte(hexIp.Substring(0, 2), 16);
                byte b1 = Convert.ToByte(hexIp.Substring(2, 2), 16);
                byte b2 = Convert.ToByte(hexIp.Substring(4, 2), 16);
                byte b3 = Convert.ToByte(hexIp.Substring(6, 2), 16);
                ip = $"{b0}.{b1}.{b2}.{b3}";

                puerto = Convert.ToInt32(partes[2], 16);
                if (partes.Length >= 4 && int.TryParse(partes[3], out int m) && Enum.IsDefined(typeof(ModalidadPartida), m))
                {
                    modalidad = (ModalidadPartida)m;
                }
                return puerto >= 1024 && puerto <= 65535;
            }
            catch
            {
                return false;
            }
        }

        public static string ObtenerIpLocalActiva()
        {
            // 1) La IP de la interfaz por la que Windows enruta hacia fuera (no envía ningún paquete).
            //    Evita elegir adaptadores virtuales (VirtualBox, Hyper-V, WSL, VPN), que darían un código inútil.
            try
            {
                using var sonda = new Socket(AddressFamily.InterNetwork, SocketType.Dgram, ProtocolType.Udp);
                sonda.Connect("8.8.8.8", 53);
                if (sonda.LocalEndPoint is IPEndPoint ep && !IPAddress.IsLoopback(ep.Address) && !EsDireccionAutoasignada(ep.Address))
                    return ep.Address.ToString();
            }
            catch { }

            // 2) Sin salida a Internet (LAN aislada): primera interfaz física con puerta de enlace
            try
            {
                string? candidata = null;
                foreach (NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (ni.OperationalStatus != OperationalStatus.Up ||
                        ni.NetworkInterfaceType == NetworkInterfaceType.Loopback ||
                        ni.NetworkInterfaceType == NetworkInterfaceType.Tunnel)
                        continue;
                    string desc = (ni.Description + " " + ni.Name).ToLowerInvariant();
                    bool virtualAdaptador = desc.Contains("virtual") || desc.Contains("hyper-v") || desc.Contains("vmware") ||
                                            desc.Contains("vbox") || desc.Contains("wsl") || desc.Contains("bluetooth") || desc.Contains("tap");
                    IPInterfaceProperties props = ni.GetIPProperties();
                    bool tienePuerta = props.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any));
                    foreach (UnicastIPAddressInformation ip in props.UnicastAddresses)
                    {
                        if (ip.Address.AddressFamily != AddressFamily.InterNetwork || EsDireccionAutoasignada(ip.Address)) continue;
                        if (tienePuerta && !virtualAdaptador) return ip.Address.ToString();
                        candidata ??= virtualAdaptador ? null : ip.Address.ToString();
                    }
                }
                if (candidata != null) return candidata;
            }
            catch { }
            return "127.0.0.1";
        }

        private static bool EsDireccionAutoasignada(IPAddress ip)
        {
            byte[] b = ip.GetAddressBytes();
            return b.Length == 4 && b[0] == 169 && b[1] == 254;
        }
    }

    // Extensión cosmética opcional de v2: no añade bytes a STATE/FIRE.
    public static class AparienciaRed
    {
        private static readonly HashSet<string> Naves = new(StringComparer.Ordinal) { "NAVE_CONDOR_X", "NAVE_F35", "NAVE_F22", "NAVE_B2", "NAVE_HALCON", "NAVE_VIBORA", "NAVE_TITAN", "NAVE_VALKIRIA", "NAVE_F15EX", "NAVE_F16V", "NAVE_FA18E", "NAVE_RAFALE", "NAVE_TYPHOON", "NAVE_GRIPEN_E", "NAVE_SU57", "NAVE_J20" };
        private static readonly HashSet<string> Esquemas = new(StringComparer.Ordinal) { "ESQUEMA_LISO", "ESQUEMA_VECTOR", "ESQUEMA_CAMUFLAJE", "ESQUEMA_CIRCUITO", "ESQUEMA_AURORA" };
        private static readonly HashSet<string> Stickers = new(StringComparer.Ordinal) { "STICKER_NINGUNO", "STICKER_CONDOR", "STICKER_RAYO", "STICKER_INTI", "STICKER_ORBITA", "STICKER_GARRA" };
        public static bool NaveValida(string? nave) => nave != null && Naves.Contains(nave);
        public static bool IntentarNormalizar(string? contenido, out string canonico)
        {
            canonico = "";
            if (string.IsNullOrWhiteSpace(contenido) || Encoding.UTF8.GetByteCount(contenido) > 512) return false;
            try
            {
                using var doc = JsonDocument.Parse(contenido, new JsonDocumentOptions { MaxDepth = 4 });
                var e = doc.RootElement;
                if (e.ValueKind != JsonValueKind.Object) return false;
                var vistas = new HashSet<string>(StringComparer.Ordinal);
                foreach (var campo in e.EnumerateObject())
                    if (campo.Name is not ("esquema" or "sticker" or "texto") || campo.Value.ValueKind != JsonValueKind.String || !vistas.Add(campo.Name)) return false;
                string esquema = e.TryGetProperty("esquema", out var es) ? es.GetString()! : "ESQUEMA_LISO";
                string sticker = e.TryGetProperty("sticker", out var st) ? st.GetString()! : "STICKER_NINGUNO";
                string texto = e.TryGetProperty("texto", out var tx) ? tx.GetString()! : "";
                if (!Esquemas.Contains(esquema) || !Stickers.Contains(sticker)) return false;
                var limpio = new StringBuilder(); bool espacio = false; int letras = 0;
                foreach (var r in texto.Normalize(NormalizationForm.FormKC).EnumerateRunes())
                {
                    if ((r.Value != 0x85 && Rune.IsWhiteSpace(r)) || r.Value == 0xfeff) { espacio = limpio.Length > 0; continue; }
                    var categoria = Rune.GetUnicodeCategory(r);
                    bool permitido = categoria is UnicodeCategory.UppercaseLetter or UnicodeCategory.LowercaseLetter or UnicodeCategory.TitlecaseLetter
                        or UnicodeCategory.ModifierLetter or UnicodeCategory.OtherLetter or UnicodeCategory.DecimalDigitNumber
                        or UnicodeCategory.LetterNumber or UnicodeCategory.OtherNumber || r.Value is '.' or '_' or '-';
                    if (!permitido) continue;
                    if (espacio && letras < 18) { limpio.Append(' '); letras++; }
                    espacio = false;
                    if (letras >= 18) break;
                    limpio.Append(r.ToString()); letras++;
                }
                canonico = JsonSerializer.Serialize(new { esquema, sticker, texto = limpio.ToString().Trim() });
                return Encoding.UTF8.GetByteCount(canonico) <= 512;
            }
            catch (JsonException) { return false; }
            catch (ArgumentException) { return false; }
        }
    }

    /// <summary>
    /// DTO (Data Transfer Object) que representa un paquete de sincronización de aeronave en red.
    /// </summary>
    public struct PaqueteRedAeronave
    {
        public int Ronda; // Derivada de la sesión autenticada, no del DTO de juego
        public bool EsHost; // Derivado del transporte autenticado; nunca del contenido de juego
        public string TipoMensaje;      // "STATE", "FIRE", "PONG", "START", "REMATCH", "DISCONNECT", "SPEC" (espectador/esperando reaparición), "SCORE"/"END" (marcador del anfitrión en el mundo 3D), "ALIVE" (latido nativo)
        public string IdAeronave;
        public string NombrePiloto;
        public TipoAeronave Modelo;
        public float X;
        public float Y;
        public float Angulo;
        public int Vida;
        public bool Acelerando;
        public bool DisparoActivo;
        public long TimestampTicks;
        public int Equipo;              // 1 = Equipo Alfa (Aliado), 2 = Equipo Bravo (Rival)
        public string NaveId;           // Avión elegido en la sala (p. ej. NAVE_F22)
        public int ColorSkin;           // Pintura elegida (RGB 0xRRGGBB)
        public bool Listo;              // Estado "listo" en la sala de espera
        public string Objetivo;         // HIT: piloto que recibe el impacto / KILL: id del enemigo derribado
        public int Dano;                // HIT: daño infligido
        public int Ping;                // Latencia ida y vuelta del emisor con el anfitrión (ms)
        // Mundo 3D abierto (v5.2): altura, orientación (cuaternión), velocidad y MMR del piloto
        public float Alt;
        public float Qx, Qy, Qz, Qw;
        public float Vel;
        public int Mmr;
        // Metadatos públicos de participación: la API verifica su consentimiento y ronda.
        // Nunca se transportan credenciales bearer de la cuenta.
        public string PlayerId, Consentimiento, RondaClasificacion;

        private static string Limpiar(string? texto, int max)
        {
            string t = (texto ?? "").Replace('|', '_').Replace('\n', ' ').Trim();
            return t.Length > max ? t.Substring(0, max) : t;
        }

        /// <summary>
        /// Función de serialización compacta en O(1) para transmisión por datagrama UDP.
        /// </summary>
        public string Serializar()
        {
            if (!MetadataValida(PlayerId, 64) || !MetadataValida(Consentimiento, 128) || !MetadataValida(RondaClasificacion, 64)) throw new ArgumentException("Metadatos de clasificación inválidos");
            if ((Objetivo?.Length ?? 0) > 4096) throw new ArgumentException("Contenido de red demasiado grande");
            if (TipoMensaje == "APPEARANCE")
            {
                if (!AparienciaRed.NaveValida(NaveId) || !AparienciaRed.IntentarNormalizar(Objetivo, out var apariencia)) throw new ArgumentException("Apariencia de red inválida");
                Objetivo = apariencia;
            }
            return string.Format(
                CultureInfo.InvariantCulture,
                "{0}|{1}|{2}|{3}|{4:F1}|{5:F1}|{6:F0}|{7}|{8}|{9}|{10}|{11}|{12}|{13}|{14}|{15}|{16}|{17}|{18:F1}|{19:F3}|{20:F3}|{21:F3}|{22:F3}|{23:F1}|{24}|{25}|{26}|{27}",
                TipoMensaje,
                Limpiar(IdAeronave, 64),
                Limpiar(NombrePiloto ?? "PILOTO", 24),
                (int)Modelo,
                X,
                Y,
                Angulo,
                Vida,
                Acelerando ? 1 : 0,
                DisparoActivo ? 1 : 0,
                TimestampTicks,
                Equipo <= 0 ? 1 : Equipo,
                Limpiar(NaveId, 24),
                ColorSkin & 0xFFFFFF,
                Listo ? 1 : 0,
                Limpiar(Objetivo, 4096),
                Math.Clamp(Dano, 0, 999),
                Math.Clamp(Ping, 0, 9999),
                Alt,
                Qx, Qy, Qz, Qw,
                Vel,
                Math.Clamp(Mmr, 0, 9999), PlayerId ?? "", Consentimiento ?? "", RondaClasificacion ?? "");
        }

        /// <summary>
        /// Función de deserialización segura desde trama UDP con validación anti-trampas básica.
        /// </summary>
        private static bool MetadataValida(string? texto, int max) => texto == null ||
            (texto.Length <= max && texto.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_' or ':' or '.'));

        private static float LeerFinito(string texto, IFormatProvider cultura)
        {
            float n = float.Parse(texto, cultura);
            if (!float.IsFinite(n)) throw new FormatException("Coordenada no finita");
            return n;
        }

        public static bool IntentarDeserializar(string trama, out PaqueteRedAeronave paquete)
        {
            paquete = default;
            if (string.IsNullOrWhiteSpace(trama) || Encoding.UTF8.GetByteCount(trama) > 8192) return false;

            string[] partes = trama.Split('|');
            if (partes.Length < 11) return false;

            try
            {
                paquete.TipoMensaje = partes[0];
                paquete.IdAeronave = partes[1];
                paquete.NombrePiloto = partes[2];
                paquete.Modelo = (TipoAeronave)Math.Clamp(int.Parse(partes[3], CultureInfo.InvariantCulture), 0, 1);
                // El mundo 3D abierto usa coordenadas negativas y lejanas (arena de ±1400)
                paquete.X = Math.Clamp(LeerFinito(partes[4], CultureInfo.InvariantCulture), -5000f, 5000f);
                paquete.Y = Math.Clamp(LeerFinito(partes[5], CultureInfo.InvariantCulture), -5000f, 5000f);
                paquete.Angulo = Math.Clamp(LeerFinito(partes[6], CultureInfo.InvariantCulture), -45f, 45f);
                paquete.Vida = Math.Clamp(int.Parse(partes[7], CultureInfo.InvariantCulture), 0, 200);
                paquete.Acelerando = partes[8] == "1";
                paquete.DisparoActivo = partes[9] == "1";
                paquete.TimestampTicks = long.Parse(partes[10], CultureInfo.InvariantCulture);
                paquete.Equipo = partes.Length >= 12 ? Math.Clamp(int.Parse(partes[11], CultureInfo.InvariantCulture), 1, 2) : 1;
                if (partes.Length >= 17)
                {
                    paquete.NaveId = partes[12];
                    paquete.ColorSkin = int.Parse(partes[13], CultureInfo.InvariantCulture) & 0xFFFFFF;
                    paquete.Listo = partes[14] == "1";
                    paquete.Objetivo = partes[15];
                    paquete.Dano = Math.Clamp(int.Parse(partes[16], CultureInfo.InvariantCulture), 0, 999);
                }
                if (partes.Length >= 18)
                {
                    paquete.Ping = Math.Clamp(int.Parse(partes[17], CultureInfo.InvariantCulture), 0, 9999);
                }
                if (partes.Length >= 25)
                {
                    paquete.Alt = Math.Clamp(LeerFinito(partes[18], CultureInfo.InvariantCulture), -500f, 5000f);
                    paquete.Qx = Math.Clamp(LeerFinito(partes[19], CultureInfo.InvariantCulture), -1f, 1f);
                    paquete.Qy = Math.Clamp(LeerFinito(partes[20], CultureInfo.InvariantCulture), -1f, 1f);
                    paquete.Qz = Math.Clamp(LeerFinito(partes[21], CultureInfo.InvariantCulture), -1f, 1f);
                    paquete.Qw = Math.Clamp(LeerFinito(partes[22], CultureInfo.InvariantCulture), -1f, 1f);
                    paquete.Vel = Math.Clamp(LeerFinito(partes[23], CultureInfo.InvariantCulture), 0f, 2000f);
                    paquete.Mmr = Math.Clamp(int.Parse(partes[24], CultureInfo.InvariantCulture), 0, 9999);
                }
                if (partes.Length >= 28)
                {
                    paquete.PlayerId = partes[25]; paquete.Consentimiento = partes[26]; paquete.RondaClasificacion = partes[27];
                    if (!MetadataValida(paquete.PlayerId, 64) || !MetadataValida(paquete.Consentimiento, 128) || !MetadataValida(paquete.RondaClasificacion, 64)) return false;
                }
                if (paquete.TipoMensaje == "APPEARANCE")
                {
                    if (!AparienciaRed.NaveValida(paquete.NaveId) || !AparienciaRed.IntentarNormalizar(paquete.Objetivo, out var apariencia)) return false;
                    paquete.Objetivo = apariencia;
                }
                return new[] { paquete.X, paquete.Y, paquete.Angulo, paquete.Alt, paquete.Qx, paquete.Qy, paquete.Qz, paquete.Qw, paquete.Vel }.All(float.IsFinite)
                    && paquete.IdAeronave.Length <= 64 && paquete.NombrePiloto.Length <= 24 && (paquete.Objetivo?.Length ?? 0) <= 4096;
            }
            catch
            {
                return false;
            }
        }
    }

    /// <summary>
    /// Gestor de Arquitectura Cliente-Servidor sobre UDP Asíncrono (Sockets no bloqueantes).
    /// Soporta autodescubrimiento LAN por Broadcast, unión por código, modos 1v1, 2v2 y Cooperativo.
    /// </summary>
    public sealed class GestorRedClienteServidor : IDisposable
    {
        public const int PuertoDescubrimientoLan = 15051;

        public ModoRedJuego ModoActual { get; private set; } = ModoRedJuego.Servidor_Host_Online;
        public ModalidadPartida ModalidadMultijugador { get; set; } = ModalidadPartida.Multijugador_1v1;
        public bool EsConexionInternet { get; set; } = false;
        public int EquipoLocal { get; set; } = 1; // 1 = Alfa, 2 = Bravo
        public string DireccionServidor { get; private set; } = "127.0.0.1";
        public int PuertoServidor { get; private set; } = 15050;
        public bool EstaActivo { get; private set; }
        public string NombreSala { get; set; } = "";
        public string PasswordSala { get; set; } = "";
        public bool RequierePassword => !string.IsNullOrWhiteSpace(PasswordSala);

        // Métricas de red para el módulo de Profiling y HUD
        public long PaquetesEnviados { get; private set; }
        public long PaquetesRecibidos { get; private set; }
        public int PaquetesPorSegundo { get; private set; }
        // Latencia ida y vuelta con el anfitrión, medida con los PONG (-1 = aún sin medir)
        public double LatenciaRttMs { get; private set; } = -1;
        public int ClientesRemotosConectados => _clientesConectados.Count;
        public string EstadoConexionTexto { get; private set; } = "SERVIDOR HOST ACTIVO (UDP :15050)";

        private UdpClient? _socketServidor;
        private UdpClient? _socketCliente;
        private UdpClient? _socketBroadcastLan;
        private CancellationTokenSource? _cts;
        private CancellationTokenSource? _ctsDescubrimiento;
        private readonly ConcurrentQueue<PaqueteRedAeronave> _colaEntrada = new ConcurrentQueue<PaqueteRedAeronave>();
        private readonly ConcurrentDictionary<string, IPEndPoint> _clientesConectados = new ConcurrentDictionary<string, IPEndPoint>();
        private readonly ConcurrentDictionary<string, DateTime> _ultimaActividadClientes = new ConcurrentDictionary<string, DateTime>();
        private readonly ConcurrentDictionary<string, SalaMultijugadorDetectada> _salasDetectadas = new ConcurrentDictionary<string, SalaMultijugadorDetectada>();
        public string IdPilotoLocal { get; set; } = "";
        private readonly Queue<string> _bitacoraEventos = new Queue<string>(16);

        private long _ultimoConteoPaquetes;
        private readonly Stopwatch _relojTasa = Stopwatch.StartNew();

        private static void ConfigurarSocketUdpSeguro(UdpClient udp)
        {
            try
            {
                const int SIO_UDP_CONNRESET = -1744830452;
                udp.Client.IOControl((IOControlCode)SIO_UDP_CONNRESET, new byte[] { 0, 0, 0, 0 }, null);
            }
            catch { }
        }

        public void IniciarArquitectura(ModoRedJuego modo, string ipServidor, int puerto)
        {
            Detener();
            ModoActual = modo; DireccionServidor = string.IsNullOrWhiteSpace(ipServidor) ? "127.0.0.1" : ipServidor.Trim();
            PuertoServidor = puerto <= 0 ? 15050 : puerto; ErrorConexion = "";
            _cts = new CancellationTokenSource(); var token = _cts.Token;
            _sesion = Guid.NewGuid().ToString("N"); _idCliente = Guid.NewGuid().ToString("N");
            try
            {
                if (modo == ModoRedJuego.Servidor_Host_Online)
                {
                    _socketServidor = new UdpClient(new IPEndPoint(IPAddress.Any, PuertoServidor)); ConfigurarSocketUdpSeguro(_socketServidor);
                    var socket = _socketServidor;
                    EstaActivo = true;
                    _tareas.Add(Task.Run(() => BucleEscuchaServidorAsync(socket, token)));
                    _tareas.Add(Task.Run(() => BucleAnuncioLanBroadcastAsync(token)));
                }
                else
                {
                    _socketCliente = new UdpClient(new IPEndPoint(IPAddress.Any, 0)); ConfigurarSocketUdpSeguro(_socketCliente);
                    var socket = _socketCliente;
                    EstaActivo = true;
                    if (modo == ModoRedJuego.Cliente_Remoto_Online) _tareas.Add(Task.Run(() => BucleEscuchaClienteAsync(socket, token)));
                }
                _tareas.Add(Task.Run(() => MantenerProtocolo(token)));
                EstadoConexionTexto = modo == ModoRedJuego.Servidor_Host_Online ? $"HOST UDP :{PuertoServidor}" : $"CLIENTE {DireccionServidor}:{PuertoServidor}";
                ActivarDescubrimientoLan();
            }
            catch (SocketException ex) { ErrorConexion = $"No se pudo abrir el puerto {PuertoServidor}: {ex.SocketErrorCode}"; Detener(); }
        }

        /// <summary>
        /// Empieza a escuchar los anuncios de salas de la red local (idempotente). Se llama al abrir el
        /// multijugador: es el primer socket a la escucha, así que el permiso del firewall de Windows se
        /// pide en ese momento y no al crear una sala.
        /// </summary>
        public bool DescubrimientoActivo => _socketBroadcastLan != null;

        public void ActivarDescubrimientoLan()
        {
            if (_socketBroadcastLan != null) return;
            _ctsDescubrimiento = new CancellationTokenSource();
            IniciarEscuchaDescubrimientoLan(_ctsDescubrimiento.Token);
        }

        private void IniciarEscuchaDescubrimientoLan(CancellationToken token)
        {
            try
            {
                _socketBroadcastLan = new UdpClient();
                _socketBroadcastLan.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, true);
                _socketBroadcastLan.ExclusiveAddressUse = false;
                _socketBroadcastLan.Client.Bind(new IPEndPoint(IPAddress.Any, PuertoDescubrimientoLan));
                _socketBroadcastLan.EnableBroadcast = true;
                ConfigurarSocketUdpSeguro(_socketBroadcastLan);
                Task.Run(() => BucleEscuchaBroadcastLanAsync(token));
            }
            catch
            {
                // Si el puerto de broadcast ya está en uso en la misma máquina, continuar sin bloquear
                try { _socketBroadcastLan?.Dispose(); } catch { }
                _socketBroadcastLan = null;
            }
        }

        private async Task BucleAnuncioLanBroadcastAsync(CancellationToken token)
        {
            using var emisor = new UdpClient();
            emisor.EnableBroadcast = true;
            IPEndPoint epBroadcast = new IPEndPoint(IPAddress.Broadcast, PuertoDescubrimientoLan);

            while (!token.IsCancellationRequested && EstaActivo && ModoActual == ModoRedJuego.Servidor_Host_Online)
            {
                try
                {
                    string ipLocal = CodificadorSalaTactica.ObtenerIpLocalActiva();
                    string codigo = CodificadorSalaTactica.GenerarCodigoInvitacion(ipLocal, PuertoServidor, ModalidadMultijugador);
                    int maxJug = InfoModalidad.MaxJugadores(ModalidadMultijugador);
                    // El propio anfitrión también figura en la tabla de clientes: no se cuenta dos veces
                    int remotos = _clientesConectados.Keys.Count(k => k != IdPilotoLocal);
                    int jugActuales = Math.Min(maxJug, 1 + remotos);
                    string pilotoHost = (string.IsNullOrEmpty(IdPilotoLocal) ? GestorEstadoGlobal.NombrePilotoActivo : IdPilotoLocal).Replace('|', '_');
                    string nombreSala = string.IsNullOrWhiteSpace(NombreSala) ? $"Escuadrón de {pilotoHost}" : NombreSala.Replace('|', '_');
                    int tienePass = RequierePassword ? 1 : 0;

                    string anuncio = $"BEACON|{codigo}|{pilotoHost}|{ipLocal}|{PuertoServidor}|{(int)ModalidadMultijugador}|{jugActuales}|{maxJug}|{tienePass}|{nombreSala}|{VersionProtocoloActual}";
                    byte[] datos = Encoding.UTF8.GetBytes(anuncio);
                    await emisor.SendAsync(datos, datos.Length, epBroadcast);
                }
                catch { }

                try { await Task.Delay(1500, token); } catch { break; }
            }
        }

        private async Task BucleEscuchaBroadcastLanAsync(CancellationToken token)
        {
            while (!token.IsCancellationRequested && _socketBroadcastLan != null)
            {
                try
                {
                    UdpReceiveResult res = await _socketBroadcastLan.ReceiveAsync(token);
                    string trama = Encoding.UTF8.GetString(res.Buffer);
                    if (trama.StartsWith("BEACON|"))
                    {
                        string[] p = trama.Split('|');
                        if (p.Length >= 8)
                        {
                            string codigo = p[1];
                            bool reqPass = p.Length >= 9 && p[8] == "1";
                            string nomSala = p.Length >= 10 ? p[9] : $"Escuadrón de {p[2]}";
                            var sala = new SalaMultijugadorDetectada
                            {
                                CodigoSala = codigo,
                                NombreHost = p[2],
                                NombreSala = nomSala,
                                VersionProtocolo = p.Length >= 11 && int.TryParse(p[10], out int version) ? version : 1,
                                DireccionIp = p[3],
                                Puerto = int.Parse(p[4], CultureInfo.InvariantCulture),
                                Modalidad = (ModalidadPartida)int.Parse(p[5], CultureInfo.InvariantCulture),
                                JugadoresConectados = int.Parse(p[6], CultureInfo.InvariantCulture),
                                MaxJugadores = int.Parse(p[7], CultureInfo.InvariantCulture),
                                RequierePassword = reqPass,
                                UltimoAnuncio = DateTime.Now
                            };
                            _salasDetectadas[codigo] = sala;
                        }
                    }
                }
                catch (OperationCanceledException) { break; }
                catch { }
            }
        }

        public List<SalaMultijugadorDetectada> ObtenerSalasLanActivas()
        {
            DateTime umbral = DateTime.Now.AddSeconds(-6);
            foreach (var kvp in _salasDetectadas)
            {
                if (kvp.Value.UltimoAnuncio < umbral)
                {
                    _salasDetectadas.TryRemove(kvp.Key, out _);
                }
            }
            return _salasDetectadas.Values.OrderByDescending(s => s.UltimoAnuncio).ToList();
        }

        public void EnviarMensajeControl(string tipoControl, string idEmisor, string nombrePiloto, TipoAeronave modelo,
            string naveId = "", int colorSkin = 0, bool listo = false, string objetivo = "", int dano = 0, int mmr = 0,
            string playerId = "", string consentimiento = "", string rondaClasificacion = "")
        {
            if (!EstaActivo) return;

            var pkt = new PaqueteRedAeronave
            {
                TipoMensaje = tipoControl,
                IdAeronave = idEmisor,
                NombrePiloto = nombrePiloto,
                Modelo = modelo,
                NaveId = naveId,
                ColorSkin = colorSkin,
                Listo = listo,
                Objetivo = objetivo,
                Dano = dano,
                Mmr = mmr,
                PlayerId = playerId, Consentimiento = consentimiento, RondaClasificacion = rondaClasificacion,
                X = 0,
                Y = 0,
                Angulo = 0,
                Vida = 30,
                Acelerando = false,
                DisparoActivo = false,
                TimestampTicks = Stopwatch.GetTimestamp(),
                Equipo = EquipoLocal
            };

            TransmitirPaquete(pkt);
        }

        public void TransmitirPaquete(PaqueteRedAeronave paquete)
        {
            if (!EstaActivo || !TiposPermitidos.Contains(paquete.TipoMensaje)) return;
            if (paquete.TipoMensaje == "APPEARANCE")
            {
                if (!AparienciaRed.NaveValida(paquete.NaveId) || !AparienciaRed.IntentarNormalizar(paquete.Objetivo, out var apariencia)) return;
                paquete.Objetivo = apariencia;
            }
            lock (_protocolo)
            {
                if (ModoActual == ModoRedJuego.Servidor_Host_Online && _socketServidor != null)
                {
                    if (paquete.TipoMensaje == "START") { _ultimoInicio = paquete; _ronda++; _pendientes.Clear(); while (_colaEntrada.TryDequeue(out _)) { } }
                    paquete.IdAeronave = IdPilotoLocal; paquete.NombrePiloto = IdPilotoLocal; paquete.EsHost = true;
                    if (paquete.TipoMensaje == "APPEARANCE") _apariencias[IdPilotoLocal] = paquete;
                    foreach (var par in _pares.Values)
                    {
                        EnviarAutenticado(_socketServidor, par, paquete, true);
                        if (paquete.TipoMensaje == "START") ReenviarApariencias(_socketServidor, par);
                    }
                }
                else if (ModoActual == ModoRedJuego.Cliente_Remoto_Online && _socketCliente != null)
                {
                    if (ExclusivosHost.Contains(paquete.TipoMensaje)) return;
                    if (paquete.TipoMensaje == "APPEARANCE") _aparienciaLocal = paquete;
                    if (_anfitrion != null) EnviarAutenticado(_socketCliente, _anfitrion, paquete, false);
                    else
                    {
                        if (paquete.TipoMensaje == "JOIN") { _solicitudJoin = paquete; _inicioConexion = DateTime.UtcNow; EnviarHello(); }
                        else if (_esperandoConexion.Count < 128) _esperandoConexion.Enqueue(paquete);
                    }
                }
            }
            ActualizarTasaPaquetes();
        }

        public int ExtraerPaquetesRecibidos(List<PaqueteRedAeronave> destino)
        {
            destino.Clear();
            lock (_protocolo)
            {
                while (_colaEntrada.TryDequeue(out PaqueteRedAeronave pkt))
                {
                    if (pkt.Ronda == _ronda) destino.Add(pkt);
                }
            }

            // Limpiar clientes inactivos (>8 segundos sin paquetes)
            DateTime limiteInactividad = DateTime.Now.AddSeconds(-30);
            foreach (var kvp in _ultimaActividadClientes)
            {
                if (kvp.Value < limiteInactividad)
                {
                    _ultimaActividadClientes.TryRemove(kvp.Key, out _);
                    if (_clientesConectados.TryRemove(kvp.Key, out _))
                    {
                        RegistrarEvento($"Piloto desconectado por timeout: {kvp.Key}");
                    }
                }
            }

            return destino.Count;
        }

        // El protocolo de juego viaja dentro de una sesión autenticada. El identificador visible
        // no acredita identidad: cada endpoint obtiene un ID aleatorio y una clave por handshake.
        private sealed class Sobre
        {
            public int Version { get; set; } = VersionProtocoloActual;
            public string Tipo { get; set; } = "";
            public string Sesion { get; set; } = "";
            public string Cliente { get; set; } = "";
            public string Dato { get; set; } = "";
            public string Firma { get; set; } = "";
            public long Secuencia { get; set; }
            public bool Host { get; set; }
            public int Ronda { get; set; }
        }
        private sealed class Par
        {
            public string Id = "", Nombre = "", Clave = "";
            public IPEndPoint Endpoint = new(IPAddress.Loopback, 0);
            public readonly HashSet<long> Vistos = new();
            public readonly Queue<long> OrdenVistos = new();
            public long MayorSecuencia, UltimoResume;
            public readonly Dictionary<string, long> SecuenciasApariencia = new(StringComparer.Ordinal);
            public DateTime Ultimo = DateTime.UtcNow;
        }
        private sealed class Pendiente
        {
            public Sobre Sobre = new();
            public Par Par = new();
            public DateTime Creado = DateTime.UtcNow, Ultimo = DateTime.MinValue;
        }
        private readonly object _protocolo = new();
        private readonly Dictionary<string, Par> _pares = new();
        private readonly Dictionary<string, Pendiente> _pendientes = new();
        private readonly Dictionary<string, long> _tiemposEnvio = new();
        private readonly Queue<PaqueteRedAeronave> _esperandoConexion = new();
        private string _sesion = "", _idCliente = "";
        private Par? _anfitrion;
        private PaqueteRedAeronave? _solicitudJoin;
        private long _secuencia;
        private int _ronda;
        private DateTime _ultimoHello, _inicioConexion, _ultimoLatido, _ultimoResume;
        private long _esperandoResume;
        private PaqueteRedAeronave? _ultimoInicio;
        private readonly Dictionary<string, PaqueteRedAeronave> _apariencias = new(StringComparer.Ordinal);
        private PaqueteRedAeronave? _aparienciaLocal;
        private long _datagramasDatos, _reintentos;
        private double _ultimaMuestraRtt;
        public const int VersionProtocoloActual = 2;
        private bool _reconexionAgotada;
        public bool Recuperando { get; private set; }
        public double JitterMs { get; private set; }
        public double PerdidaPct => _datagramasDatos == 0 ? 0 : Math.Round(Math.Min(100, _reintentos * 100.0 / _datagramasDatos), 1);
        public string EstadoConexion => !EstaActivo || _reconexionAgotada ? "desconectado" : Recuperando ? "recuperando" : ModoActual == ModoRedJuego.Cliente_Remoto_Online && _anfitrion == null ? "conectando" : "conectado";
        public string IdPartida => _sesion + ":" + _ronda;
        public string ProximaPartidaId => _sesion + ":" + (_ronda + 1);
        private readonly List<Task> _tareas = new();
        public string ErrorConexion { get; private set; } = "";
        private static readonly HashSet<string> ExclusivosHost = new(StringComparer.Ordinal) { "START", "SCORE", "END", "COOP", "COOPFIN", "REVIVE", "SNAPSHOT" };
        private static readonly HashSet<string> TiposPermitidos = new(StringComparer.Ordinal) { "JOIN", "LOBBY", "READY", "UNREADY", "START", "REMATCH", "NOREMATCH", "HIT", "DOWN", "KILL", "DISCONNECT", "SPEC", "SCORE", "END", "ALIVE", "STATE", "FIRE", "COOP", "COOPFIN", "COOPREQ", "TACTICAL", "REVIVEREQ", "REVIVE", "SNAPSHOT", "APPEARANCE" };
        private static bool Fiable(string tipo) => tipo is not ("STATE" or "FIRE" or "LOBBY" or "ALIVE" or "SPEC" or "SCORE" or "COOP");
        private static string Firmar(Sobre s, string clave) => Convert.ToHexString(HMACSHA256.HashData(Convert.FromHexString(clave), Encoding.UTF8.GetBytes($"{s.Version}|{s.Tipo}|{s.Sesion}|{s.Cliente}|{s.Secuencia}|{s.Host}|{s.Ronda}|{s.Dato}")));
        private static bool FirmaValida(Sobre s, string clave)
        {
            try { return CryptographicOperations.FixedTimeEquals(Convert.FromHexString(s.Firma), Convert.FromHexString(Firmar(s, clave))); } catch { return false; }
        }
        private static bool MismoEndpoint(IPEndPoint a, IPEndPoint b) => a.Equals(b);
        private void EnviarSobre(UdpClient socket, Sobre s, IPEndPoint destino)
        {
            byte[] datos = JsonSerializer.SerializeToUtf8Bytes(s);
            if (datos.Length > 12288) return;
            try { socket.Send(datos, datos.Length, destino); PaquetesEnviados++; } catch { }
        }
        private void EnviarAutenticado(UdpClient socket, Par par, PaqueteRedAeronave paquete, bool host)
        {
            var s = new Sobre { Tipo = "DATA", Sesion = _sesion, Cliente = par.Id, Secuencia = ++_secuencia, Dato = paquete.Serializar(), Host = host, Ronda = _ronda };
            s.Firma = Firmar(s, par.Clave);
            if (Fiable(paquete.TipoMensaje) && _pendientes.Count >= 1024) { ErrorConexion = "Cola de órdenes pendientes saturada"; return; }
            EnviarSobre(socket, s, par.Endpoint);
            _datagramasDatos++;
            string claveTiempo = par.Id + ":" + s.Secuencia;
            _tiemposEnvio[claveTiempo] = Stopwatch.GetTimestamp();
            if (_tiemposEnvio.Count > 1024) _tiemposEnvio.Remove(_tiemposEnvio.Keys.First());
            if (Fiable(paquete.TipoMensaje) && _pendientes.Count < 1024) _pendientes[par.Id + ":" + s.Secuencia] = new Pendiente { Sobre = s, Par = par, Ultimo = DateTime.UtcNow };
        }
        private void ReenviarApariencias(UdpClient socket, Par destino)
        {
            foreach (var apariencia in _apariencias.Values)
                EnviarAutenticado(socket, destino, apariencia, apariencia.EsHost);
        }
        // Los reintentos fiables pueden llegar fuera de orden; una pintura vieja nunca pisa la última.
        private static bool AparienciaReciente(Par par, Sobre sobre, PaqueteRedAeronave paquete)
        {
            if (par.SecuenciasApariencia.TryGetValue(paquete.NombrePiloto, out long anterior) && sobre.Secuencia <= anterior) return false;
            par.SecuenciasApariencia[paquete.NombrePiloto] = sobre.Secuencia;
            return true;
        }
        private bool RecibirAutenticado(UdpClient socket, Sobre s, Par par, IPEndPoint endpoint)
        {
            if (s.Version != VersionProtocoloActual || s.Sesion != _sesion || s.Cliente != par.Id || !MismoEndpoint(endpoint, par.Endpoint) || !FirmaValida(s, par.Clave)) return false;
            par.Ultimo = DateTime.UtcNow;
            if (s.Tipo == "ACK")
            {
                string clave = par.Id + ":" + s.Secuencia;
                _pendientes.Remove(clave);
                if (_tiemposEnvio.Remove(clave, out long inicio) && ModoActual == ModoRedJuego.Cliente_Remoto_Online)
                {
                    double ms = (Stopwatch.GetTimestamp() - inicio) * 1000.0 / Stopwatch.Frequency;
                    if (LatenciaRttMs >= 0) JitterMs += (Math.Abs(ms - _ultimaMuestraRtt) - JitterMs) / 16;
                    _ultimaMuestraRtt = ms;
                    LatenciaRttMs = LatenciaRttMs < 0 ? ms : LatenciaRttMs * 0.8 + ms * 0.2;
                }
                return false;
            }
            if (s.Tipo != "DATA" || !PaqueteRedAeronave.IntentarDeserializar(s.Dato, out var p) || !TiposPermitidos.Contains(p.TipoMensaje)) return false;
            // No confirmar datos que adelantaron a START (incluida APPEARANCE):
            // se retransmiten después de que START cambie la ronda y limpie su cola.
            if (s.Ronda > _ronda && !(ModoActual == ModoRedJuego.Cliente_Remoto_Online && p.TipoMensaje == "START" && s.Host)) return false;
            if (Fiable(p.TipoMensaje) && _colaEntrada.Count >= 2048) return false;
            {
                var ack = new Sobre { Tipo = "ACK", Sesion = _sesion, Cliente = par.Id, Secuencia = s.Secuencia, Ronda = s.Ronda };
                ack.Firma = Firmar(ack, par.Clave); EnviarSobre(socket, ack, endpoint);
            }
            if (s.Secuencia <= 0 || s.Secuencia <= par.MayorSecuencia - 4096 || !par.Vistos.Add(s.Secuencia)) return false;
            par.MayorSecuencia = Math.Max(par.MayorSecuencia, s.Secuencia);
            par.OrdenVistos.Enqueue(s.Secuencia);
            while (par.OrdenVistos.Count > 4096) par.Vistos.Remove(par.OrdenVistos.Dequeue());
            return true;
        }
        private void Encolar(PaqueteRedAeronave p)
        {
            // Tráfico de estado no debe poder agotar memoria si la UI está detenida.
            if (_colaEntrada.Count < 2048) _colaEntrada.Enqueue(p);
        }
        private async Task BucleEscuchaServidorAsync(UdpClient socket, CancellationToken token)
        {
            while (!token.IsCancellationRequested)
            {
                try
                {
                    var res = await socket.ReceiveAsync(token).ConfigureAwait(false);
                    if (res.Buffer.Length > 12288) continue;
                    var s = JsonSerializer.Deserialize<Sobre>(res.Buffer); if (s == null) continue;
                    lock (_protocolo)
                    {
                        if (token.IsCancellationRequested) break;
                        PaquetesRecibidos++;
                        if (s.Tipo == "HELLO")
                        {
                            if (s.Version != VersionProtocoloActual) { EnviarSobre(socket, new Sobre { Tipo = "DENIED_VERSION", Cliente = s.Cliente }, res.RemoteEndPoint); continue; }
                            if (s.Cliente.Length != 32 || !PaqueteRedAeronave.IntentarDeserializar(s.Dato, out var join) || join.TipoMensaje != "JOIN") continue;
                            string id = join.IdAeronave, pass = ""; int i = id.IndexOf(":::PASS=", StringComparison.Ordinal);
                            if (i >= 0) { pass = id[(i + 8)..]; id = id[..i]; }
                            string rechazo = RequierePassword && pass != PasswordSala ? "DENIED_PASSWORD" : "";
                            if (string.IsNullOrWhiteSpace(join.NombrePiloto) || join.NombrePiloto != id) continue;
                            if (id == IdPilotoLocal || _pares.Values.Any(p => p.Nombre == id && (p.Id != s.Cliente || !MismoEndpoint(p.Endpoint, res.RemoteEndPoint)))) rechazo = "DENIED_NAME";
                            if (!_pares.ContainsKey(s.Cliente) && _pares.Count >= InfoModalidad.MaxJugadores(ModalidadMultijugador) - 1) rechazo = "DENIED_FULL";
                            if (rechazo != "") { EnviarSobre(socket, new Sobre { Tipo = rechazo, Cliente = s.Cliente }, res.RemoteEndPoint); continue; }
                            bool nuevaEntrada = !_pares.TryGetValue(s.Cliente, out var par);
                            if (nuevaEntrada)
                            {
                                par = new Par { Id = s.Cliente, Nombre = id, Clave = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)), Endpoint = res.RemoteEndPoint };
                                _pares[par.Id] = par;
                                join.IdAeronave = id; join.EsHost = false; join.Ronda = _ronda;
                                _clientesConectados[id] = res.RemoteEndPoint; _ultimaActividadClientes[id] = DateTime.Now;
                                Encolar(join);
                            }
                            else if (!MismoEndpoint(par!.Endpoint, res.RemoteEndPoint)) continue;
                            EnviarSobre(socket, new Sobre { Tipo = "WELCOME", Cliente = par!.Id, Sesion = _sesion, Dato = par.Clave, Ronda = _ronda }, par.Endpoint);
                            if (nuevaEntrada) ReenviarApariencias(socket, par);
                            continue;
                        }
                        if (s.Tipo == "RESUME")
                        {
                            if (!_pares.TryGetValue(s.Cliente, out var reanudado) || s.Version != VersionProtocoloActual || s.Sesion != _sesion || !FirmaValida(s, reanudado.Clave) || s.Secuencia < reanudado.UltimoResume || (s.Secuencia == reanudado.UltimoResume && !MismoEndpoint(reanudado.Endpoint, res.RemoteEndPoint))) continue;
                            bool nuevoResume = s.Secuencia > reanudado.UltimoResume;
                            reanudado.UltimoResume = s.Secuencia; reanudado.Ultimo = DateTime.UtcNow;
                            reanudado.Endpoint = res.RemoteEndPoint;
                            _clientesConectados[reanudado.Nombre] = res.RemoteEndPoint; _ultimaActividadClientes[reanudado.Nombre] = DateTime.Now;
                            var respuesta = new Sobre { Tipo = "RESUMED", Sesion = _sesion, Cliente = reanudado.Id, Secuencia = s.Secuencia, Ronda = _ronda, Dato = IdPilotoLocal, Host = true };
                            respuesta.Firma = Firmar(respuesta, reanudado.Clave); EnviarSobre(socket, respuesta, reanudado.Endpoint);
                            if (nuevoResume) Encolar(new PaqueteRedAeronave { TipoMensaje = "RESUMED", IdAeronave = reanudado.Nombre, NombrePiloto = reanudado.Nombre, Ronda = _ronda, EsHost = false });
                            if (s.Ronda < _ronda && _ultimoInicio.HasValue) EnviarAutenticado(socket, reanudado, _ultimoInicio.Value, true);
                            if (nuevoResume) ReenviarApariencias(socket, reanudado);
                            continue;
                        }
                        if (!_pares.TryGetValue(s.Cliente, out var peer) || !RecibirAutenticado(socket, s, peer, res.RemoteEndPoint)) continue;
                        if (s.Ronda != _ronda || !PaqueteRedAeronave.IntentarDeserializar(s.Dato, out var pkt) || ExclusivosHost.Contains(pkt.TipoMensaje)) continue;
                        pkt.IdAeronave = peer.Nombre; pkt.NombrePiloto = peer.Nombre; pkt.EsHost = false; pkt.Ronda = s.Ronda;
                        _ultimaActividadClientes[peer.Nombre] = DateTime.Now;
                        if (pkt.TipoMensaje == "APPEARANCE")
                        {
                            if (!AparienciaReciente(peer, s, pkt)) continue;
                            if (_apariencias.TryGetValue(peer.Nombre, out var anterior) && anterior.NaveId == pkt.NaveId && anterior.ColorSkin == pkt.ColorSkin && anterior.Objetivo == pkt.Objetivo) continue;
                            _apariencias[peer.Nombre] = pkt;
                        }
                        if (pkt.TipoMensaje is not ("COOPREQ" or "REVIVEREQ")) foreach (var otro in _pares.Values) if (otro.Id != peer.Id) EnviarAutenticado(socket, otro, pkt, false);
                        Encolar(pkt);
                        if (pkt.TipoMensaje == "DISCONNECT") { _pares.Remove(peer.Id); _apariencias.Remove(peer.Nombre); _clientesConectados.TryRemove(peer.Nombre, out _); _ultimaActividadClientes.TryRemove(peer.Nombre, out _); }
                    }
                }
                catch (OperationCanceledException) { break; }
                catch (ObjectDisposedException) { break; }
                catch { }
            }
        }
        private async Task BucleEscuchaClienteAsync(UdpClient socket, CancellationToken token)
        {
            while (!token.IsCancellationRequested)
            {
                try
                {
                    var res = await socket.ReceiveAsync(token).ConfigureAwait(false);
                    if (res.Buffer.Length > 12288 || !IPAddress.TryParse(DireccionServidor, out var ip) || !res.RemoteEndPoint.Equals(new IPEndPoint(ip, PuertoServidor))) continue;
                    var s = JsonSerializer.Deserialize<Sobre>(res.Buffer); if (s == null) continue;
                    lock (_protocolo)
                    {
                        if (token.IsCancellationRequested) break;
                        if (_anfitrion == null)
                        {
                            if (s.Cliente != _idCliente) continue;
                            if (s.Tipo.StartsWith("DENIED_", StringComparison.Ordinal)) { ErrorConexion = s.Tipo; Encolar(new PaqueteRedAeronave { TipoMensaje = s.Tipo, NombrePiloto = "SERVIDOR", EsHost = true }); _solicitudJoin = null; continue; }
                            if (s.Version != VersionProtocoloActual || s.Tipo != "WELCOME" || s.Dato.Length != 64 || s.Sesion.Length != 32) continue;
                            try { _ = Convert.FromHexString(s.Dato); } catch { continue; }
                            _sesion = s.Sesion; _ronda = s.Ronda;
                            _anfitrion = new Par { Id = _idCliente, Clave = s.Dato, Endpoint = res.RemoteEndPoint };
                            _solicitudJoin = null;
                            while (_esperandoConexion.TryDequeue(out var esperando)) EnviarAutenticado(socket, _anfitrion, esperando, false);
                            continue;
                        }
                        if (s.Tipo == "RESUMED")
                        {
                            if (s.Version != VersionProtocoloActual || s.Cliente != _idCliente || s.Sesion != _sesion || s.Secuencia != _esperandoResume || !FirmaValida(s, _anfitrion.Clave)) continue;
                            bool cambioRonda = s.Ronda != _ronda;
                            _ronda = s.Ronda; _anfitrion.Ultimo = DateTime.UtcNow; _esperandoResume = 0;
                            Recuperando = false; _reconexionAgotada = false; ErrorConexion = "";
                            if (cambioRonda) { _pendientes.Clear(); while (_colaEntrada.TryDequeue(out _)) { } }
                            Encolar(new PaqueteRedAeronave { TipoMensaje = "RESUMED", IdAeronave = s.Dato, NombrePiloto = s.Dato, Objetivo = IdPilotoLocal, Ronda = _ronda, EsHost = true });
                            if (_aparienciaLocal.HasValue) EnviarAutenticado(socket, _anfitrion, _aparienciaLocal.Value, false);
                            continue;
                        }
                        if (!RecibirAutenticado(socket, s, _anfitrion, res.RemoteEndPoint)) continue;
                        if (PaqueteRedAeronave.IntentarDeserializar(s.Dato, out var pkt))
                        {
                            if (pkt.TipoMensaje == "START" && s.Host && s.Ronda > _ronda)
                            {
                                _ronda = s.Ronda; _pendientes.Clear(); while (_colaEntrada.TryDequeue(out _)) { }
                                if (_aparienciaLocal.HasValue) EnviarAutenticado(socket, _anfitrion, _aparienciaLocal.Value, false);
                            }
                            if (s.Ronda != _ronda) continue;
                            if (pkt.TipoMensaje == "APPEARANCE" && !AparienciaReciente(_anfitrion, s, pkt)) continue;
                            pkt.EsHost = s.Host; pkt.Ronda = s.Ronda; Encolar(pkt);
                        }
                    }
                }
                catch (OperationCanceledException) { break; }
                catch (ObjectDisposedException) { break; }
                catch { }
            }
        }
        private void EnviarHello()
        {
            if (_solicitudJoin == null || _socketCliente == null || !IPAddress.TryParse(DireccionServidor, out var ip)) return;
            EnviarSobre(_socketCliente, new Sobre { Tipo = "HELLO", Cliente = _idCliente, Dato = _solicitudJoin.Value.Serializar() }, new IPEndPoint(ip, PuertoServidor));
            _ultimoHello = DateTime.UtcNow;
        }
        private async Task MantenerProtocolo(CancellationToken token)
        {
            try
            {
                while (!token.IsCancellationRequested)
                {
                    await Task.Delay(100, token).ConfigureAwait(false);
                    lock (_protocolo)
                    {
                        if (token.IsCancellationRequested) break;
                        var socket = _socketServidor ?? _socketCliente; if (socket == null) continue;
                        var ahora = DateTime.UtcNow;
                        if (_solicitudJoin != null && (ahora - _ultimoHello).TotalMilliseconds >= 400)
                        {
                            if ((ahora - _inicioConexion).TotalSeconds > 10) { ErrorConexion = "No responde el anfitrión"; _solicitudJoin = null; }
                            else EnviarHello();
                        }
                        // El latido de transporte sigue funcionando aunque WebView esté minimizado.
                        if ((ahora - _ultimoLatido).TotalMilliseconds >= 500)
                        {
                            _ultimoLatido = ahora;
                            var latido = new PaqueteRedAeronave { TipoMensaje = "ALIVE", IdAeronave = IdPilotoLocal, NombrePiloto = IdPilotoLocal };
                            if (ModoActual == ModoRedJuego.Servidor_Host_Online) foreach (var par in _pares.Values) EnviarAutenticado(socket, par, latido, true);
                            else if (_anfitrion != null) EnviarAutenticado(socket, _anfitrion, latido, false);
                        }
                        if (_anfitrion != null && (Recuperando || (ahora - _anfitrion.Ultimo).TotalSeconds > 2))
                        {
                            Recuperando = true;
                            if ((ahora - _anfitrion.Ultimo).TotalSeconds >= 30) { _reconexionAgotada = true; ErrorConexion = "Se agotó el plazo de reconexión (30 s). Vuelve a entrar en la sala."; }
                            else if ((ahora - _ultimoResume).TotalMilliseconds >= 500)
                            {
                                var resume = new Sobre { Tipo = "RESUME", Cliente = _idCliente, Sesion = _sesion, Ronda = _ronda, Secuencia = _esperandoResume == 0 ? ++_secuencia : _esperandoResume };
                                _esperandoResume = resume.Secuencia; resume.Firma = Firmar(resume, _anfitrion.Clave);
                                EnviarSobre(socket, resume, _anfitrion.Endpoint); _ultimoResume = ahora;
                            }
                        }
                        foreach (var kv in _pendientes.ToArray())
                        {
                            var p = kv.Value;
                            if ((ahora - p.Creado).TotalSeconds > 30) { ErrorConexion = "No se confirmó una orden de red"; _pendientes.Remove(kv.Key); continue; }
                            if ((ahora - p.Ultimo).TotalMilliseconds >= 200) { EnviarSobre(socket, p.Sobre, p.Par.Endpoint); p.Ultimo = ahora; _reintentos++; _datagramasDatos++; _tiemposEnvio.Remove(p.Par.Id + ":" + p.Sobre.Secuencia); }
                        }
                        foreach (var par in _pares.Values.Where(p => (ahora - p.Ultimo).TotalSeconds > 30).ToArray())
                        { _pares.Remove(par.Id); _apariencias.Remove(par.Nombre); _clientesConectados.TryRemove(par.Nombre, out _); _ultimaActividadClientes.TryRemove(par.Nombre, out _); }
                    }
                }
            }
            catch (OperationCanceledException) { }
        }

        private void ActualizarTasaPaquetes()
        {
            if (_relojTasa.ElapsedMilliseconds >= 1000)
            {
                long totalActual = PaquetesEnviados + PaquetesRecibidos;
                PaquetesPorSegundo = (int)(totalActual - _ultimoConteoPaquetes);
                _ultimoConteoPaquetes = totalActual;
                _relojTasa.Restart();
            }
        }

        public void RegistrarEvento(string evento)
        {
            lock (_bitacoraEventos)
            {
                if (_bitacoraEventos.Count >= 10) _bitacoraEventos.Dequeue();
                _bitacoraEventos.Enqueue($"[{DateTime.Now:HH:mm:ss}] {evento}");
            }
        }

        public string[] ObtenerBitacoraReciente()
        {
            lock (_bitacoraEventos)
            {
                return _bitacoraEventos.ToArray();
            }
        }

        public void Detener()
        {
            EstaActivo = false;
            try { _cts?.Cancel(); } catch { }
            try { _socketServidor?.Dispose(); } catch { }
            try { _socketCliente?.Dispose(); } catch { }
            try { Task.WaitAll(_tareas.ToArray(), 2000); } catch { }
            _tareas.Clear(); _cts?.Dispose(); _cts = null;
            lock (_protocolo)
            {
                _socketServidor = null; _socketCliente = null; _anfitrion = null; _solicitudJoin = null;
                _pares.Clear(); _apariencias.Clear(); _aparienciaLocal = null; _pendientes.Clear(); _tiemposEnvio.Clear(); _esperandoConexion.Clear(); _secuencia = 0; _ronda = 0;
                while (_colaEntrada.TryDequeue(out _)) { }
                _clientesConectados.Clear(); _ultimaActividadClientes.Clear();
                LatenciaRttMs = -1; JitterMs = 0; _datagramasDatos = 0; _reintentos = 0;
                Recuperando = false; _reconexionAgotada = false; _ultimoInicio = null; _esperandoResume = 0;
                _ultimoHello = _inicioConexion = _ultimoLatido = _ultimoResume = DateTime.MinValue;
            }
        }

        public void Dispose()
        {
            Detener();
            try { _ctsDescubrimiento?.Cancel(); } catch { }
            try { _socketBroadcastLan?.Close(); _socketBroadcastLan?.Dispose(); } catch { }
            _socketBroadcastLan = null;
        }
    }
}
