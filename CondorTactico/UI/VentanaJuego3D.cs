// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO 3D (MOTOR WEBGL 2.0 + WEBVIEW2 GPU + RED UDP NATIVA)
// AUTOR: garou7ro
// VERSION: 5.3.4
// ==============================================================================

using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows.Forms;
using CondorTactico.Datos;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CondorTactico.UI
{
    /// <summary>
    /// Ventana nativa acelerada por GPU (WebView2 + Three.js WebGL 2.0) que aloja
    /// la interfaz moderna 3D y la conecta en tiempo real con la base de datos SQLite
    /// (ControladorDatosJuego: cuentas, progreso, compras, MMR) y el motor multijugador
    /// UDP (GestorRedClienteServidor).
    /// </summary>
    public sealed class VentanaJuego3D : Form
    {
        private readonly WebView2 _vista3D = new WebView2();
        // 40 ms: en el mundo 3D los aviones remotos se ven más fluidos (el envío se omite si no hay nada nuevo)
        private readonly System.Windows.Forms.Timer _timerRed = new System.Windows.Forms.Timer { Interval = 40 };
        private readonly ControladorDatosJuego _datos;
        private readonly string? _directorioDatosAislados;
        private readonly PuenteRedJuego _red;
        private readonly ClienteClasificacion _clasificacion = new ClienteClasificacion();

        // Diagnóstico de arranque: tiempos de cada fase (desde que Windows lanza el proceso) y GPU usada
        private readonly StringBuilder _registroArranque = new StringBuilder();
        private readonly DateTime _inicioProceso = Process.GetCurrentProcess().StartTime;
        private SelectorGpuAltoRendimiento.AdaptadorGpu? _gpuDedicada;
        private int _totalGpus;

        public VentanaJuego3D(string? directorioDatosAislados = null)
        {
            _directorioDatosAislados = directorioDatosAislados;
            string directorio = directorioDatosAislados ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CondorTactico");
            if (directorioDatosAislados != null) Directory.CreateDirectory(directorio);
            _rutaDiagnostico = Path.Combine(directorio, "diagnostico_arranque.log");
            _datos = directorioDatosAislados == null ? new ControladorDatosJuego() : new ControladorDatosJuego(Path.Combine(directorio, "pruebas.db"), Path.Combine(directorio, "sesion.token"));
            _red = new PuenteRedJuego(() => _datos.NombrePiloto);
            try { File.Delete(_rutaDiagnostico + ".parcial"); } catch { }
            MarcarArranque("Constructor de ventana");
            ConfigurarVentana();
            InicializarMotor3DAsincrono();
        }

        private readonly string _rutaDiagnostico;

        private void MarcarArranque(string fase)
        {
            double ms = (DateTime.Now - _inicioProceso).TotalMilliseconds;
            string linea = $"[{ms,8:0} ms] {fase}";
            _registroArranque.AppendLine(linea);
            // Se escribe en cada fase: si un arranque se atasca, el registro muestra dónde
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(_rutaDiagnostico)!);
                File.AppendAllText(_rutaDiagnostico + ".parcial", linea + Environment.NewLine, Encoding.UTF8);
            }
            catch { }
        }

        private void ConfigurarVentana()
        {
            Text = "Cóndor Táctico 3D";
            Size = new Size(1366, 768);
            MinimumSize = new Size(1024, 640);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(5, 11, 22);
            KeyPreview = true;

            KeyDown += (s, e) =>
            {
                if (e.KeyCode == Keys.F11)
                {
                    e.Handled = true;
                    AlternarModoPantallaCompleta();
                }
            };

            // Cargar el icono multi-resolución incrustado en el ejecutable (con respaldo a logo.png)
            try
            {
                Icon? iconoEjecutable = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (iconoEjecutable != null)
                {
                    Icon = iconoEjecutable;
                }
                else if (RecursosEmpaquetados.Disponibles)
                {
                    var recursos = RecursosEmpaquetados.ObtenerAsync().GetAwaiter().GetResult();
                    if (recursos != null && recursos.TryGetValue("assets/logo.png", out byte[]? logo))
                    {
                        using var bmp = new Bitmap(new MemoryStream(logo));
                        Icon = Icon.FromHandle(bmp.GetHicon());
                    }
                }
                else
                {
                    string rutaLogo = ResolverRutaWwwRoot("assets/logo.png");
                    if (File.Exists(rutaLogo))
                    {
                        using var bmp = new Bitmap(rutaLogo);
                        Icon = Icon.FromHandle(bmp.GetHicon());
                    }
                }
            }
            catch
            {
                // Ignorar si el entorno restringe HICON
            }

            _vista3D.Dock = DockStyle.Fill;
            _vista3D.DefaultBackgroundColor = Color.FromArgb(5, 11, 22);
            Controls.Add(_vista3D);

            _timerRed.Tick += (s, e) => EnviarActualizacionRedAlMotor3D();
            _timerRed.Start();
        }

        public void AlternarModoPantallaCompleta()
        {
            if (InvokeRequired)
            {
                Invoke(new Action(AlternarModoPantallaCompleta));
                return;
            }

            if (WindowState == FormWindowState.Maximized && FormBorderStyle == FormBorderStyle.None)
            {
                FormBorderStyle = FormBorderStyle.Sizable;
                WindowState = FormWindowState.Normal;
            }
            else
            {
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
            }
        }

        private static string ResolverDirectorioWwwRoot()
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string candidato1 = Path.Combine(baseDir, "wwwroot");
            if (Directory.Exists(candidato1)) return candidato1;

            string candidato2 = Path.GetFullPath(Path.Combine(baseDir, "..", "..", "..", "wwwroot"));
            if (Directory.Exists(candidato2)) return candidato2;

            string candidato3 = Path.GetFullPath(Path.Combine(baseDir, "CondorTactico", "wwwroot"));
            if (Directory.Exists(candidato3)) return candidato3;

            return candidato1;
        }

        private static string ResolverRutaWwwRoot(string subRuta)
        {
            return Path.Combine(ResolverDirectorioWwwRoot(), subRuta.Replace('/', Path.DirectorySeparatorChar));
        }

        private async void InicializarMotor3DAsincrono()
        {
            try
            {
                string carpetaDatosWeb = _directorioDatosAislados == null ? Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "CondorTactico",
                    "WebView2Cache") : Path.Combine(_directorioDatosAislados, "WebView2Cache");

                // Aceleración por GPU: rasterizado y WebGL en hardware aunque el driver esté en la lista negra
                // de Chromium, y sin que la detección de oclusión de Windows frene el renderizado.
                // (Se retiró --disable-gpu-driver-bug-workarounds: desactivaba las correcciones de Chromium
                // para drivers con errores conocidos y podía provocar cuelgues o artefactos.)
                string argumentosGpu = "--ignore-gpu-blocklist --enable-gpu-rasterization --enable-zero-copy " +
                                       "--force_high_performance_gpu --disable-features=CalculateNativeWinOcclusion";

                // Portátiles híbridos (p. ej. NVIDIA + Intel): Chromium elige la GPU integrada por defecto.
                // Se le indica el adaptador dedicado por su LUID. CONDOR_GPU=integrada lo desactiva.
                bool forzarIntegrada = string.Equals(Environment.GetEnvironmentVariable("CONDOR_GPU"), "integrada", StringComparison.OrdinalIgnoreCase);
                _gpuDedicada = forzarIntegrada ? null : SelectorGpuAltoRendimiento.DetectarGpuDedicada(out _totalGpus);
                if (_gpuDedicada is SelectorGpuAltoRendimiento.AdaptadorGpu gpu)
                {
                    argumentosGpu += $" --use-adapter-luid={gpu.LuidHex}";
                    if (!string.Equals(Environment.GetEnvironmentVariable("CONDOR_PRECALENTAR_GPU"), "0", StringComparison.Ordinal))
                    {
                        SelectorGpuAltoRendimiento.PrecalentarGpuEnSegundoPlano(gpu);
                    }
                    MarcarArranque($"GPU dedicada detectada: {gpu.Nombre} ({gpu.MemoriaDedicada / (1024 * 1024)} MB, LUID {gpu.LuidHex}) de {_totalGpus} adaptadores");
                }
                else
                {
                    MarcarArranque(forzarIntegrada ? "GPU integrada forzada por CONDOR_GPU=integrada" : $"Sin selección de GPU ({_totalGpus} adaptador(es) físico(s))");
                }

#if RECURSOS_CIFRADOS && !PERMITIR_DEPURACION
                if (DepuracionForzadaPorDirectivas())
                {
                    MessageBox.Show(this, "Una directiva de Windows intenta abrir el juego en modo de depuración. Elimínala para poder jugar.",
                        "Cóndor Táctico 3D", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    Close();
                    return;
                }
#endif
                var opcionesGpu = new CoreWebView2EnvironmentOptions(argumentosGpu);
                var env = await CoreWebView2Environment.CreateAsync(null, carpetaDatosWeb, opcionesGpu);
                MarcarArranque("Entorno WebView2 creado");
                await _vista3D.EnsureCoreWebView2Async(env);
                MarcarArranque("Controlador WebView2 listo");

                var ajustes = _vista3D.CoreWebView2.Settings;
                ajustes.AreDefaultContextMenusEnabled = false;
                ajustes.AreDevToolsEnabled = false;
                ajustes.IsStatusBarEnabled = false;
                // Comportamiento de juego, no de navegador: sin zoom, gestos ni atajos (F5, Ctrl+R, Ctrl+P...)
                ajustes.IsZoomControlEnabled = false;
                ajustes.IsPinchZoomEnabled = false;
                ajustes.IsSwipeNavigationEnabled = false;
                ajustes.AreBrowserAcceleratorKeysEnabled = false;
                // SmartScreen consultaba en línea la reputación de cada navegación, incluido el host virtual local
                // condor.local, y retrasaba unos 2 s la carga de la página. El juego solo sirve archivos locales.
                ajustes.IsReputationCheckingRequired = false;
                _vista3D.CoreWebView2.NavigationCompleted += (_, _) => MarcarArranque("Documento cargado (NavigationCompleted)");
                _vista3D.CoreWebView2.NavigationStarting += (_, e) =>
                {
                    // El puente nativo solo pertenece al documento local del juego.
                    if (!EsOrigenJuego(e.Uri)) e.Cancel = true;
                };
                _vista3D.CoreWebView2.NewWindowRequested += (_, e) => e.Handled = true;
#if DEBUG
                await _vista3D.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync("window.__CONDOR_DEBUG__ = true;");
#endif

                if (RecursosEmpaquetados.Disponibles)
                {
                    // Release: los archivos se sirven desde memoria (descifrados) y no se guardan en la caché de disco
                    _recursosMemoria = await RecursosEmpaquetados.ObtenerAsync();
                    if (_recursosMemoria == null) throw new InvalidOperationException("No se encontraron los recursos del juego.");
                    MarcarArranque($"Recursos descifrados en memoria ({_recursosMemoria.Count} archivos)");
                    _vista3D.CoreWebView2.AddWebResourceRequestedFilter("https://condor.local/*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
                    _vista3D.CoreWebView2.WebResourceRequested += ServirRecursoDesdeMemoria;
                    LimpiarCacheAntiguaUnaVez(carpetaDatosWeb);
                }
                else
                {
                    string dirWwwRoot = ResolverDirectorioWwwRoot();
                    _vista3D.CoreWebView2.SetVirtualHostNameToFolderMapping(
                        "condor.local",
                        dirWwwRoot,
                        CoreWebView2HostResourceAccessKind.Allow);
                }

                _vista3D.CoreWebView2.WebMessageReceived += AlRecibirMensajeDesdeMotor3D;
                _vista3D.CoreWebView2.Navigate("https://condor.local/index.html");
            }
            catch (Exception ex)
            {
                if (_directorioDatosAislados != null) { RegistrarError("inicializar WebView2", ex); Close(); return; }
                MessageBox.Show(
                    this,
                    $"No se pudo inicializar el motor gráfico 3D WebView2: {ex.Message}",
                    "Cóndor Táctico 3D",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
        }

        private Dictionary<string, byte[]>? _recursosMemoria;

        private void ServirRecursoDesdeMemoria(object? sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            if (_recursosMemoria == null || _vista3D.CoreWebView2 == null) return;
            var entorno = _vista3D.CoreWebView2.Environment;
            string ruta = Uri.UnescapeDataString(new Uri(e.Request.Uri).AbsolutePath).TrimStart('/');
            if (ruta.Length == 0) ruta = "index.html";
            if (_recursosMemoria.TryGetValue(ruta, out byte[]? datos))
            {
                e.Response = entorno.CreateWebResourceResponse(new MemoryStream(datos, false), 200, "OK",
                    $"Content-Type: {RecursosEmpaquetados.TipoMime(ruta)}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
            }
            else
            {
                e.Response = entorno.CreateWebResourceResponse(null, 404, "Not Found", "Cache-Control: no-store");
            }
        }

        // Versiones anteriores servían la carpeta wwwroot y Chromium guardaba copias en su caché de disco:
        // se borra una única vez para que no queden archivos legibles en el equipo
        private void LimpiarCacheAntiguaUnaVez(string carpetaDatosWeb)
        {
            try
            {
                string marca = Path.Combine(carpetaDatosWeb, "cache_recursos_v2.marca");
                if (File.Exists(marca)) return;
                _ = _vista3D.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.DiskCache | CoreWebView2BrowsingDataKinds.CacheStorage)
                    .ContinueWith(_ => { try { File.WriteAllText(marca, DateTime.Now.ToString("O")); } catch { } });
            }
            catch { }
        }

#if RECURSOS_CIFRADOS && !PERMITIR_DEPURACION
        // Directivas de Windows (HKCU/HKLM) que añadirían argumentos de depuración a WebView2 para este ejecutable
        private static bool DepuracionForzadaPorDirectivas()
        {
            string exe = Path.GetFileName(Environment.ProcessPath ?? "CondorTactico.exe");
            foreach (var raiz in new[] { Microsoft.Win32.Registry.CurrentUser, Microsoft.Win32.Registry.LocalMachine })
            {
                try
                {
                    using var clave = raiz.OpenSubKey(@"Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments");
                    foreach (string nombre in new[] { exe, "*" })
                    {
                        string valor = clave?.GetValue(nombre) as string ?? "";
                        if (valor.Contains("remote-debugging", StringComparison.OrdinalIgnoreCase) ||
                            valor.Contains("devtools", StringComparison.OrdinalIgnoreCase)) return true;
                    }
                }
                catch { }
            }
            return false;
        }
#endif

        private async void AlRecibirMensajeDesdeMotor3D(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!EsOrigenJuego(e.Source)) return;
            try
            {
                string json = e.TryGetWebMessageAsString();
                if (string.IsNullOrWhiteSpace(json)) return;

                using JsonDocument doc = JsonDocument.Parse(json);
                JsonElement root = doc.RootElement;
                if (!root.TryGetProperty("accion", out JsonElement propAccion)) return;

                string accion = propAccion.GetString() ?? "";

                // La clasificación remota es opcional y nunca bloquea el juego local.
                if (accion.StartsWith("clasificacion", StringComparison.Ordinal))
                {
                    var respuestaRemota = await _clasificacion.ProcesarAsync(accion, root);
                    if (respuestaRemota != null && !IsDisposed) PublicarJson(respuestaRemota);
                    return;
                }

                // 1. Cuentas, progreso, tienda e historial: base de datos
                var respuestas = _datos.Procesar(accion, root);
                if (respuestas != null)
                {
                    foreach (var r in respuestas) PublicarJson(r);
                    if (accion == "solicitarEstadoInicial")
                    {
                        _red.ForzarProximoEnvio();
                        EnviarActualizacionRedAlMotor3D();
                    }
                    return;
                }

                // 2. Multijugador: salas, presencia, combate y marcador (Networking/PuenteRedJuego.cs)
                if (_red.Procesar(accion, root, out bool enviarYa))
                {
                    if (enviarYa) EnviarActualizacionRedAlMotor3D();
                    return;
                }

                // 3. Ventana
                switch (accion)
                {
                    case "diagnosticoArranque":
                        GuardarDiagnosticoArranque(root);
                        break;

                    case "alternarPantallaCompleta":
                        AlternarModoPantallaCompleta();
                        break;

                    case "salirJuego":
                        _datos.GuardarAlSalir(root.TryGetProperty("estado", out var estSalida) ? (JsonElement?)estSalida : null);
                        Close();
                        break;
                }
            }
            catch (Exception ex)
            {
                RegistrarError("mensaje del motor", ex);
            }
        }

        private static bool EsOrigenJuego(string origen) =>
            Uri.TryCreate(origen, UriKind.Absolute, out var uri) &&
            uri.Scheme == Uri.UriSchemeHttps && uri.Host == "condor.local" && uri.IsDefaultPort;

        private void RegistrarError(string contexto, Exception error)
        {
            // No registrar el cuerpo del mensaje: puede contener contraseñas o tokens.
            try
            {
                string ruta = Path.Combine(Path.GetDirectoryName(_rutaDiagnostico)!, "errores.log");
                Directory.CreateDirectory(Path.GetDirectoryName(ruta)!);
                if (File.Exists(ruta) && new FileInfo(ruta).Length > 1024 * 1024) File.WriteAllText(ruta, "");
                File.AppendAllText(ruta, $"{DateTimeOffset.Now:O} {contexto}: {error.GetType().Name}{Environment.NewLine}");
            }
            catch { }
        }

        private void PublicarJson(object payload)
        {
            if (_vista3D.CoreWebView2 == null) return;
            try { _vista3D.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(payload)); }
            catch (Exception ex) { RegistrarError("publicar respuesta", ex); }
        }

        private void GuardarDiagnosticoArranque(JsonElement root)
        {
            MarcarArranque("Motor 3D listo (pantalla de carga completada)");
            try
            {
                var sb = new StringBuilder();
                sb.AppendLine($"=== Cóndor Táctico 3D · diagnóstico de arranque · {DateTime.Now:yyyy-MM-dd HH:mm:ss} ===");
                sb.Append(_registroArranque);
                if (root.TryGetProperty("datos", out JsonElement datos))
                {
                    sb.AppendLine("--- Motor 3D (WebGL) ---");
                    foreach (JsonProperty prop in datos.EnumerateObject())
                    {
                        sb.AppendLine($"{prop.Name}: {prop.Value}");
                    }
                }
                string carpeta = Path.GetDirectoryName(_rutaDiagnostico)!;
                Directory.CreateDirectory(carpeta);
                File.WriteAllText(Path.Combine(carpeta, "diagnostico_arranque.log"), sb.ToString(), Encoding.UTF8);
            }
            catch
            {
                // El diagnóstico nunca debe interrumpir el juego
            }
        }

        private void EnviarActualizacionRedAlMotor3D()
        {
            if (_vista3D.CoreWebView2 == null) return;
            var payload = _red.ConstruirEstadoRed();
            if (payload != null) PublicarJson(payload);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            _timerRed.Stop();
            _timerRed.Dispose();
            _red.Dispose();
            _datos.Dispose();
            _clasificacion.Dispose();
            base.OnFormClosing(e);
            // Liberar WebView2 de forma explícita para que sus procesos inicien el cierre sin demora
            if (!e.Cancel)
            {
                _vista3D.Dispose();
            }
        }
    }
}
