using CondorTactico;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;

static partial class Pruebas
{
    static int total;
    static void Exigir(bool ok, string nombre) { if (!ok) throw new Exception(nombre); Console.WriteLine("OK " + nombre); total++; }
    static PaqueteRedAeronave Paquete(string tipo, string id = "CLIENTE") => new() { TipoMensaje = tipo, IdAeronave = id, NombrePiloto = id, Vida = 100, Equipo = 2, Qw = 1 };
    static List<PaqueteRedAeronave> Extraer(GestorRedClienteServidor red) { var l = new List<PaqueteRedAeronave>(); red.ExtraerPaquetesRecibidos(l); return l; }
    static async Task<List<PaqueteRedAeronave>> Esperar(GestorRedClienteServidor red, string tipo)
    {
        var resultado = new List<PaqueteRedAeronave>();
        for (int i = 0; i < 60; i++) { resultado.AddRange(Extraer(red)); if (resultado.Any(p => p.TipoMensaje == tipo)) return resultado; await Task.Delay(50); }
        throw new Exception("Timeout esperando " + tipo);
    }
    public static async Task Main()
    {
        using var reserva = new UdpClient(new IPEndPoint(IPAddress.Loopback, 0));
        int puerto = ((IPEndPoint)reserva.Client.LocalEndPoint!).Port; reserva.Close();
        using var host = new GestorRedClienteServidor { IdPilotoLocal = "HOST", PasswordSala = "clave", ModalidadMultijugador = ModalidadPartida.Multijugador_Deathmatch };
        host.IniciarArquitectura(ModoRedJuego.Servidor_Host_Online, "127.0.0.1", puerto);
        using var ajeno = new UdpClient(0);
        await ajeno.SendAsync(Encoding.UTF8.GetBytes(Paquete("START", "HOST").Serializar()), new IPEndPoint(IPAddress.Loopback, puerto));
        await Task.Delay(100); Exigir(Extraer(host).Count == 0, "datagrama sin autenticar no suplanta host");
        var mal = Paquete("STATE").Serializar().Split('|'); mal[4] = "NaN";
        Exigir(!PaqueteRedAeronave.IntentarDeserializar(string.Join('|', mal), out _), "NaN rechazado");
        mal[4] = "Infinity"; Exigir(!PaqueteRedAeronave.IntentarDeserializar(string.Join('|', mal), out _), "Infinity rechazado antes de clamp");
        mal[4] = "-Infinity"; Exigir(!PaqueteRedAeronave.IntentarDeserializar(string.Join('|', mal), out _), "-Infinity rechazado antes de clamp");
        var grande = Paquete("SCORE"); grande.Objetivo = string.Join(';', Enumerable.Range(1, 8).Select(i => Uri.EscapeDataString("ÁÉÍÓÚÑáéíóúñ" + i.ToString("D4")) + ":12:3"));
        Exigir(PaqueteRedAeronave.IntentarDeserializar(grande.Serializar(), out var leido) && grande.Objetivo == leido.Objetivo, "marcador Unicode completo");
        using var proxy = new Proxy(puerto);
        using var cliente = new GestorRedClienteServidor { IdPilotoLocal = "CLIENTE" };
        cliente.IniciarArquitectura(ModoRedJuego.Cliente_Remoto_Online, "127.0.0.1", proxy.Puerto);
        proxy.PerderWelcome = true;
        var join = Paquete("JOIN", "CLIENTE:::PASS=clave"); join.NombrePiloto = "CLIENTE"; cliente.TransmitirPaquete(join);
        Exigir((await Esperar(host, "JOIN")).Any(p => p.NombrePiloto == "CLIENTE" && !p.EsHost), "handshake privado válido");
        await Task.Delay(600);
        Exigir(proxy.WelcomePerdido, "handshake recupera WELCOME perdido");
        host.EnviarMensajeControl("LOBBY", "HOST", "HOST", TipoAeronave.F35_Lightning_II);
        Exigir((await Esperar(cliente, "LOBBY")).Any(p => p.EsHost), "control host usa socket servidor y marca autoridad");
        proxy.PerderStart = true;
        host.EnviarMensajeControl("START", "HOST", "HOST", TipoAeronave.F35_Lightning_II);
        Exigir((await Esperar(cliente, "START")).Count(p => p.TipoMensaje == "START") == 1 && proxy.StartPerdido, "START recuperado tras pérdida UDP");
        proxy.DuplicarHit = true;
        cliente.EnviarMensajeControl("HIT", "CLIENTE", "CLIENTE", TipoAeronave.F35_Lightning_II, objetivo: "HOST", dano: 20);
        var hits = await Esperar(host, "HIT"); await Task.Delay(350); hits.AddRange(Extraer(host));
        Exigir(hits.Count(p => p.TipoMensaje == "HIT") == 1, "HIT duplicado se aplica una vez");
        Exigir(cliente.LatenciaRttMs >= 0, "RTT procede de ACK autenticado");
        cliente.EnviarMensajeControl("END", "HOST", "HOST", TipoAeronave.F35_Lightning_II);
        await Task.Delay(150); Exigir(!Extraer(host).Any(p => p.TipoMensaje == "END"), "invitado no emite END");
        using var duplicado = new GestorRedClienteServidor { IdPilotoLocal = "CLIENTE" };
        duplicado.IniciarArquitectura(ModoRedJuego.Cliente_Remoto_Online, "127.0.0.1", puerto); duplicado.TransmitirPaquete(join);
        Exigir((await Esperar(duplicado, "DENIED_NAME")).Any(), "nombre repetido rechazado sin secuestrar endpoint");
        host.EnviarMensajeControl("END", "HOST", "HOST", TipoAeronave.F35_Lightning_II);
        await Esperar(cliente, "END");
        host.EnviarMensajeControl("START", "HOST", "HOST", TipoAeronave.F35_Lightning_II);
        await Esperar(cliente, "START");
        // Dejar FIN pendiente en la cola; START de revancha debe eliminarlo antes del próximo tic UI.
        host.EnviarMensajeControl("COOPFIN", "HOST", "HOST", TipoAeronave.F35_Lightning_II, objetivo: "{fin:true}");
        await Task.Delay(150);
        host.EnviarMensajeControl("START", "HOST", "HOST", TipoAeronave.F35_Lightning_II);
        await Task.Delay(150);
        var loteNuevaRonda = await Esperar(cliente, "START");
        Exigir(!loteNuevaRonda.Any(p => p.TipoMensaje == "COOPFIN") && loteNuevaRonda.All(p => p.Ronda == 3), "lote de revancha purga final cooperativo anterior");
        await proxy.RepetirEnd(); await Task.Delay(150);
        Exigir(!Extraer(cliente).Any(p => p.TipoMensaje == "END"), "END de ronda anterior rechazado");
        Exigir(cliente.ProximaPartidaId == host.ProximaPartidaId, "próxima ronda coincide entre anfitrión e invitado");
        // Fixtures públicas para probar transporte; no se usan como consentimiento ante ninguna API.
        using var participante = new PuenteRedJuego(() => "CLASIF");
        using var solicitud = JsonDocument.Parse(JsonSerializer.Serialize(new { codigo = CodificadorSalaTactica.GenerarCodigoInvitacion("127.0.0.1", puerto, ModalidadPartida.Multijugador_Deathmatch), password = "clave" }));
        participante.Procesar("unirseConCodigo", solicitud.RootElement, out _);
        await Esperar(host, "JOIN"); await Task.Delay(100);
        Exigir(participante.Gestor.ProximaPartidaId == host.ProximaPartidaId, "invitado tardío adopta ronda actual desde handshake");
        using var presencia = JsonDocument.Parse(JsonSerializer.Serialize(new { playerId = "fixture-player", consentimiento = "fixture-consent", rondaClasificacion = host.ProximaPartidaId }));
        participante.Procesar("presenciaRed", presencia.RootElement, out _);
        var metadata = (await Esperar(host, "LOBBY")).Last(p => p.NombrePiloto == "CLASIF" && p.TipoMensaje == "LOBBY");
        Exigir(metadata.PlayerId == "fixture-player" && metadata.Consentimiento == "fixture-consent" && metadata.RondaClasificacion == host.ProximaPartidaId, "metadata pública preservada de UI a anfitrión autenticado");
        host.EnviarMensajeControl("LOBBY", "HOST", "HOST", TipoAeronave.F35_Lightning_II, playerId: "fixture-host", consentimiento: "fixture-consent-host", rondaClasificacion: host.ProximaPartidaId);
        await Task.Delay(150);
        var estadoPublico = JsonSerializer.SerializeToElement(participante.ConstruirEstadoRed());
        var redPublica = estadoPublico.GetProperty("red");
        Exigir(redPublica.GetProperty("proximaPartidaId").GetString() == host.ProximaPartidaId && redPublica.GetProperty("paquetes").EnumerateArray().Any(p => p.GetProperty("playerId").GetString() == "fixture-host" && p.GetProperty("consentimiento").GetString() == "fixture-consent-host"), "puente publica IDs y consentimiento sin bearer");
        string identidadPartida = cliente.IdPartida;
        proxy.Bloqueado = true;
        await Task.Delay(2600);
        Exigir(cliente.Recuperando && cliente.EstadoConexion == "recuperando", "interrupción breve activa recuperación automática");
        proxy.PerderResumed = true; proxy.Bloqueado = false;
        var recuperado = await Esperar(cliente, "RESUMED");
        Exigir(!cliente.Recuperando && cliente.IdPartida == identidadPartida && recuperado.Any(p => p.EsHost), "reconexión conserva identidad sesión y ronda");
        Exigir(proxy.ResumedPerdido, "reconexión reintenta respuesta perdida");
        Exigir((await Esperar(host, "RESUMED")).Any(p => p.NombrePiloto == "CLIENTE"), "anfitrión recibe solicitud de instantánea al recuperar");
        host.EnviarMensajeControl("SNAPSHOT", "HOST", "HOST", TipoAeronave.F35_Lightning_II, objetivo: "{destino:CLIENTE,tiempo:100}");
        Exigir((await Esperar(cliente, "SNAPSHOT")).Any(p => p.EsHost && p.Objetivo.Contains("CLIENTE")), "instantánea fiable del anfitrión restaura estado");
        cliente.EnviarMensajeControl("TACTICAL", "CLIENTE", "CLIENTE", TipoAeronave.F35_Lightning_II, objetivo: "{tipo:ayuda}");
        Exigir((await Esperar(host, "TACTICAL")).Any(p => p.NombrePiloto == "CLIENTE" && !p.EsHost), "señal táctica conserva identidad autenticada");
        cliente.EnviarMensajeControl("REVIVE", "CLIENTE", "CLIENTE", TipoAeronave.F35_Lightning_II, objetivo: "CLIENTE");
        await Task.Delay(150); Exigir(!Extraer(host).Any(p => p.TipoMensaje == "REVIVE"), "invitado no autoriza recuperación de compañero");
        host.EnviarMensajeControl("REVIVE", "HOST", "HOST", TipoAeronave.F35_Lightning_II, objetivo: "CLIENTE");
        Exigir((await Esperar(cliente, "REVIVE")).Any(p => p.EsHost), "recuperación autorizada por anfitrión");
        Exigir(cliente.JitterMs >= 0 && cliente.PerdidaPct >= 0 && cliente.PerdidaPct <= 100, "diagnósticos RTT jitter y reintentos válidos");
        host.EnviarMensajeControl("LOBBY", "HOST", "HOST", TipoAeronave.F35_Lightning_II);
        await Task.Delay(100); cliente.Detener();
        Exigir(Extraer(cliente).Count == 0, "cierre vacía cola de sesión");
        await ProbarApariencias();
        Console.WriteLine($"{total} comprobaciones de red aprobadas");
    }
    sealed class Proxy : IDisposable
    {
        readonly UdpClient socket = new(new IPEndPoint(IPAddress.Loopback, 0));
        readonly IPEndPoint servidor;
        IPEndPoint? cliente;
        readonly CancellationTokenSource cts = new();
        readonly Task bucle;
        byte[]? end, aparienciaRetenida;
        IPEndPoint? destinoApariencia;
        public bool PerderStart, StartPerdido, DuplicarHit, PerderWelcome, WelcomePerdido, Bloqueado, PerderResumed, ResumedPerdido;
        public bool PerderApariencia, AparienciaPerdida, RetenerApariencia, AparienciaRetenida;
        public bool AparienciaAdelantoStart;
        bool startPendiente;
        public int Puerto => ((IPEndPoint)socket.Client.LocalEndPoint!).Port;
        public Proxy(int puerto) { servidor = new(IPAddress.Loopback, puerto); bucle = Bucle(); }
        async Task Bucle()
        {
            try { while (!cts.IsCancellationRequested)
            {
                var r = await socket.ReceiveAsync(cts.Token);
                bool desdeHost = r.RemoteEndPoint.Equals(servidor);
                if (!desdeHost) cliente = r.RemoteEndPoint;
                if (cliente == null) continue;
                if (Bloqueado) continue;
                using var doc = JsonDocument.Parse(r.Buffer);
                if (desdeHost && PerderResumed && doc.RootElement.GetProperty("Tipo").GetString() == "RESUMED") { PerderResumed = false; ResumedPerdido = true; continue; }
                if (desdeHost && PerderWelcome && doc.RootElement.GetProperty("Tipo").GetString() == "WELCOME") { PerderWelcome = false; WelcomePerdido = true; continue; }
                string dato = doc.RootElement.TryGetProperty("Dato", out var d) ? d.GetString() ?? "" : "";
                if (desdeHost && dato.StartsWith("END|")) end = r.Buffer;
                if (desdeHost && PerderStart && dato.StartsWith("START|")) { PerderStart = false; StartPerdido = true; startPendiente = true; continue; }
                if (desdeHost && dato.StartsWith("APPEARANCE|") && startPendiente) AparienciaAdelantoStart = true;
                if (desdeHost && dato.StartsWith("START|")) startPendiente = false;
                var destino = desdeHost ? cliente : servidor;
                if (dato.StartsWith("APPEARANCE|") && PerderApariencia) { PerderApariencia = false; AparienciaPerdida = true; continue; }
                if (dato.StartsWith("APPEARANCE|") && RetenerApariencia) { RetenerApariencia = false; AparienciaRetenida = true; aparienciaRetenida = r.Buffer; destinoApariencia = destino; continue; }
                // Retiene también los reintentos del mismo sobre hasta que la prueba lo libere.
                if (aparienciaRetenida != null && r.Buffer.AsSpan().SequenceEqual(aparienciaRetenida)) continue;
                await socket.SendAsync(r.Buffer, destino);
                if (!desdeHost && DuplicarHit && dato.StartsWith("HIT|")) await socket.SendAsync(r.Buffer, destino);
            }} catch (OperationCanceledException) { } catch (ObjectDisposedException) { }
        }
        public async Task LiberarApariencia()
        {
            var contenido = aparienciaRetenida; var destino = destinoApariencia;
            aparienciaRetenida = null; destinoApariencia = null;
            if (contenido != null && destino != null) await socket.SendAsync(contenido, destino);
        }
        public async Task RepetirEnd() { if (end != null && cliente != null) await socket.SendAsync(end, cliente); }
        public void Dispose() { cts.Cancel(); socket.Dispose(); try { bucle.Wait(1000); } catch { } cts.Dispose(); }
    }
}
