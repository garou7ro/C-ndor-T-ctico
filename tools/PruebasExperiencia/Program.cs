// Adaptador de pruebas: sirve la interfaz real y ejecuta el controlador SQLite real.
// Solo escucha loopback y exige directorios temporales suministrados por el runner.
using System.Net;
using System.Text.Json;
using CondorTactico.Datos;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.FileProviders;
using Microsoft.AspNetCore.StaticFiles;

var web = Environment.GetEnvironmentVariable("CONDOR_TEST_WEB") ?? throw new InvalidOperationException("Falta la raíz web de pruebas.");
var data = Environment.GetEnvironmentVariable("CONDOR_TEST_DATA") ?? throw new InvalidOperationException("Falta el directorio temporal de pruebas.");
var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.WebHost.ConfigureKestrel(o => o.Listen(IPAddress.Loopback, 0));
var app = builder.Build();
using var controller = new ControladorDatosJuego(Path.Combine(data, "prueba.db"), Path.Combine(data, "sesion.token"));
var gate = new object();
app.MapPost("/accion", (JsonElement message) =>
{
    if (!message.TryGetProperty("accion", out var action) || action.ValueKind != JsonValueKind.String) return Results.BadRequest();
    lock (gate)
    {
        var result = controller.Procesar(action.GetString()!, message);
        return Results.Json(result ?? new List<object>(), new JsonSerializerOptions());
    }
});
app.MapGet("/perfil", () =>
{
    lock (gate)
    {
        if (!controller.UsuarioActivo.HasValue) return Results.NotFound();
        using var bd = new BaseDatosJuego(Path.Combine(data, "prueba.db"));
        return Results.Json(new ServicioJugadores(bd).ObtenerPerfil(controller.UsuarioActivo.Value), new JsonSerializerOptions());
    }
});
var tipos = new FileExtensionContentTypeProvider();
tipos.Mappings[".glb"] = "model/gltf-binary";
IFileProvider archivos = new PhysicalFileProvider(Path.GetFullPath(web));
var minificado = Environment.GetEnvironmentVariable("CONDOR_TEST_MINIFIED_WEB");
if (!string.IsNullOrEmpty(minificado)) archivos = new CompositeFileProvider(new PhysicalFileProvider(Path.GetFullPath(minificado)), archivos);
app.UseStaticFiles(new StaticFileOptions { FileProvider = archivos, ContentTypeProvider = tipos });
app.MapGet("/favicon.ico", () => Results.NoContent());
app.MapGet("/", () => Results.Redirect("/index.html"));
await app.StartAsync();
var address = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.Single();
Console.WriteLine("CONDOR_BRIDGE_URL=" + address);
await app.WaitForShutdownAsync();
