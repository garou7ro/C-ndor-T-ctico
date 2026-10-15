// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO (SIMULADOR DE COMBATE AÉREO 2D)
// AUTOR: garou7ro
// VERSION: 3.1.0
// ==============================================================================

using System;
using System.Windows.Forms;

namespace CondorTactico
{
    internal static class Program
    {
        /// <summary>
        /// Punto de entrada principal para el simulador Cóndor Táctico.
        /// </summary>
        [STAThread]
        static void Main()
        {
            ApplicationConfiguration.Initialize();
            Application.Run(new VentanaCombateTactico());
        }
    }
}

