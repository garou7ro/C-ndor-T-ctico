using CondorTactico;
using System.Net;
using System.Net.Sockets;
using System.Text.Json;

static partial class Pruebas
{
    static PaqueteRedAeronave Apariencia(string texto, string nave = "NAVE_B2", int color = 0xc56c39)
    {
        var p = Paquete("APPEARANCE", "IDENTIDAD_FALSA");
        p.NaveId = nave; p.ColorSkin = color;
        p.Objetivo = JsonSerializer.Serialize(new { esquema = "ESQUEMA_VECTOR", sticker = "STICKER_CONDOR", texto });
        return p;
    }

    static async Task ProbarApariencias()
    {
        Exigir(AparienciaRed.IntentarNormalizar("{\"texto\":\"  Ｃóndor\\t\\u202e 07 <x>  \"}", out var limpio)
            && JsonDocument.Parse(limpio).RootElement.GetProperty("texto").GetString() == "Cóndor 07 x", "apariencia normaliza Unicode, espacios, controles y marcado");
        Exigir(new[] { "[]", "null", "{\"texto\":12}", "{\"texto\":\"a\",\"texto\":\"b\"}", "{\"esquema\":\"TRUCO\"}", "{\"sticker\":\"TRUCO\"}", "{\"url\":\"https://ejemplo.invalid\"}", new string('x', 513) }
            .All(valor => !AparienciaRed.IntentarNormalizar(valor, out _)), "apariencia rechaza campos ajenos, duplicados, IDs y tamaños inválidos");
        Exigir(AparienciaRed.IntentarNormalizar(Apariencia(new string('Á', 30)).Objetivo, out var corto)
            && JsonDocument.Parse(corto).RootElement.GetProperty("texto").GetString()!.EnumerateRunes().Count() == 18, "inscripción de red conserva el límite de dieciocho caracteres");
        Exigir(AparienciaRed.IntentarNormalizar(Apariencia("A\ufeffB\u0085C ↀ ௰").Objetivo, out var unicode)
            && JsonDocument.Parse(unicode).RootElement.GetProperty("texto").GetString() == "A BC ↀ ௰", "espacios Unicode y categorías numéricas coinciden con tienda y persistencia");
        var serializado = Apariencia("ALA 01").Serializar();
        Exigir(PaqueteRedAeronave.IntentarDeserializar(serializado, out var recuperada) && recuperada.NaveId == "NAVE_B2" && recuperada.ColorSkin == 0xc56c39 && recuperada.Objetivo.Contains("ALA 01"), "apariencia completa sobre el protocolo v2 existente");
        var partes = serializado.Split('|'); partes[12] = "NAVE_INEXISTENTE";
        Exigir(!PaqueteRedAeronave.IntentarDeserializar(string.Join('|', partes), out _), "apariencia no admite naves desconocidas");
        Exigir(Paquete("STATE").Serializar().Split('|').Length == 28 && Paquete("FIRE").Serializar().Split('|').Length == 28, "STATE y FIRE no incorporan campos cosméticos ni tráfico adicional");

        using var reserva = new UdpClient(new IPEndPoint(IPAddress.Loopback, 0));
        int puerto = ((IPEndPoint)reserva.Client.LocalEndPoint!).Port; reserva.Close();
        using var host = new GestorRedClienteServidor { IdPilotoLocal = "ARTE_HOST", ModalidadMultijugador = ModalidadPartida.Multijugador_Deathmatch };
        host.IniciarArquitectura(ModoRedJuego.Servidor_Host_Online, "127.0.0.1", puerto);
        host.TransmitirPaquete(Apariencia("HOST ORIGINAL"));
        using var proxy = new Proxy(puerto) { PerderWelcome = true };
        using var cliente = new GestorRedClienteServidor { IdPilotoLocal = "ARTE_CLIENTE" };
        cliente.IniciarArquitectura(ModoRedJuego.Cliente_Remoto_Online, "127.0.0.1", proxy.Puerto);
        cliente.TransmitirPaquete(Paquete("JOIN", "ARTE_CLIENTE"));
        await Esperar(host, "JOIN");
        var entrada = await Esperar(cliente, "APPEARANCE");
        Exigir(proxy.WelcomePerdido && entrada.Any(p => p.TipoMensaje == "APPEARANCE" && p.NombrePiloto == "ARTE_HOST" && p.EsHost && p.Objetivo.Contains("HOST ORIGINAL")), "entrada tardía recupera apariencia del anfitrión incluso perdiendo WELCOME");

        proxy.PerderApariencia = true;
        cliente.TransmitirPaquete(Apariencia("CLIENTE ORIGINAL", "NAVE_F35", 0));
        var recibidos = await Esperar(host, "APPEARANCE");
        Exigir(proxy.AparienciaPerdida && recibidos.Any(p => p.TipoMensaje == "APPEARANCE" && p.NombrePiloto == "ARTE_CLIENTE" && p.IdAeronave == "ARTE_CLIENTE" && !p.EsHost && p.ColorSkin == 0), "apariencia fiable conserva negro y sustituye la identidad falsa por la autenticada");

        proxy.RetenerApariencia = true;
        cliente.TransmitirPaquete(Apariencia("CLIENTE ANTIGUO"));
        await Task.Delay(60);
        cliente.TransmitirPaquete(Apariencia("CLIENTE NUEVO"));
        var nueva = await Esperar(host, "APPEARANCE");
        await proxy.LiberarApariencia(); await Task.Delay(120);
        nueva.AddRange(Extraer(host));
        Exigir(proxy.AparienciaRetenida && nueva.Any(p => p.Objetivo?.Contains("CLIENTE NUEVO") == true) && !nueva.Any(p => p.Objetivo?.Contains("CLIENTE ANTIGUO") == true), "anfitrión ignora apariencia atrasada después de recibir una más reciente");

        proxy.RetenerApariencia = true;
        host.TransmitirPaquete(Apariencia("HOST ANTIGUO"));
        await Task.Delay(60);
        host.TransmitirPaquete(Apariencia("HOST NUEVO"));
        var nuevaHost = await Esperar(cliente, "APPEARANCE");
        await proxy.LiberarApariencia(); await Task.Delay(120);
        nuevaHost.AddRange(Extraer(cliente));
        Exigir(nuevaHost.Any(p => p.Objetivo?.Contains("HOST NUEVO") == true) && !nuevaHost.Any(p => p.Objetivo?.Contains("HOST ANTIGUO") == true), "cliente ignora apariencia atrasada del anfitrión");

        using var tardio = new GestorRedClienteServidor { IdPilotoLocal = "ARTE_TARDIO" };
        tardio.IniciarArquitectura(ModoRedJuego.Cliente_Remoto_Online, "127.0.0.1", puerto);
        tardio.TransmitirPaquete(Paquete("JOIN", "ARTE_TARDIO"));
        await Esperar(host, "JOIN");
        var cache = await Esperar(tardio, "APPEARANCE"); await Task.Delay(120); cache.AddRange(Extraer(tardio));
        Exigir(cache.Count(p => p.TipoMensaje == "APPEARANCE") == 2 && cache.Any(p => p.NombrePiloto == "ARTE_CLIENTE" && !p.EsHost && p.Objetivo.Contains("CLIENTE NUEVO")) && cache.Any(p => p.NombrePiloto == "ARTE_HOST" && p.EsHost), "nuevo participante recibe las últimas apariencias y sus autores correctos");

        using (var puente = new PuenteRedJuego(() => "ARTE_PUENTE"))
        {
            using var solicitud = JsonDocument.Parse(JsonSerializer.Serialize(new { codigo = CodificadorSalaTactica.GenerarCodigoInvitacion("127.0.0.1", puerto, ModalidadPartida.Multijugador_Deathmatch) }));
            puente.Procesar("unirseConCodigo", solicitud.RootElement, out _);
            await Esperar(host, "JOIN");
            using var presencia = JsonDocument.Parse(JsonSerializer.Serialize(new { nave = "NAVE_J20", color = 0x9568f5, personalizacion = new { esquema = "ESQUEMA_AURORA", sticker = "STICKER_INTI", texto = "PILOTO 04" } }));
            puente.Procesar("presenciaRed", presencia.RootElement, out _);
            var puenteRecibido = await Esperar(host, "APPEARANCE");
            Exigir(puenteRecibido.Any(p => p.TipoMensaje == "APPEARANCE" && p.NombrePiloto == "ARTE_PUENTE" && p.NaveId == "NAVE_J20" && p.ColorSkin == 0x9568f5 && p.Objetivo.Contains("PILOTO 04")), "puente publica la personalización de la presencia autenticada");
            puente.Procesar("presenciaRed", presencia.RootElement, out _);
            await Task.Delay(150);
            Exigir(!Extraer(host).Any(p => p.TipoMensaje == "APPEARANCE"), "latidos de presencia no repiten una apariencia ya enviada");
        }

        // Una orden retenida de la ronda anterior se descarta al arrancar. La nueva ronda debe reenviar la elección local.
        Extraer(cliente);
        proxy.RetenerApariencia = true;
        cliente.TransmitirPaquete(Apariencia("CLIENTE RONDA"));
        await Task.Delay(60);
        // La apariencia reenviada por el anfitrión adelantará a su START perdido.
        proxy.PerderStart = true;
        host.EnviarMensajeControl("START", "ARTE_HOST", "ARTE_HOST", TipoAeronave.F35_Lightning_II);
        var iniciada = await Esperar(cliente, "START");
        var ronda = await Esperar(host, "APPEARANCE");
        await proxy.LiberarApariencia();
        Exigir(ronda.Any(p => p.TipoMensaje == "APPEARANCE" && p.Objetivo.Contains("CLIENTE RONDA") && p.Ronda == 1), "START reenvía la apariencia local aunque su orden anterior no llegara");
        await Task.Delay(250); iniciada.AddRange(Extraer(cliente));
        Exigir(proxy.StartPerdido && proxy.AparienciaAdelantoStart
            && iniciada.Any(p => p.TipoMensaje == "APPEARANCE" && p.NombrePiloto == "ARTE_HOST" && p.Ronda == 1 && p.Objetivo.Contains("HOST NUEVO"))
            && !iniciada.Any(p => p.TipoMensaje == "APPEARANCE" && p.Ronda == 0), "APPEARANCE que adelanta a START se retransmite y sobrevive a la limpieza de ronda");

        proxy.Bloqueado = true; await Task.Delay(2600); proxy.Bloqueado = false;
        var reanudado = await Esperar(cliente, "RESUMED"); await Task.Delay(180); reanudado.AddRange(Extraer(cliente));
        Exigir(reanudado.Any(p => p.TipoMensaje == "APPEARANCE" && p.NombrePiloto == "ARTE_HOST" && p.Objetivo.Contains("HOST NUEVO")), "reconexión restaura las apariencias del anfitrión y sus compañeros");

        host.Detener(); host.IniciarArquitectura(ModoRedJuego.Servidor_Host_Online, "127.0.0.1", puerto);
        using var limpioSesion = new GestorRedClienteServidor { IdPilotoLocal = "ARTE_LIMPIO" };
        limpioSesion.IniciarArquitectura(ModoRedJuego.Cliente_Remoto_Online, "127.0.0.1", puerto);
        limpioSesion.TransmitirPaquete(Paquete("JOIN", "ARTE_LIMPIO"));
        await Esperar(host, "JOIN"); await Task.Delay(180);
        Exigir(!Extraer(limpioSesion).Any(p => p.TipoMensaje == "APPEARANCE"), "nueva sala no hereda apariencias de la sesión anterior");
    }
}
