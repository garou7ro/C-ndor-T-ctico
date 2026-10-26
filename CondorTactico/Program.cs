// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO 3D (MOTOR WEBGL 2.0 + WEBVIEW2 GPU + RED UDP NATIVA)
// AUTORES:
//   - RONAL ABELIN LARICO CCASO
//   - CLEVER NANDOR MAMANI HUALLPA
//   - JHON YOSSEP HINOJOSA APAZA
//   - JHON ALEX HUARACALLO SUCARI
//   - HECTOR CARLOS TORRES FLORES
// INSTITUCION: UNIVERSIDAD NACIONAL DE JULIACA (UNAJ)
// VERSION: 5.3.0
// ==============================================================================

using System;
using System.Windows.Forms;
using CondorTactico.UI;

namespace CondorTactico
{
    internal static class Program
    {
        /// <summary>
        /// Punto de entrada principal para Cóndor Táctico 3D.
        /// </summary>
        [STAThread]
        static void Main()
        {
#if RECURSOS_CIFRADOS && !PERMITIR_DEPURACION
            // WebView2 admite variables de entorno que abren la depuración remota o cambian el
            // navegador: el ejecutable publicado las ignora para que no se pueda inspeccionar el juego
            foreach (string variable in new[] { "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "WEBVIEW2_BROWSER_EXECUTABLE_FOLDER",
                                                "WEBVIEW2_USER_DATA_FOLDER", "WEBVIEW2_RELEASE_CHANNEL_PREFERENCE", "WEBVIEW2_PIPE_FOR_SCRIPT_DEBUGGER" })
            {
                Environment.SetEnvironmentVariable(variable, null);
            }
#endif
            // Los recursos cifrados se descifran en paralelo con el arranque de la ventana y de WebView2
            RecursosEmpaquetados.IniciarCarga();
            ApplicationConfiguration.Initialize();
            Application.Run(new VentanaJuego3D());
        }
    }
}
