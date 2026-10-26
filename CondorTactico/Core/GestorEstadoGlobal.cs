// ==============================================================================
// PROYECTO: CÓNDOR TÁCTICO 3D
// AUTORES:
//   - RONAL ABELIN LARICO CCASO
//   - CLEVER NANDOR MAMANI HUALLPA
//   - JHON YOSSEP HINOJOSA APAZA
//   - JHON ALEX HUARACALLO SUCARI
//   - HECTOR CARLOS TORRES FLORES
// INSTITUCION: UNIVERSIDAD NACIONAL DE JULIACA (UNAJ)
// VERSION: 5.3.0
// ==============================================================================
//
// Desde la v5.2.0 el progreso de cada piloto vive en la base de datos SQLite
// (Datos/BaseDatosJuego.cs) con una cuenta por persona. Aquí solo quedan los
// tipos compartidos y el piloto con sesión iniciada, que usa la red para
// identificarse en las salas. El antiguo perfil JSON y el catálogo duplicado
// (que ya no coincidía con el del juego) se retiraron.
// ==============================================================================

using System;
using System.IO;

namespace CondorTactico
{
    /// <summary>
    /// Modalidades de partida. El número viaja en el código de sala (CT-XXXXXXXX-XXXX-N),
    /// así que los valores existentes no deben cambiar.
    /// </summary>
    public enum ModalidadPartida
    {
        CampanaCasual = 0,
        BatallaLibre = 1,
        TutorialInteractivo = 2,
        Multijugador_1v1 = 3,
        Multijugador_2v2 = 4,
        Multijugador_Cooperativo = 5,
        // Mundo 3D abierto (vuelo libre en todas las direcciones)
        Multijugador_Deathmatch = 6,
        Multijugador_2v2_Arena = 7
    }

    public static class InfoModalidad
    {
        public static int MaxJugadores(ModalidadPartida m) => m switch
        {
            ModalidadPartida.Multijugador_1v1 => 2,
            ModalidadPartida.Multijugador_Deathmatch => 8,
            _ => 4
        };

        public static bool EsMultijugador(string modalidad) =>
            !string.IsNullOrEmpty(modalidad) && modalidad.StartsWith("Multijugador", StringComparison.Ordinal);

        /// <summary>Modos competitivos entre pilotos: cuentan para el MMR si todos son humanos.</summary>
        public static bool EsCompetitivo(string modalidad) =>
            modalidad == nameof(ModalidadPartida.Multijugador_1v1) ||
            modalidad == nameof(ModalidadPartida.Multijugador_2v2) ||
            modalidad == nameof(ModalidadPartida.Multijugador_Deathmatch) ||
            modalidad == nameof(ModalidadPartida.Multijugador_2v2_Arena);
    }

    /// <summary>
    /// Estado global mínimo: carpeta de datos y piloto con sesión iniciada.
    /// </summary>
    public static class GestorEstadoGlobal
    {
        public static readonly string DirectorioDatos = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "CondorTacticoUNAJ");

        private static string _nombrePiloto = "PILOTO";

        /// <summary>
        /// Nombre del piloto con sesión iniciada (identifica al jugador en la red).
        /// </summary>
        public static string NombrePilotoActivo
        {
            get => _nombrePiloto;
            set => _nombrePiloto = string.IsNullOrWhiteSpace(value) ? "PILOTO" : value.Replace('|', '_').Trim();
        }

        public static long? UsuarioActivoId { get; set; }
    }
}
