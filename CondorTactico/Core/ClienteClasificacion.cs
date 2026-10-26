using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace CondorTactico;

/// <summary>Integración opcional. La sesión remota no reutiliza contraseñas ni datos de la cuenta local.</summary>
public sealed class ClienteClasificacion : IDisposable
{
    private readonly HttpClient? http;
    private readonly SemaphoreSlim operaciones = new(1, 1);
    private readonly string servidorId, claveServidor;
    private string? token, playerId, nombre;
    private readonly string errorConfiguracion = "";
    public bool Configurado => http != null;
    public bool PuedePublicar => Configurado && servidorId.Length > 0 && System.Text.RegularExpressions.Regex.IsMatch(claveServidor, "^[A-Fa-f0-9]{64}$");
    private static readonly JsonSerializerOptions JsonWeb = new(JsonSerializerDefaults.Web);
    public ClienteClasificacion(string? url = null, HttpMessageHandler? handler = null)
    {
        servidorId = Environment.GetEnvironmentVariable("CONDOR_CLASIFICACION_SERVIDOR_ID") ?? "";
        claveServidor = Environment.GetEnvironmentVariable("CONDOR_CLASIFICACION_SERVIDOR_CLAVE") ?? "";
        url ??= Environment.GetEnvironmentVariable("CONDOR_CLASIFICACION_URL");
        if (string.IsNullOrWhiteSpace(url)) return;
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.UserInfo.Length > 0 || uri.Query.Length > 0 || uri.Fragment.Length > 0 || uri.AbsolutePath != "/" || (uri.Scheme != "https" && !(uri.Scheme == "http" && uri.IsLoopback)))
        { errorConfiguracion = "La clasificación requiere una URL HTTPS sin credenciales ni ruta. HTTP solo se permite en loopback."; return; }
        http = handler == null ? new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }) : new HttpClient(handler); http.BaseAddress = uri; http.Timeout = TimeSpan.FromSeconds(10);
    }
    public async Task<object?> ProcesarAsync(string accion, JsonElement root, CancellationToken cancelacion = default)
    {
        if (!accion.StartsWith("clasificacion", StringComparison.Ordinal)) return null;
        await operaciones.WaitAsync(cancelacion);
        try { return await ProcesarInternoAsync(accion, root, cancelacion); }
        finally { operaciones.Release(); }
    }
    private async Task<object?> ProcesarInternoAsync(string accion, JsonElement root, CancellationToken cancelacion)
    {
        if (!accion.StartsWith("clasificacion", StringComparison.Ordinal)) return null;
        if (accion == "clasificacionEstado") return Respuesta(accion, true, errorConfiguracion.Length > 0 ? errorConfiguracion : Configurado ? "Clasificación remota disponible; participar requiere consentimiento." : "Clasificación remota no configurada.", null);
        if (!Configurado) return Respuesta(accion, false, errorConfiguracion.Length > 0 ? errorConfiguracion : "La clasificación remota no está configurada.", null);
        try
        {
            object? datos;
            switch (accion)
            {
                case "clasificacionRegistrar":
                case "clasificacionIniciarSesion":
                    var auth = await Peticion(HttpMethod.Post, accion == "clasificacionRegistrar" ? "/api/cuentas" : "/api/sesiones", new { usuario = Texto(root, "usuario"), contrasena = Texto(root, "contrasena"), nombre = Texto(root, "nombre") }, false, false, cancelacion);
                    token = auth.GetProperty("token").GetString(); playerId = auth.GetProperty("playerId").GetString(); nombre = auth.GetProperty("nombre").GetString();
                    datos = new { playerId, nombre }; break;
                case "clasificacionCerrarSesion":
                    try { if (token != null) await Peticion(HttpMethod.Delete, "/api/sesiones", null, true, false, cancelacion); } finally { token = playerId = nombre = null; }
                    datos = null; break;
                case "clasificacionConsultar": datos = await Peticion(HttpMethod.Get, "/api/clasificacion", null, false, false, cancelacion); break;
                case "clasificacionConsentir":
                    datos = await Peticion(HttpMethod.Post, "/api/consentimientos", new { rondaId = Texto(root, "rondaId") }, true, false, cancelacion); break;
                case "clasificacionIniciarRonda":
                    datos = await Peticion(HttpMethod.Post, "/api/rondas", new { rondaId = Texto(root, "rondaId"), modalidad = Texto(root, "modalidad"), pilotos = root.GetProperty("pilotos") }, false, true, cancelacion); break;
                case "clasificacionFinalizarRonda":
                    string ronda = Texto(root, "rondaId"); if (!System.Text.RegularExpressions.Regex.IsMatch(ronda, @"^[A-Za-z0-9:_\-]{1,96}$")) throw new InvalidOperationException("Ronda inválida.");
                    datos = await Peticion(HttpMethod.Post, "/api/rondas/" + ronda + "/final", new { duracionSeg = root.GetProperty("duracionSeg"), resultados = root.GetProperty("resultados") }, false, true, cancelacion); break;
                default: return Respuesta(accion, false, "Acción de clasificación desconocida.", null);
            }
            return Respuesta(accion, true, "Operación de clasificación completada.", datos);
        }
        catch (OperationCanceledException) { return Respuesta(accion, false, "No se recibió respuesta de la clasificación a tiempo.", null); }
        catch (HttpRequestException) { return Respuesta(accion, false, "No se pudo conectar con la clasificación. Tu progreso local se conserva.", null); }
        catch (Exception ex) when (ex is InvalidOperationException or JsonException or KeyNotFoundException or FormatException)
        { return Respuesta(accion, false, ex is InvalidOperationException ? ex.Message : "Respuesta o solicitud de clasificación inválida.", null); }
    }
    private object Respuesta(string accion, bool ok, string mensaje, object? datos) => new { tipo = "clasificacion", accion, ok, mensaje, configurado = Configurado, puedePublicar = PuedePublicar, sesion = playerId == null ? null : new { id = playerId, nombre }, datos };
    private async Task<JsonElement> Peticion(HttpMethod method, string path, object? data, bool sesion, bool firma, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(method, path);
        string body = data == null ? "" : JsonSerializer.Serialize(data, JsonWeb);
        if (data != null) req.Content = new StringContent(body, Encoding.UTF8, "application/json");
        if (sesion) { if (token == null) throw new InvalidOperationException("Inicia sesión en tu cuenta remota para consentir."); req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token); }
        if (firma)
        {
            if (!PuedePublicar) throw new InvalidOperationException("Este anfitrión no está autorizado para publicar clasificación.");
            long fecha = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            string canonical = $"{method.Method}\n{path}\n{fecha}\n{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(body)))}";
            req.Headers.Add("X-Servidor", servidorId); req.Headers.Add("X-Fecha", fecha.ToString(System.Globalization.CultureInfo.InvariantCulture)); req.Headers.Add("X-Firma", Convert.ToHexString(HMACSHA256.HashData(Convert.FromHexString(claveServidor), Encoding.UTF8.GetBytes(canonical))));
        }
        using var res = await http!.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
        if (res.Content.Headers.ContentLength > 1024 * 1024) throw new InvalidOperationException("Respuesta de clasificación demasiado grande.");
        using var stream = await res.Content.ReadAsStreamAsync(ct);
        using var buffer = new System.IO.MemoryStream();
        byte[] bloque = new byte[8192];
        int leidos;
        while ((leidos = await stream.ReadAsync(bloque.AsMemory(), ct)) > 0)
        {
            if (buffer.Length + leidos > 1024 * 1024) throw new InvalidOperationException("Respuesta de clasificación demasiado grande.");
            buffer.Write(bloque, 0, leidos);
        }
        string text = Encoding.UTF8.GetString(buffer.ToArray());
        if (!res.IsSuccessStatusCode)
        {
            string mensaje = "El servicio rechazó la operación (" + (int)res.StatusCode + ").";
            try { var d = JsonSerializer.Deserialize<JsonElement>(text); if (d.TryGetProperty("mensaje", out var m)) mensaje = m.GetString() ?? mensaje; } catch (JsonException) { }
            throw new InvalidOperationException(mensaje);
        }
        return string.IsNullOrEmpty(text) ? JsonSerializer.SerializeToElement(new { }) : JsonSerializer.Deserialize<JsonElement>(text);
    }
    private static string Texto(JsonElement r, string n) => r.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";
    public void Dispose() => http?.Dispose();
}
