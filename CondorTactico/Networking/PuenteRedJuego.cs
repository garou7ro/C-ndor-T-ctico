// ==============================================================================
// CÓNDOR TÁCTICO 3D - PUENTE ENTRE LA INTERFAZ (JS) Y LA RED UDP
// Traduce las acciones de multijugador de interfaz.js a paquetes UDP y agrupa lo
// recibido en un único mensaje "estadoRed" para la interfaz. No depende de
// WinForms ni de WebView2: VentanaJuego3D solo le pasa los mensajes y publica
// lo que devuelve (y así se prueba en cualquier sistema).
// ==============================================================================

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace CondorTactico
{
    public sealed class PuenteRedJuego : IDisposable
    {
        public const int PuertoJuego = 15050;

        private readonly GestorRedClienteServidor _gestorRed = new GestorRedClienteServidor();
        private readonly Func<string> _nombrePiloto;
        private readonly int _puerto;

        // Caché del estado de red: evita enumerar las interfaces y reenviar JSON idéntico en cada tic
        private string _ipLocalCache = "127.0.0.1";
        private long _ticksIpLocal = long.MinValue / 2;
        private string _firmaRedEnviada = "";
        private string _ultimaAparienciaEnviada = "";
        private long _ticksUltimoEnvioRed;
        private long _ticksUltimoPaqueteEnviado;
        private const int MsLatidoNativo = 1500;

        public GestorRedClienteServidor Gestor => _gestorRed;

        public PuenteRedJuego(Func<string> nombrePiloto, int puerto = PuertoJuego)
        {
            _nombrePiloto = nombrePiloto;
            _puerto = puerto;
        }

        /// <summary>
        /// Procesa una acción de red. Devuelve false si no es de red. <paramref name="enviarEstadoYa"/>
        /// indica que conviene publicar el estado de red de inmediato (sala creada, unión...).
        /// </summary>
        public bool Procesar(string accion, JsonElement root, out bool enviarEstadoYa)
        {
            enviarEstadoYa = false;
            string piloto = _nombrePiloto();
            switch (accion)
            {
                case "iniciarSalaRed":
                    {
                        _ultimaAparienciaEnviada = "";
                        string ipLocal = CodificadorSalaTactica.ObtenerIpLocalActiva();
                        if (Enum.TryParse<ModalidadPartida>(LeerTexto(root, "modalidad"), out var mod)) _gestorRed.ModalidadMultijugador = mod;
                        _gestorRed.EquipoLocal = Math.Clamp(LeerEntero(root, "equipo", 1), 1, 2);
                        _gestorRed.NombreSala = LeerTexto(root, "nombreSala");
                        _gestorRed.PasswordSala = LeerTexto(root, "password");
                        _gestorRed.IdPilotoLocal = piloto;
                        _gestorRed.IniciarArquitectura(ModoRedJuego.Servidor_Host_Online, ipLocal, _puerto);
                        _ticksUltimoEnvioRed = 0;
                        enviarEstadoYa = true;
                    }
                    return true;

                case "unirseConCodigo":
                    {
                        string codigo = LeerTexto(root, "codigo");
                        string pass = LeerTexto(root, "password");
                        if (CodificadorSalaTactica.IntentarDecodificarCodigo(codigo, out string ipHost, out int puertoHost, out ModalidadPartida mod))
                        {
                            _ultimaAparienciaEnviada = "";
                            _gestorRed.ModalidadMultijugador = mod;
                            _gestorRed.EquipoLocal = Math.Clamp(LeerEntero(root, "equipo", 2), 1, 2);
                            _gestorRed.IdPilotoLocal = piloto;
                            _gestorRed.IniciarArquitectura(ModoRedJuego.Cliente_Remoto_Online, ipHost, puertoHost);
                            string idPayload = string.IsNullOrWhiteSpace(pass) ? piloto : $"{piloto}:::PASS={pass}";
                            EnviarControl("JOIN", root, idPayload);
                            enviarEstadoYa = true;
                        }
                    }
                    return true;

                case "marcarListoRed":
                    EnviarControl(LeerBool(root, "listo") ? "READY" : "UNREADY", root);
                    return true;

                // Al abrir el multijugador: búsqueda de salas LAN (y permiso del firewall la primera vez)
                case "activarRedMultijugador":
                    _gestorRed.ActivarDescubrimientoLan();
                    _ticksUltimoEnvioRed = 0;
                    enviarEstadoYa = true;
                    return true;

                // Fin de partida: votar revancha o volver a la sala
                case "revanchaRed":
                    EnviarControl(LeerBool(root, "listo") ? "REMATCH" : "NOREMATCH", root);
                    return true;

                // Presencia periódica en la sala: avión, pintura, equipo, MMR y estado "listo"
                case "presenciaRed":
                    if (root.TryGetProperty("equipo", out JsonElement eq) && eq.ValueKind == JsonValueKind.Number) _gestorRed.EquipoLocal = Math.Clamp(eq.GetInt32(), 1, 2);
                    EnviarControl("LOBBY", root);
                    EnviarApariencia(root);
                    return true;

                case "aparienciaRed":
                    EnviarApariencia(root); return true;

                // Latido del piloto derribado (espectador o esperando reaparecer). Sin él, el anfitrión
                // lo daba por desconectado a los 8 s, dejaba de enviarle datos y su copia del juego
                // declaraba una victoria falsa (las "3 victorias" del 2 vs 2).
                case "espectadorRed":
                    EnviarControl("SPEC", root);
                    return true;

                // Marcador oficial del anfitrión en el mundo 3D y fin de partida
                case "senalTacticaRed":
                    EnviarControl("TACTICAL", root); return true;
                case "solicitudRecuperacionRed":
                    EnviarControl("REVIVEREQ", root); return true;
                case "recuperarCompaneroRed":
                    EnviarControl("REVIVE", root); return true;
                case "instantaneaPartidaRed":
                    EnviarControl("SNAPSHOT", root); return true;

                case "solicitudCooperativaRed":
                    EnviarControl("COOPREQ", root);
                    return true;

                case "estadoCooperativoRed":
                    EnviarControl(LeerBool(root, "fiable") ? "COOPFIN" : "COOP", root);
                    return true;

                case "marcadorRed":
                    EnviarControl(LeerBool(root, "final") ? "END" : "SCORE", root);
                    return true;

                case "iniciarCombateMultijugador":
                    EnviarControl("START", root);
                    return true;

                // Combate: impacto sobre otro piloto, derribo propio y enemigo abatido (cooperativo)
                case "impactoRed":
                    EnviarControl("HIT", root);
                    return true;

                case "derribadoRed":
                    EnviarControl("DOWN", root);
                    return true;

                case "enemigoDerribadoRed":
                    EnviarControl("KILL", root);
                    return true;

                case "salirSalaRed":
                    EnviarControl("DISCONNECT", root);
                    _gestorRed.Detener();
                    return true;

                case "estadoCombateRed":
                    {
                        bool disparo = root.TryGetProperty("disparo", out var pd) && pd.ValueKind == JsonValueKind.True;
                        var pkt = new PaqueteRedAeronave
                        {
                            TipoMensaje = disparo ? "FIRE" : "STATE",
                            IdAeronave = piloto,
                            NombrePiloto = piloto,
                            Modelo = TipoAeronave.F35_Lightning_II,
                            X = LeerDecimal(root, "x"),
                            Y = LeerDecimal(root, "z"),
                            Angulo = LeerEntero(root, "angulo"),   // tonel en curso: -1 / 0 / 1
                            Vida = LeerEntero(root, "vida", 100),
                            Acelerando = true,
                            DisparoActivo = disparo,
                            TimestampTicks = Stopwatch.GetTimestamp(),
                            Equipo = _gestorRed.EquipoLocal,
                            NaveId = LeerTexto(root, "nave", "NAVE_CONDOR_X"),
                            ColorSkin = LeerEntero(root, "color", 0x00dcff),
                            Listo = true,
                            Dano = LeerEntero(root, "dano"),       // ráfaga: número de láseres (+10 en abanico)
                            // Mundo 3D: altura, orientación (cuaternión), velocidad y MMR
                            Alt = LeerDecimal(root, "y"),
                            Qx = LeerDecimal(root, "qx"),
                            Qy = LeerDecimal(root, "qy"),
                            Qz = LeerDecimal(root, "qz"),
                            Qw = root.TryGetProperty("qw", out _) ? LeerDecimal(root, "qw") : 1f,
                            Vel = LeerDecimal(root, "vel"),
                            Mmr = LeerEntero(root, "mmr")
                        };
                        _gestorRed.TransmitirPaquete(pkt);
                        _ticksUltimoPaqueteEnviado = Environment.TickCount64;
                    }
                    return true;
            }
            return false;
        }

        /// <summary>
        /// Latido nativo: si la interfaz lleva 1,5 s sin enviar nada (ventana minimizada, juego
        /// atascado...), se envía un "ALIVE" desde C#, cuyo temporizador sigue funcionando. Sin él, el
        /// anfitrión daba por desconectado al piloto a los 8 s, dejaba de reenviarle datos y su copia
        /// del juego acababa declarando una victoria falsa por abandono de los rivales.
        /// </summary>
        private void LatidoNativo()
        {
            if (!_gestorRed.EstaActivo) return;
            long ahora = Environment.TickCount64;
            if (ahora - _ticksUltimoPaqueteEnviado < MsLatidoNativo) return;
            string piloto = _nombrePiloto();
            _gestorRed.EnviarMensajeControl("ALIVE", piloto, piloto, TipoAeronave.F35_Lightning_II);
            _ticksUltimoPaqueteEnviado = ahora;
        }

        public void ForzarProximoEnvio() => _ticksUltimoEnvioRed = 0;

        /// <summary>
        /// Mensaje "estadoRed" para la interfaz (salas LAN, conexión y paquetes recibidos), o null si no
        /// hay nada nuevo (se reenvía igualmente como latido cada segundo).
        /// </summary>
        public object? ConstruirEstadoRed()
        {
            LatidoNativo();
            var salas = _gestorRed.ObtenerSalasLanActivas();
            var listaSalas = new List<object>(salas.Count);
            foreach (var s in salas)
            {
                listaSalas.Add(new
                {
                    codigo = s.CodigoSala,
                    nombre = string.IsNullOrWhiteSpace(s.NombreSala) ? $"Escuadrón de {s.NombreHost}" : s.NombreSala,
                    host = s.NombreHost,
                    ip = s.DireccionIp,
                    puerto = s.Puerto,
                    modalidad = s.Modalidad.ToString(),
                    jugadores = s.JugadoresConectados,
                    maxJugadores = s.MaxJugadores,
                    requierePassword = s.RequierePassword,
                    versionProtocolo = s.VersionProtocolo
                });
            }

            var paquetes = new List<PaqueteRedAeronave>();
            _gestorRed.ExtraerPaquetesRecibidos(paquetes);
            var listaPkts = new List<object>(paquetes.Count);
            foreach (var p in paquetes)
            {
                listaPkts.Add(new
                {
                    tipo = p.TipoMensaje == "COOPFIN" ? "COOP" : p.TipoMensaje,
                    esHost = p.EsHost,
                    ronda = p.Ronda,
                    contenido = p.TipoMensaje is "COOP" or "COOPFIN" or "COOPREQ" or "TACTICAL" or "REVIVEREQ" or "REVIVE" or "SNAPSHOT" or "APPEARANCE" ? p.Objetivo : "",
                    id = p.IdAeronave,
                    piloto = p.NombrePiloto,
                    x = p.X,
                    z = p.Y,
                    vida = p.Vida,
                    disparo = p.DisparoActivo,
                    equipo = p.Equipo,
                    nave = p.NaveId ?? "",
                    color = p.ColorSkin,
                    listo = p.Listo,
                    objetivo = p.Objetivo ?? "",
                    dano = p.Dano,
                    angulo = (int)Math.Round(p.Angulo),
                    ping = p.Ping,
                    y = p.Alt,
                    qx = p.Qx,
                    qy = p.Qy,
                    qz = p.Qz,
                    qw = p.Qw,
                    vel = p.Vel,
                    mmr = p.Mmr,
                    playerId = p.PlayerId ?? "",
                    consentimiento = p.Consentimiento ?? "",
                    rondaClasificacion = p.RondaClasificacion ?? ""
                });
            }

            string ipLocal = ObtenerIpLocalCacheada();
            var firma = new StringBuilder(ipLocal);
            firma.Append('|').Append(_gestorRed.LatenciaRttMs < 0 ? -1 : (int)(_gestorRed.LatenciaRttMs / 5)).Append('|').Append(_gestorRed.ClientesRemotosConectados)
                 .Append('|').Append(_gestorRed.ModalidadMultijugador).Append('|').Append(_gestorRed.EquipoLocal);
            foreach (var s in salas) firma.Append('|').Append(s.CodigoSala).Append(':').Append(s.JugadoresConectados);
            string firmaActual = firma.ToString();
            long ahora = Environment.TickCount64;
            if (listaPkts.Count == 0 && firmaActual == _firmaRedEnviada && ahora - _ticksUltimoEnvioRed < 1000) return null;
            _firmaRedEnviada = firmaActual;
            _ticksUltimoEnvioRed = ahora;

            return new
            {
                tipo = "estadoRed",
                red = new
                {
                    ipLocal,
                    puerto = _gestorRed.PuertoServidor,
                    codigoSala = CodificadorSalaTactica.GenerarCodigoInvitacion(ipLocal, _gestorRed.PuertoServidor, _gestorRed.ModalidadMultijugador),
                    salasLan = listaSalas,
                    conectados = _gestorRed.ClientesRemotosConectados + 1,
                    modalidad = _gestorRed.ModalidadMultijugador.ToString(),
                    equipoLocal = _gestorRed.EquipoLocal,
                    latencia = _gestorRed.LatenciaRttMs < 0 ? -1 : (int)Math.Round(_gestorRed.LatenciaRttMs),
                    activo = _gestorRed.EstaActivo,
                    errorConexion = _gestorRed.ErrorConexion,
                    estadoConexion = _gestorRed.EstadoConexion,
                    recuperando = _gestorRed.Recuperando,
                    jitterMs = (int)Math.Round(_gestorRed.JitterMs),
                    perdidaPct = _gestorRed.PerdidaPct,
                    versionProtocolo = GestorRedClienteServidor.VersionProtocoloActual,
                    idPartida = _gestorRed.IdPartida,
                    proximaPartidaId = _gestorRed.ProximaPartidaId,
                    buscando = _gestorRed.DescubrimientoActivo,
                    paquetes = listaPkts
                }
            };
        }

        // Mensaje de control con el avión, la pintura, el MMR y el estado del piloto local
        private void EnviarApariencia(JsonElement root)
        {
            if (!_gestorRed.EstaActivo || !root.TryGetProperty("personalizacion", out var dato)) return;
            string nave = LeerTexto(root, "nave", "NAVE_CONDOR_X");
            int color = LeerEntero(root, "color", 0x00dcff) & 0xffffff;
            if (!AparienciaRed.NaveValida(nave) || !AparienciaRed.IntentarNormalizar(dato.GetRawText(), out var contenido)) return;
            string firma = nave + ":" + color + ":" + contenido;
            if (firma == _ultimaAparienciaEnviada) return;
            _ultimaAparienciaEnviada = firma;
            string piloto = _nombrePiloto();
            _gestorRed.EnviarMensajeControl("APPEARANCE", piloto, piloto, TipoAeronave.F35_Lightning_II, nave, color, objetivo: contenido);
        }

        private void EnviarControl(string tipo, JsonElement root, string idEmisor = "")
        {
            string piloto = _nombrePiloto();
            _gestorRed.EnviarMensajeControl(tipo, string.IsNullOrEmpty(idEmisor) ? piloto : idEmisor, piloto, TipoAeronave.F35_Lightning_II,
                LeerTexto(root, "nave", "NAVE_CONDOR_X"), LeerEntero(root, "color", 0x00dcff), LeerBool(root, "listo"),
                LeerTexto(root, tipo is "COOP" or "COOPFIN" or "COOPREQ" or "TACTICAL" or "REVIVEREQ" or "REVIVE" or "SNAPSHOT" ? "contenido" : "objetivo"), LeerEntero(root, "dano"), LeerEntero(root, "mmr"),
                LeerTexto(root, "playerId"), LeerTexto(root, "consentimiento"), LeerTexto(root, "rondaClasificacion"));
            _ticksUltimoPaqueteEnviado = Environment.TickCount64;
        }

        private string ObtenerIpLocalCacheada()
        {
            long ahora = Environment.TickCount64;
            if (ahora - _ticksIpLocal > 5000)
            {
                _ipLocalCache = CodificadorSalaTactica.ObtenerIpLocalActiva();
                _ticksIpLocal = ahora;
            }
            return _ipLocalCache;
        }

        private static string LeerTexto(JsonElement root, string clave, string porDefecto = "")
            => root.TryGetProperty(clave, out JsonElement v) && v.ValueKind == JsonValueKind.String ? (v.GetString() ?? porDefecto) : porDefecto;

        private static int LeerEntero(JsonElement root, string clave, int porDefecto = 0)
            => root.TryGetProperty(clave, out JsonElement v) && v.ValueKind == JsonValueKind.Number ? (v.TryGetInt32(out int n) ? n : (int)Math.Round(v.GetDouble())) : porDefecto;

        private static float LeerDecimal(JsonElement root, string clave)
            => root.TryGetProperty(clave, out JsonElement v) && v.ValueKind == JsonValueKind.Number ? (float)v.GetDouble() : 0f;

        private static bool LeerBool(JsonElement root, string clave)
            => root.TryGetProperty(clave, out JsonElement v) && v.ValueKind == JsonValueKind.True;

        public void Dispose() => _gestorRed.Dispose();
    }
}
