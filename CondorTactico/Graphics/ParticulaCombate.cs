// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO (SIMULADOR DE COMBATE AÉREO 2D)
// AUTOR: garou7ro
// VERSION: 3.1.0
// ==============================================================================

using System.Drawing;

namespace CondorTactico
{
    /// <summary>
    /// Estructura de partícula para efectos visuales de postcombustión, chispas y detonaciones aéreas.
    /// Diseñada como Value Type para minimizar la presión sobre el Garbage Collector.
    /// </summary>
    public struct ParticulaCombate
    {
        public float X;
        public float Y;
        public float VX;
        public float VY;
        public float Radio;
        public int VidaRestante;
        public int VidaInicial;
        public Color ColorBase;
    }
}


