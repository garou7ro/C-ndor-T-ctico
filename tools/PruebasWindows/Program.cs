using System.Diagnostics;
using System.Text.Json;
using CondorTactico.UI;
using Microsoft.Web.WebView2.WinForms;

// Prueba la ventana y el puente nativos con datos desechables; no accede al perfil del jugador.
internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        string salida = Path.GetFullPath(Valor(args, "--salida", Path.Combine(Path.GetTempPath(), "condor-windows.json")));
        int segundos = int.Parse(Valor(args, "--segundos", "8"));
        if (segundos < 3 || segundos > 1800) throw new ArgumentOutOfRangeException(nameof(segundos));
        string temporal = Path.Combine(Path.GetTempPath(), "condor-windows-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporal);
        var informes = new List<object>();
        Exception? fallo = null;
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using var ventana = new VentanaJuego3D(temporal);
        ventana.Shown += async (_, _) =>
        {
            try
            {
                var web = ventana.Controls.OfType<WebView2>().Single();
                await Esperar(async () => { await Task.Yield(); return web.CoreWebView2 != null; }, "WebView2");
                await web.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync("window.__erroresWindows=[];addEventListener('error',e=>window.__erroresWindows.push(e.message));addEventListener('unhandledrejection',e=>window.__erroresWindows.push(String(e.reason)));const original=console.error;console.error=(...a)=>{window.__erroresWindows.push(a.map(String).join(' '));original(...a);};");
                web.CoreWebView2.Reload();
                await Esperar(async () => await web.ExecuteScriptAsync("!!window.InterfazJuego&&document.getElementById('pantalla-carga').classList.contains('oculta')") == "true", "Carga completa");
                await Esperar(async () => await web.ExecuteScriptAsync("!!document.getElementById('inicio-invitado')&&!document.getElementById('contenedor-modal').classList.contains('oculta')") == "true", "Elección de entrada");
                await web.ExecuteScriptAsync("document.getElementById('inicio-invitado').click()");
                await Esperar(async () => await web.ExecuteScriptAsync("!!document.getElementById('btn-omitir-tutorial')&&!document.getElementById('btn-omitir-tutorial').classList.contains('oculta')") == "true", "Perfil invitado");
                await web.ExecuteScriptAsync("document.getElementById('btn-omitir-tutorial').click()");
                await Esperar(async () => await web.ExecuteScriptAsync("!document.getElementById('capa-menu-principal').classList.contains('oculta')") == "true", "Menú");
                await web.ExecuteScriptAsync("Motor3D.configurarPreferencias(0,true,false,{calidadGrafica:'media',perfilVisual:'competitivo',mostrarRendimiento:true})");
                foreach (string curso in new[] { "energia", "persecucion", "evasion", "cielo1", "cielo2", "cielo3" })
                {
                    bool cielo = curso.StartsWith("cielo", StringComparison.Ordinal);
                    int mapa = cielo ? int.Parse(curso[^1..]) : 1;
                    var extra = new { modeloId = cielo ? "NAVE_B2" : "NAVE_F35", practicaAvion = true, poder = "PODER_ESCUDO", control = new { servidor = "" }, entrenamiento = new { objetivos = curso }, multijugador = new { nombreLocal = "Prueba Windows", duracionSeg = 180 } };
                    await web.ExecuteScriptAsync($"InterfazJuego.lanzarPartida({JsonSerializer.Serialize(cielo ? "ControlDelCielo" : "Multijugador_Deathmatch")},{mapa},{JsonSerializer.Serialize(extra)})");
                    if (cielo) await Esperar(async () => await web.ExecuteScriptAsync("Arena3D.diagnostico().simulacion?.fase==='combate'") == "true", "Trabajador de combate");
                    await Task.Delay(2000);
                    await web.ExecuteScriptAsync("Motor3D.reiniciarMedicionRendimiento();EntradaJuego.teclado('KeyD',true);EntradaJuego.teclado('ShiftLeft',true)");
                    await Task.Delay(700);
                    await web.ExecuteScriptAsync("EntradaJuego.limpiar();Motor3D.ejecutarManiobraEvasiva()");
                    await Task.Delay(segundos * 1000);
                    using var rendimiento = JsonDocument.Parse(await web.ExecuteScriptAsync("Motor3D.diagnosticoRendimiento()"));
                    using var estado = JsonDocument.Parse(await web.ExecuteScriptAsync("Arena3D.diagnostico()"));
                    using var errores = JsonDocument.Parse(await web.ExecuteScriptAsync("window.__erroresWindows"));
                    if (errores.RootElement.GetArrayLength() > 0) throw new InvalidOperationException(errores.RootElement.ToString());
                    if (rendimiento.RootElement.GetProperty("medicion").GetProperty("totalFotogramas").GetInt32() < 2) throw new InvalidOperationException("El motor no está renderizando.");
                    informes.Add(new { curso, rendimiento = rendimiento.RootElement.Clone(), estado = estado.RootElement.Clone() });
                    await web.ExecuteScriptAsync("Motor3D.finalizarEntrenamiento()");
                    await Esperar(async () => await web.ExecuteScriptAsync("!!document.getElementById('fin-btn-menu')&&!document.getElementById('overlay-resultado').classList.contains('oculta')") == "true", "Informe");
                    await web.ExecuteScriptAsync("document.getElementById('fin-btn-menu').click()");
                }
                Console.WriteLine("Ventana nativa, recursos, controles sintéticos y seis escenarios validados.");
            }
            catch (Exception ex) { fallo = ex; Console.Error.WriteLine(ex.Message); }
            finally
            {
                Directory.CreateDirectory(Path.GetDirectoryName(salida)!);
                File.WriteAllText(salida, JsonSerializer.Serialize(new { correcto = fallo == null, error = fallo?.ToString(), sistema = Environment.OSVersion.ToString(), runtime = Environment.Version.ToString(), configuracion =
#if DEBUG
                    "Debug",
#else
                    "Release",
#endif
                    alcance = "WinForms y WebView2 reales. Controles sintéticos; no certifica GPU, mandos físicos ni latencia de pantalla.", informes }, new JsonSerializerOptions { WriteIndented = true }));
                ventana.Close();
            }
        };
        Application.Run(ventana);
        if (informes.Count != 6 && fallo == null)
        {
            fallo = new InvalidOperationException("La ventana se cerró antes de completar los seis escenarios. Comprueba WebView2 Runtime.");
            Directory.CreateDirectory(Path.GetDirectoryName(salida)!);
            File.WriteAllText(salida, JsonSerializer.Serialize(new { correcto = false, error = fallo.Message, informes }));
        }
        for (int i = 0; i < 10 && Directory.Exists(temporal); i++)
        {
            try { Directory.Delete(temporal, true); }
            catch (IOException) { Thread.Sleep(500); }
            catch (UnauthorizedAccessException) { Thread.Sleep(500); }
        }
        if (Directory.Exists(temporal)) Console.Error.WriteLine("La caché temporal sigue bloqueada por WebView2: " + temporal);
        return fallo == null ? 0 : 1;
    }
    private static string Valor(string[] args, string clave, string defecto) { int i = Array.IndexOf(args, clave); return i < 0 ? defecto : args[i + 1]; }
    private static async Task Esperar(Func<Task<bool>> condicion, string etapa)
    {
        var reloj = Stopwatch.StartNew();
        while (reloj.Elapsed.TotalSeconds < 180) { if (await condicion()) return; await Task.Delay(200); }
        throw new TimeoutException("Tiempo agotado: " + etapa);
    }
}
