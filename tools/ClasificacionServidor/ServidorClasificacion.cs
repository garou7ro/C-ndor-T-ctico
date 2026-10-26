using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace CondorTactico.Clasificacion;

public static class ServidorClasificacion
{
    public static WebApplication Crear(string[] args, string? ruta = null, string? claveAdmin = null, TimeProvider? reloj = null)
    {
        var builder = WebApplication.CreateBuilder(args);
        builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 32768);
        builder.Services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = 429;
            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(c => RateLimitPartition.GetFixedWindowLimiter(
                c.Connection.RemoteIpAddress?.ToString() ?? "local", _ => new FixedWindowRateLimiterOptions { PermitLimit = 120, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        });
        builder.Services.AddSingleton(_ => new AlmacenClasificacion(ruta ?? Environment.GetEnvironmentVariable("CONDOR_CLASIFICACION_DB") ?? "clasificacion.db", reloj));
        var app = builder.Build();
        var admin = claveAdmin ?? Environment.GetEnvironmentVariable("CONDOR_CLASIFICACION_ADMIN_TOKEN") ?? "";
        app.UseRateLimiter();
        app.Use(async (c, next) =>
        {
            // Se termina TLS en el servidor o en un proxy configurado; el despliegue público debe usar HTTPS.
            c.Response.Headers.CacheControl = "no-store";
            try { await next(c); }
            catch (ErrorApi e) { c.Response.StatusCode = e.Estado; await c.Response.WriteAsJsonAsync(new { mensaje = e.Message }); }
            catch (JsonException) { c.Response.StatusCode = 400; await c.Response.WriteAsJsonAsync(new { mensaje = "Solicitud JSON inválida." }); }
        });
        app.MapGet("/salud", (AlmacenClasificacion db) => Results.Ok(new { estado = "ok", version = 1, autoridad = "anfitriones autorizados" }));
        app.MapPost("/api/cuentas", (Credenciales c, AlmacenClasificacion db) => db.Registrar(c));
        app.MapPost("/api/sesiones", (Credenciales c, AlmacenClasificacion db) => db.IniciarSesion(c));
        app.MapDelete("/api/sesiones", (HttpContext c, AlmacenClasificacion db) => { db.CerrarSesion(Bearer(c)); return Results.NoContent(); });
        app.MapGet("/api/clasificacion", (AlmacenClasificacion db) => db.Clasificacion());
        app.MapPost("/api/consentimientos", (Consentir c, HttpContext h, AlmacenClasificacion db) => db.Consentir(Bearer(h), c));
        app.MapPost("/api/servidores", (AltaServidor c, HttpContext h, AlmacenClasificacion db) =>
        {
            if (admin.Length < 32 || !Igual(admin, h.Request.Headers["X-Admin-Token"].ToString())) throw new ErrorApi(401, "Administración no autorizada.");
            return db.AltaServidor(c);
        });
        app.MapDelete("/api/servidores/{id}", (string id, HttpContext h, AlmacenClasificacion db) =>
        {
            if (admin.Length < 32 || !Igual(admin, h.Request.Headers["X-Admin-Token"].ToString()))
                throw new ErrorApi(401, "Administración no autorizada.");
            db.RevocarServidor(id);
            return Results.NoContent();
        });
        app.MapPost("/api/rondas", async (HttpContext c, AlmacenClasificacion db) =>
        {
            var body = await Cuerpo(c); var host = db.VerificarFirma(c, body);
            return Results.Ok(db.IniciarRonda(host, JsonSerializer.Deserialize<InicioRonda>(body, JsonWeb) ?? throw new ErrorApi(400, "Falta la ronda.")));
        });
        app.MapPost("/api/rondas/{id}/final", async (string id, HttpContext c, AlmacenClasificacion db) =>
        {
            var body = await Cuerpo(c); var host = db.VerificarFirma(c, body);
            return Results.Ok(db.FinalizarRonda(host, id, JsonSerializer.Deserialize<FinRonda>(body, JsonWeb) ?? throw new ErrorApi(400, "Falta el resultado.")));
        });
        return app;
    }
    internal static readonly JsonSerializerOptions JsonWeb = new(JsonSerializerDefaults.Web);
    private static async Task<string> Cuerpo(HttpContext c) { using var r = new StreamReader(c.Request.Body, Encoding.UTF8); var s = await r.ReadToEndAsync(); if (s.Length > 32768) throw new ErrorApi(413, "Solicitud demasiado grande."); return s; }
    private static string Bearer(HttpContext c) { var v = c.Request.Headers.Authorization.ToString(); return v.StartsWith("Bearer ", StringComparison.Ordinal) ? v[7..] : ""; }
    internal static bool Igual(string a, string b) => CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b));
    public static string Firma(string clave, string metodo, string ruta, long fecha, string cuerpo) => Convert.ToHexString(HMACSHA256.HashData(Convert.FromHexString(clave), Encoding.UTF8.GetBytes($"{metodo}\n{ruta}\n{fecha}\n{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(cuerpo)))}")));
}
public sealed class ErrorApi(int estado, string mensaje) : Exception(mensaje) { public int Estado { get; } = estado; }
public sealed record Credenciales(string Usuario, string Contrasena, string? Nombre = null);
public sealed record Consentir(string RondaId);
public sealed record AltaServidor(string Nombre);
public sealed record Participante(string PlayerId, string Consentimiento, int Equipo = 1);
public sealed record InicioRonda(string RondaId, string Modalidad, List<Participante> Pilotos);
public sealed record ResultadoPiloto(string PlayerId, int Posicion, int Derribos, int Muertes);
public sealed record FinRonda(int DuracionSeg, List<ResultadoPiloto> Resultados);
