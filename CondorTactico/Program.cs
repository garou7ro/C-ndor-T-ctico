// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO 3D (MOTOR WEBGL 2.0 + WEBVIEW2 GPU + RED UDP NATIVA)
// AUTOR: garou7ro
// VERSION: 5.1.0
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
            ApplicationConfiguration.Initialize();
            Application.Run(new VentanaJuego3D());
        }
    }
}
