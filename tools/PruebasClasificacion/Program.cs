using CondorTactico;
using CondorTactico.Clasificacion;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.DependencyInjection;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

var ruta = Path.Combine(Path.GetTempPath(), "condor-ranking-tests-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(ruta);
var reloj = new Reloj(); string admin = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
var app = ServidorClasificacion.Crear(["--Logging:LogLevel:Default=Warning"], Path.Combine(ruta, "ranking.db"), admin, reloj); app.Urls.Add("http://127.0.0.1:0");
int count = 0; await app.StartAsync();
try
{
    var url = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single();
    using var http = new HttpClient { BaseAddress = new Uri(url) };
    var web = new JsonSerializerOptions(JsonSerializerDefaults.Web);
    void Check(bool ok, string text) { if (!ok) throw new Exception(text); count++; Console.WriteLine("PASS " + text); }
    async Task<(int, JsonElement)> Request(HttpMethod method, string path, object? body = null, string? bearer = null, string? host = null, string? key = null, bool adminRequest = false, long? fecha = null)
    {
        using var r = new HttpRequestMessage(method, path); string s = body == null ? "" : JsonSerializer.Serialize(body, web); if (body != null) r.Content = new StringContent(s, Encoding.UTF8, "application/json"); if (bearer != null) r.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer); if (adminRequest) r.Headers.Add("X-Admin-Token", admin);
        if (host != null) { long t = fecha ?? reloj.GetUtcNow().ToUnixTimeSeconds(); r.Headers.Add("X-Servidor", host); r.Headers.Add("X-Fecha", t.ToString()); r.Headers.Add("X-Firma", ServidorClasificacion.Firma(key!, method.Method, path, t, s)); }
        using var res = await http.SendAsync(r); string text = await res.Content.ReadAsStringAsync(); return ((int)res.StatusCode, string.IsNullOrEmpty(text) ? JsonSerializer.SerializeToElement(new { }) : JsonSerializer.Deserialize<JsonElement>(text));
    }
    var salud = await Request(HttpMethod.Get, "/salud"); Check(salud.Item1 == 200, "salud HTTP real");
    Check((await Request(HttpMethod.Post, "/api/servidores", new { nombre = "host" })).Item1 == 401, "alta host exige administración");
    var a = (await Request(HttpMethod.Post, "/api/cuentas", new { usuario = "piloto_a", contrasena = "Clave-prueba-A", nombre = "Piloto Á" })).Item2;
    var b = (await Request(HttpMethod.Post, "/api/cuentas", new { usuario = "piloto_b", contrasena = "Clave-prueba-B", nombre = "Piloto Ñ" })).Item2;
    string aid = a.GetProperty("playerId").GetString()!, bid = b.GetProperty("playerId").GetString()!, at = a.GetProperty("token").GetString()!, bt = b.GetProperty("token").GetString()!;
    Check(aid != bid && at != bt, "cuentas con identidad y sesión independientes");
    Check((await Request(HttpMethod.Post, "/api/sesiones", new { usuario = "piloto_a", contrasena = "incorrecta" })).Item1 == 401, "contraseña incorrecta rechazada");
    const string round = "0123456789abcdef0123456789abcdef:1";
    Check((await Request(HttpMethod.Post, "/api/consentimientos", new { rondaId = round })).Item1 == 401, "consentimiento requiere sesión");
    var ca = (await Request(HttpMethod.Post, "/api/consentimientos", new { rondaId = round }, at)).Item2.GetProperty("consentimiento").GetString()!;
    var cb = (await Request(HttpMethod.Post, "/api/consentimientos", new { rondaId = round }, bt)).Item2.GetProperty("consentimiento").GetString()!;
    var host = (await Request(HttpMethod.Post, "/api/servidores", new { nombre = "Host autorizado" }, adminRequest: true)).Item2;
    string hid = host.GetProperty("serverId").GetString()!, key = host.GetProperty("clave").GetString()!;
    var inicio = new InicioRonda(round, "Multijugador_1v1", [new(aid, ca), new(bid, cb)]);
    Check((await Request(HttpMethod.Post, "/api/rondas", inicio, host: hid, key: new string('0', 64))).Item1 == 401, "firma host incorrecta rechazada");
    var sinConsent = new InicioRonda(round, "Multijugador_1v1", [new(aid, ca), new(bid, "inventado")]);
    Check((await Request(HttpMethod.Post, "/api/rondas", sinConsent, host: hid, key: key)).Item1 == 403, "todos deben consentir y rollback no consume al primero");
    Check((await Request(HttpMethod.Post, "/api/rondas", inicio, host: hid, key: key)).Item1 == 200, "inicio firmado y consentido aceptado");
    Check((await Request(HttpMethod.Post, "/api/rondas", inicio, host: hid, key: key)).Item1 == 200, "inicio idempotente");
    Check((await Request(HttpMethod.Post, "/api/rondas", inicio with { Modalidad = "Multijugador_Deathmatch" }, host: hid, key: key)).Item1 == 409, "no se cambia plantilla iniciada");
    var fin = new FinRonda(60, [new(aid, 1, 1, 0), new(bid, 2, 0, 1)]); string path = "/api/rondas/" + round + "/final";
    Check((await Request(HttpMethod.Post, path, fin, host: hid, key: key)).Item1 == 400, "no se acepta resultado futuro antes del combate");
    reloj.Avanzar(60);
    Check((await Request(HttpMethod.Post, path, fin, bearer: at)).Item1 == 401, "jugador no puede publicar resultado final");
    Check((await Request(HttpMethod.Post, path, fin with { Resultados = [new(aid, 1, 1, 0)] }, host: hid, key: key)).Item1 == 400, "resultado incompleto rechazado");
    Check((await Request(HttpMethod.Post, path, fin with { Resultados = [new(aid, 1, 500, 0), new(bid, 2, 0, 1)] }, host: hid, key: key)).Item1 == 400, "derribos sin muertes correspondientes rechazados");
    Check((await Request(HttpMethod.Post, path, fin with { Resultados = [new(aid, 2, 1, 0), new(bid, 2, 0, 1)] }, host: hid, key: key)).Item1 == 400, "resultado sin primer puesto rechazado");
    var final = await Request(HttpMethod.Post, path, fin, host: hid, key: key); Check(final.Item1 == 200, "final firmado aplicado");
    Check((await Request(HttpMethod.Post, path, fin, host: hid, key: key)).Item1 == 200, "repetir final no duplica clasificación");
    Check((await Request(HttpMethod.Post, path, fin with { DuracionSeg = 61 }, host: hid, key: key)).Item1 == 409, "final confirmado es inmutable");
    var tabla = (await Request(HttpMethod.Get, "/api/clasificacion")).Item2.GetProperty("pilotos"); Check(tabla.GetArrayLength() == 2 && tabla[0].GetProperty("mmr").GetInt32() == 1016 && tabla[1].GetProperty("mmr").GetInt32() == 984 && tabla[0].GetProperty("partidas").GetInt32() == 1, "ranking persistido con Elo correcto sin duplicados");
    await Request(HttpMethod.Delete, "/api/sesiones", bearer: at); Check((await Request(HttpMethod.Post, "/api/consentimientos", new { rondaId = "otra" }, at)).Item1 == 401, "cerrar sesión revoca bearer");
    using var cliente = new ClienteClasificacion(url);
    var estado = JsonSerializer.SerializeToElement(await cliente.ProcesarAsync("clasificacionEstado", JsonSerializer.SerializeToElement(new { })), web); Check(estado.GetProperty("configurado").GetBoolean(), "bridge nativo reconoce servicio loopback opcional");
    var ranking = JsonSerializer.SerializeToElement(await cliente.ProcesarAsync("clasificacionConsultar", JsonSerializer.SerializeToElement(new { })), web); Check(ranking.GetProperty("ok").GetBoolean() && ranking.GetProperty("datos").GetProperty("pilotos").GetArrayLength() == 2, "bridge nativo consulta ranking real");
    var login = JsonSerializer.SerializeToElement(await cliente.ProcesarAsync("clasificacionIniciarSesion", JsonSerializer.SerializeToElement(new { usuario = "piloto_b", contrasena = "Clave-prueba-B" })), web); Check(login.GetProperty("ok").GetBoolean() && !login.GetRawText().Contains(bt), "bridge inicia sesión sin devolver bearer a JavaScript");
    string? oldId = Environment.GetEnvironmentVariable("CONDOR_CLASIFICACION_SERVIDOR_ID"), oldKey = Environment.GetEnvironmentVariable("CONDOR_CLASIFICACION_SERVIDOR_CLAVE");
    try
    {
        Environment.SetEnvironmentVariable("CONDOR_CLASIFICACION_SERVIDOR_ID", hid); Environment.SetEnvironmentVariable("CONDOR_CLASIFICACION_SERVIDOR_CLAVE", key);
        using var anfitrion = new ClienteClasificacion(url);
        var start = JsonSerializer.SerializeToElement(await anfitrion.ProcesarAsync("clasificacionIniciarRonda", JsonSerializer.SerializeToElement(inicio, web)), web);
        Check(start.GetProperty("ok").GetBoolean(), "bridge anfitrión firma inicio real");
        var done = JsonSerializer.SerializeToElement(await anfitrion.ProcesarAsync("clasificacionFinalizarRonda", JsonSerializer.SerializeToElement(new { rondaId = round, duracionSeg = fin.DuracionSeg, resultados = fin.Resultados }, web)), web);
        Check(done.GetProperty("ok").GetBoolean(), "bridge anfitrión firma final idempotente real");
    }
    finally { Environment.SetEnvironmentVariable("CONDOR_CLASIFICACION_SERVIDOR_ID", oldId); Environment.SetEnvironmentVariable("CONDOR_CLASIFICACION_SERVIDOR_CLAVE", oldKey); }
    Check((await Request(HttpMethod.Post, path, fin, host: hid, key: key, fecha: reloj.GetUtcNow().ToUnixTimeSeconds() - 121)).Item1 == 401, "firma fuera de ventana temporal rechazada");
    Check((await Request(HttpMethod.Delete, "/api/servidores/" + hid)).Item1 == 401, "revocar anfitrión exige administración");
    Check((await Request(HttpMethod.Delete, "/api/servidores/" + hid, adminRequest: true)).Item1 == 204, "administrador puede revocar anfitrión");
    Check((await Request(HttpMethod.Post, path, fin, host: hid, key: key)).Item1 == 401, "anfitrión revocado deja de publicar");
    using var inseguro = new ClienteClasificacion("http://example.com"); Check(!inseguro.Configurado, "cliente rechaza HTTP fuera de loopback");
    Console.WriteLine($"{count} pruebas de clasificación aprobadas.");
}
finally { await app.StopAsync(); await app.DisposeAsync(); Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools(); Directory.Delete(ruta, true); }
sealed class Reloj : TimeProvider { private DateTimeOffset now = DateTimeOffset.UtcNow; public override DateTimeOffset GetUtcNow() => now; public void Avanzar(int seg) => now = now.AddSeconds(seg); }
