// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO 3D (MOTOR WEBGL 2.0 + WEBVIEW2 GPU + RED UDP NATIVA)
// AUTORES:
//   - RONAL ABELIN LARICO CCASO
//   - CLEVER NANDOR MAMANI HUALLPA
//   - JHON YOSSEP HINOJOSA APAZA
//   - JHON ALEX HUARACALLO SUCARI
//   - HECTOR CARLOS TORRES FLORES
// INSTITUCION: UNIVERSIDAD NACIONAL DE JULIACA (UNAJ)
// VERSION: 5.1.0
// ==============================================================================

using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CondorTactico.UI
{
    /// <summary>
    /// Ventana nativa acelerada por GPU (WebView2 + Three.js WebGL 2.0) que aloja
    /// la interfaz moderna 3D y la conecta en tiempo real con la persistencia JSON
    /// (GestorEstadoGlobal) y el motor multijugador UDP (GestorRedClienteServidor).
    /// </summary>
    public sealed class VentanaJuego3D : Form
    {
        private readonly WebView2 _vista3D = new WebView2();
        private readonly GestorRedClienteServidor _gestorRed = new GestorRedClienteServidor();
        private readonly System.Windows.Forms.Timer _timerRed = new System.Windows.Forms.Timer { Interval = 80 };

        // Diagnóstico de arranque: tiempos de cada fase (desde que Windows lanza el proceso) y GPU usada
        private readonly StringBuilder _registroArranque = new StringBuilder();
        private readonly DateTime _inicioProceso = Process.GetCurrentProcess().StartTime;
        private SelectorGpuAltoRendimiento.AdaptadorGpu? _gpuDedicada;
        private int _totalGpus;

        // Caché del estado de red: evita enumerar las interfaces de Windows y reenviar JSON idéntico cada 80 ms
        private string _ipLocalCache = "127.0.0.1";
        private long _ticksIpLocal;
        private string _firmaRedEnviada = "";
        private long _ticksUltimoEnvioRed;

        public VentanaJuego3D()
        {
            try { File.Delete(_rutaDiagnostico + ".parcial"); } catch { }
            MarcarArranque("Constructor de ventana");
            ConfigurarVentana();
            InicializarMotor3DAsincrono();
        }

        private static readonly string _rutaDiagnostico = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CondorTacticoUNAJ", "diagnostico_arranque.log");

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

            // Cargar el icono de la ventana desde logo.png (incrustado y cifrado en Release)
            try
            {
                if (RecursosEmpaquetados.Disponibles)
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
                string carpetaDatosWeb = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "CondorTacticoUNAJ",
                    "WebView2Cache");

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

                if (RecursosEmpaquetados.Disponibles)
                {
                    // Release: los archivos se sirven desde memoria (descifrados) y no se guardan en la caché de disco
                    _recursosMemoria = await RecursosEmpaquetados.ObtenerAsync();
                    if (_recursosMemoria == null) throw new InvalidOperationException("No se encontraron los recursos del juego.");
                    MarcarArranque($"Recursos descifrados en memoria ({_recursosMemoria.Count} archivos)");
                    _vista3D.CoreWebView2.AddWebResourceRequestedFilter("https://condor.local/*", CoreWebView2WebResourceContext.All);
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

        private void AlRecibirMensajeDesdeMotor3D(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                string json = e.TryGetWebMessageAsString();
                if (string.IsNullOrWhiteSpace(json)) return;

                using JsonDocument doc = JsonDocument.Parse(json);
                JsonElement root = doc.RootElement;
                if (!root.TryGetProperty("accion", out JsonElement propAccion)) return;

                string accion = propAccion.GetString() ?? "";

                switch (accion)
                {
                    case "solicitarEstadoInicial":
                        EnviarEstadoInicialAlMotor3D();
                        break;

                    case "guardarEstado":
                        SincronizarEstadoDesdeMotor3D(root);
                        break;

                    case "diagnosticoArranque":
                        GuardarDiagnosticoArranque(root);
                        break;

                    case "iniciarSalaRed":
                        {
                            string ipLocal = CodificadorSalaTactica.ObtenerIpLocalActiva();
                            if (root.TryGetProperty("modalidad", out JsonElement propMod))
                            {
                                string sMod = propMod.GetString() ?? "";
                                if (Enum.TryParse<ModalidadPartida>(sMod, out var parsedMod))
                                {
                                    _gestorRed.ModalidadMultijugador = parsedMod;
                                }
                            }
                            if (root.TryGetProperty("equipo", out JsonElement propEq))
                            {
                                _gestorRed.EquipoLocal = propEq.GetInt32();
                            }
                            else
                            {
                                _gestorRed.EquipoLocal = 1;
                            }
                            if (root.TryGetProperty("nombreSala", out JsonElement propNomSala))
                            {
                                _gestorRed.NombreSala = propNomSala.GetString() ?? "";
                            }
                            else
                            {
                                _gestorRed.NombreSala = "";
                            }
                            if (root.TryGetProperty("password", out JsonElement propPass))
                            {
                                _gestorRed.PasswordSala = propPass.GetString() ?? "";
                            }
                            else
                            {
                                _gestorRed.PasswordSala = "";
                            }
                            _gestorRed.IdPilotoLocal = GestorEstadoGlobal.Perfil.NombrePiloto;
                            _gestorRed.IniciarArquitectura(ModoRedJuego.Servidor_Host_Online, ipLocal, 15050);
                            _ticksUltimoEnvioRed = 0;
                            EnviarActualizacionRedAlMotor3D();
                        }
                        break;

                    case "unirseConCodigo":
                        if (root.TryGetProperty("codigo", out JsonElement propCod))
                        {
                            string codigo = propCod.GetString() ?? "";
                            string passIngresada = root.TryGetProperty("password", out JsonElement pPass) ? (pPass.GetString() ?? "") : "";
                            if (CodificadorSalaTactica.IntentarDecodificarCodigo(codigo, out string ipHost, out int puertoHost, out ModalidadPartida mod))
                            {
                                _gestorRed.ModalidadMultijugador = mod;
                                if (root.TryGetProperty("equipo", out JsonElement propEqClient))
                                {
                                    _gestorRed.EquipoLocal = propEqClient.GetInt32();
                                }
                                else
                                {
                                    _gestorRed.EquipoLocal = 2;
                                }
                                _gestorRed.IdPilotoLocal = GestorEstadoGlobal.Perfil.NombrePiloto;
                                _gestorRed.IniciarArquitectura(ModoRedJuego.Cliente_Remoto_Online, ipHost, puertoHost);
                                string idPayload = string.IsNullOrWhiteSpace(passIngresada)
                                    ? GestorEstadoGlobal.Perfil.NombrePiloto
                                    : $"{GestorEstadoGlobal.Perfil.NombrePiloto}:::PASS={passIngresada}";
                                EnviarControlRed("JOIN", root, idPayload);
                                EnviarActualizacionRedAlMotor3D();
                            }
                        }
                        break;

                    case "marcarListoRed":
                        EnviarControlRed(LeerBool(root, "listo") ? "READY" : "UNREADY", root);
                        break;

                    // Presencia periódica en la sala: avión, pintura, equipo y estado "listo"
                    // Al abrir el multijugador: búsqueda de salas LAN (y permiso del firewall la primera vez)
                    case "activarRedMultijugador":
                        _gestorRed.ActivarDescubrimientoLan();
                        _ticksUltimoEnvioRed = 0;
                        EnviarActualizacionRedAlMotor3D();
                        break;

                    // Fin de partida: votar revancha o volver a la sala
                    case "revanchaRed":
                        EnviarControlRed(LeerBool(root, "listo") ? "REMATCH" : "NOREMATCH", root);
                        break;

                    case "presenciaRed":
                        if (root.TryGetProperty("equipo", out JsonElement propEqPres)) _gestorRed.EquipoLocal = Math.Clamp(propEqPres.GetInt32(), 1, 2);
                        EnviarControlRed("LOBBY", root);
                        break;

                    case "iniciarCombateMultijugador":
                        EnviarControlRed("START", root);
                        break;

                    // Combate: impacto sobre otro piloto, derribo propio y enemigo abatido (cooperativo)
                    case "impactoRed":
                        EnviarControlRed("HIT", root);
                        break;

                    case "derribadoRed":
                        EnviarControlRed("DOWN", root);
                        break;

                    case "enemigoDerribadoRed":
                        EnviarControlRed("KILL", root);
                        break;

                    case "salirSalaRed":
                        EnviarControlRed("DISCONNECT", root);
                        _gestorRed.Detener();
                        break;

                    case "estadoCombateRed":
                        {
                            float x = root.TryGetProperty("x", out var px) ? (float)px.GetDouble() : 0f;
                            float z = root.TryGetProperty("z", out var pz) ? (float)pz.GetDouble() : 0f;
                            int vida = root.TryGetProperty("vida", out var pv) ? pv.GetInt32() : 100;
                            bool disparo = root.TryGetProperty("disparo", out var pd) && pd.GetBoolean();

                            var pkt = new PaqueteRedAeronave
                            {
                                TipoMensaje = disparo ? "FIRE" : "STATE",
                                IdAeronave = GestorEstadoGlobal.Perfil.NombrePiloto,
                                NombrePiloto = GestorEstadoGlobal.Perfil.NombrePiloto,
                                Modelo = TipoAeronave.F35_Lightning_II,
                                X = x,
                                Y = z,
                                Angulo = LeerEntero(root, "angulo"),   // tonel en curso: -1 / 0 / 1
                                Vida = vida,
                                Acelerando = true,
                                DisparoActivo = disparo,
                                TimestampTicks = System.Diagnostics.Stopwatch.GetTimestamp(),
                                Equipo = _gestorRed.EquipoLocal,
                                NaveId = LeerTexto(root, "nave", "NAVE_CONDOR_X"),
                                ColorSkin = LeerEntero(root, "color", 0x00dcff),
                                Listo = true,
                                Dano = LeerEntero(root, "dano")        // ráfaga: número de láseres (+10 en abanico)
                            };
                            _gestorRed.TransmitirPaquete(pkt);
                        }
                        break;

                    case "alternarPantallaCompleta":
                        AlternarModoPantallaCompleta();
                        break;

                    case "salirJuego":
                        GestorEstadoGlobal.GuardarTodo();
                        Close();
                        break;
                }
            }
            catch
            {
                // Ignorar mensajes malformados
            }
        }

        private void EnviarEstadoInicialAlMotor3D()
        {
            if (_vista3D.CoreWebView2 == null) return;

            PerfilJugador p = GestorEstadoGlobal.Perfil;
            if (!p.ArticulosComprados.Contains("NAVE_CONDOR_X"))
            {
                p.ArticulosComprados.Add("NAVE_CONDOR_X");
                p.AeronaveEquipadaId = "NAVE_CONDOR_X";
                GestorEstadoGlobal.GuardarTodo();
            }
            string ipLocal = CodificadorSalaTactica.ObtenerIpLocalActiva();
            string codigoSala = CodificadorSalaTactica.GenerarCodigoInvitacion(ipLocal, 15050, ModalidadPartida.Multijugador_1v1);

            var payload = new
            {
                tipo = "sincronizarPerfil",
                datos = new
                {
                    nombrePiloto = p.NombrePiloto,
                    monedas = p.Monedas,
                    xp = p.ExperienciaTotal,
                    nivelMaxCampana = p.NivelMaximoCampanaDesbloqueado,
                    aeronaveEquipada = p.AeronaveEquipadaId,
                    skinEquipada = p.SkinEquipadaId,
                    poderEquipado = p.PoderEquipadoId,
                    partidas = p.PartidasJugadas,
                    victorias = p.VictoriasTotales,
                    bajas = p.BajasTotales,
                    jefes = p.JefesDerrotados,
                    comboMax = p.ComboMaximoHistorico,
                    red = new
                    {
                        ipLocal,
                        puerto = 15050,
                        codigoSala
                    }
                }
            };

            _vista3D.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(payload));
        }

        private static void SincronizarEstadoDesdeMotor3D(JsonElement root)
        {
            if (!root.TryGetProperty("estado", out JsonElement est)) return;
            PerfilJugador p = GestorEstadoGlobal.Perfil;

            if (est.TryGetProperty("nombrePiloto", out var vNom)) p.NombrePiloto = vNom.GetString() ?? p.NombrePiloto;
            if (est.TryGetProperty("monedas", out var vMon)) p.Monedas = vMon.GetInt32();
            if (est.TryGetProperty("xp", out var vXp)) p.ExperienciaTotal = vXp.GetInt32();
            if (est.TryGetProperty("nivelMaxCampana", out var vNiv)) p.NivelMaximoCampanaDesbloqueado = vNiv.GetInt32();
            if (est.TryGetProperty("aeronaveEquipada", out var vNav)) p.AeronaveEquipadaId = vNav.GetString() ?? p.AeronaveEquipadaId;
            if (est.TryGetProperty("skinEquipada", out var vSkin)) p.SkinEquipadaId = vSkin.GetString() ?? p.SkinEquipadaId;
            if (est.TryGetProperty("poderEquipado", out var vPod)) p.PoderEquipadoId = vPod.GetString() ?? p.PoderEquipadoId;

            GestorEstadoGlobal.GuardarTodo();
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
                string carpeta = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CondorTacticoUNAJ");
                Directory.CreateDirectory(carpeta);
                File.WriteAllText(Path.Combine(carpeta, "diagnostico_arranque.log"), sb.ToString(), Encoding.UTF8);
            }
            catch
            {
                // El diagnóstico nunca debe interrumpir el juego
            }
        }

        private static string LeerTexto(JsonElement root, string clave, string porDefecto = "")
            => root.TryGetProperty(clave, out JsonElement v) && v.ValueKind == JsonValueKind.String ? (v.GetString() ?? porDefecto) : porDefecto;

        private static int LeerEntero(JsonElement root, string clave, int porDefecto = 0)
            => root.TryGetProperty(clave, out JsonElement v) && v.ValueKind == JsonValueKind.Number ? v.GetInt32() : porDefecto;

        private static bool LeerBool(JsonElement root, string clave)
            => root.TryGetProperty(clave, out JsonElement v) && (v.ValueKind == JsonValueKind.True);

        // Mensaje de control con el avión, la pintura y el estado del piloto local
        private void EnviarControlRed(string tipo, JsonElement root, string idEmisor = "")
        {
            string piloto = GestorEstadoGlobal.Perfil.NombrePiloto;
            _gestorRed.EnviarMensajeControl(tipo, string.IsNullOrEmpty(idEmisor) ? piloto : idEmisor, piloto, TipoAeronave.F35_Lightning_II,
                LeerTexto(root, "nave", "NAVE_CONDOR_X"), LeerEntero(root, "color", 0x00dcff), LeerBool(root, "listo"),
                LeerTexto(root, "objetivo"), LeerEntero(root, "dano"));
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

        private void EnviarActualizacionRedAlMotor3D()
        {
            if (_vista3D.CoreWebView2 == null) return;
            var salas = _gestorRed.ObtenerSalasLanActivas();
            var listaSalas = new System.Collections.Generic.List<object>(salas.Count);
            for (int i = 0; i < salas.Count; i++)
            {
                var s = salas[i];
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
                    requierePassword = s.RequierePassword
                });
            }

            var paquetes = new System.Collections.Generic.List<PaqueteRedAeronave>();
            _gestorRed.ExtraerPaquetesRecibidos(paquetes);
            var listaPkts = new System.Collections.Generic.List<object>(paquetes.Count);
            foreach (var p in paquetes)
            {
                listaPkts.Add(new
                {
                    tipo = p.TipoMensaje,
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
                    ping = p.Ping
                });
            }

            string ipLocal = ObtenerIpLocalCacheada();

            // Solo se reenvía si llegaron paquetes, si cambió el estado de las salas o como latido cada 1 s
            var firma = new StringBuilder(ipLocal);
            firma.Append('|').Append(_gestorRed.LatenciaRttMs < 0 ? -1 : (int)(_gestorRed.LatenciaRttMs / 5)).Append('|').Append(_gestorRed.ClientesRemotosConectados).Append('|').Append(_gestorRed.ModalidadMultijugador).Append('|').Append(_gestorRed.EquipoLocal);
            foreach (var s in salas) firma.Append('|').Append(s.CodigoSala).Append(':').Append(s.JugadoresConectados);
            string firmaActual = firma.ToString();
            long ahoraTicks = Environment.TickCount64;
            if (listaPkts.Count == 0 && firmaActual == _firmaRedEnviada && ahoraTicks - _ticksUltimoEnvioRed < 1000) return;
            _firmaRedEnviada = firmaActual;
            _ticksUltimoEnvioRed = ahoraTicks;

            var payload = new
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
                    buscando = _gestorRed.DescubrimientoActivo,
                    paquetes = listaPkts
                }
            };

            try
            {
                _vista3D.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(payload));
            }
            catch { }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            _timerRed.Stop();
            _timerRed.Dispose();
            _gestorRed.Dispose();
            GestorEstadoGlobal.GuardarTodo();
            base.OnFormClosing(e);
            // Liberar WebView2 de forma explícita para que sus procesos inicien el cierre sin demora
            if (!e.Cancel)
            {
                _vista3D.Dispose();
            }
        }
    }
}
