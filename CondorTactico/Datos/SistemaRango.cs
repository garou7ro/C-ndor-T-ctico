// ==============================================================================
// CÓNDOR TÁCTICO 3D - MMR (CLASIFICACIÓN COMPETITIVA) Y MEDALLAS
//
// MMR: sistema Elo. Todo piloto empieza con 1000. Tras cada partida competitiva
// entre humanos, el cambio depende de lo esperado: ganar a rivales mejor
// clasificados sube más que ganar a rivales peor clasificados.
//   · Por equipos (1v1, 2v2, 2v2 Arena): MMR medio del equipo contra el medio rival.
//   · Deathmatch (todos contra todos): se compara la posición final con cada rival
//     (como varios duelos a la vez) y se promedia.
//   · Las 10 primeras partidas mueven más puntos (calibración).
// Medallas: de rango (por el MMR máximo alcanzado), de vuelo (horas jugadas) y de
// combate (derribos y victorias competitivas). Se calculan a partir de los datos
// guardados, así que nunca se desincronizan.
// ==============================================================================

using System;
using System.Collections.Generic;
using System.Linq;

namespace CondorTactico.Datos
{
    public sealed record RangoCompetitivo(string Clave, string Nombre, string Division, int MmrMinimo, int MmrSiguiente, string Color);

    public sealed record Medalla(string Id, string Tipo, string Nombre, string Descripcion, string Color);

    public sealed record RivalPartida(int Mmr, int Posicion);

    public static class SistemaRango
    {
        public const int MmrInicial = 1000;
        public const int PartidasCalibracion = 10;
        public const int PartidasParaMostrarRango = 5;

        private static readonly (string Clave, string Nombre, int Min, string Color)[] Ligas =
        {
            ("BRONCE", "Bronce", 0, "#c77b48"),
            ("PLATA", "Plata", 900, "#b8c6d6"),
            ("ORO", "Oro", 1100, "#ffc23d"),
            ("PLATINO", "Platino", 1300, "#5ee6d0"),
            ("DIAMANTE", "Diamante", 1500, "#6fb8ff"),
            ("ELITE", "Élite Cóndor", 1700, "#c77dff"),
            ("LEYENDA", "Leyenda Andina", 1900, "#ff5470")
        };

        public static int FactorK(int partidasClasificatorias) => partidasClasificatorias < PartidasCalibracion ? 40 : 24;

        public static double Esperado(double mmrPropio, double mmrRival) => 1.0 / (1.0 + Math.Pow(10, (mmrRival - mmrPropio) / 400.0));

        /// <summary>Partida por equipos: 1 = victoria, 0 = derrota, 0.5 = empate.</summary>
        public static int DeltaEquipos(int mmrPropio, IReadOnlyCollection<int> mmrAliados, IReadOnlyCollection<int> mmrRivales, double resultado, int partidasClasificatorias)
        {
            if (mmrRivales.Count == 0) return 0;
            double equipo = mmrAliados.Append(mmrPropio).Average();
            double rival = mmrRivales.Average();
            double delta = FactorK(partidasClasificatorias) * (Math.Clamp(resultado, 0, 1) - Esperado(equipo, rival));
            return Limitar(delta);
        }

        /// <summary>Todos contra todos: cada rival es un duelo cuyo resultado sale de la posición final.</summary>
        public static int DeltaTodosContraTodos(int mmrPropio, int posicionPropia, IReadOnlyCollection<RivalPartida> rivales, int partidasClasificatorias)
        {
            if (rivales.Count == 0) return 0;
            double suma = 0;
            foreach (var r in rivales)
            {
                double s = posicionPropia < r.Posicion ? 1.0 : (posicionPropia == r.Posicion ? 0.5 : 0.0);
                suma += s - Esperado(mmrPropio, r.Mmr);
            }
            // Promedio de los duelos con un pequeño extra por tamaño de sala (más rivales, más en juego)
            double factorSala = 1.0 + Math.Min(0.5, (rivales.Count - 1) * 0.1);
            return Limitar(FactorK(partidasClasificatorias) * factorSala * suma / rivales.Count);
        }

        private static int Limitar(double delta) => (int)Math.Clamp(Math.Round(delta, MidpointRounding.AwayFromZero), -60, 60);

        public static RangoCompetitivo Rango(int mmr)
        {
            mmr = Math.Max(0, mmr);
            int idx = 0;
            for (int i = 0; i < Ligas.Length; i++) if (mmr >= Ligas[i].Min) idx = i;
            var liga = Ligas[idx];
            int inicio = idx == 0 ? 600 : liga.Min;                 // Bronce se divide desde 600
            int fin = idx + 1 < Ligas.Length ? Ligas[idx + 1].Min : int.MaxValue;
            if (fin == int.MaxValue)
                return new RangoCompetitivo(liga.Clave, liga.Nombre, "", liga.Min, -1, liga.Color);

            // Tres divisiones por liga: III (entrada), II, I (a punto de subir)
            double tramo = (fin - inicio) / 3.0;
            int div = mmr < inicio + tramo ? 3 : (mmr < inicio + tramo * 2 ? 2 : 1);
            int minDiv = div == 3 ? (idx == 0 ? 0 : liga.Min) : (int)Math.Ceiling(inicio + tramo * (3 - div));
            int sigDiv = div == 1 ? fin : (int)Math.Ceiling(inicio + tramo * (4 - div));
            return new RangoCompetitivo(liga.Clave, liga.Nombre, div == 3 ? "III" : (div == 2 ? "II" : "I"), minDiv, sigDiv, liga.Color);
        }

        public static object DescribirRango(int mmr, int partidasClasificatorias)
        {
            var r = Rango(mmr);
            bool calibrando = partidasClasificatorias < PartidasParaMostrarRango;
            return new
            {
                clave = calibrando ? "SIN_RANGO" : r.Clave,
                nombre = calibrando ? "Sin clasificar" : (string.IsNullOrEmpty(r.Division) ? r.Nombre : $"{r.Nombre} {r.Division}"),
                liga = r.Nombre,
                division = r.Division,
                color = calibrando ? "#a2b4c9" : r.Color,
                mmrMinimo = r.MmrMinimo,
                mmrSiguiente = r.MmrSiguiente,
                calibrando,
                partidasParaRango = Math.Max(0, PartidasParaMostrarRango - partidasClasificatorias)
            };
        }

        // ---------------------------------------------------------------- Medallas
        private static readonly (int Horas, string Id, string Nombre, string Color)[] MedallasVuelo =
        {
            (1, "VUELO_1", "Alas de Bronce", "#c77b48"),
            (5, "VUELO_5", "Alas de Plata", "#b8c6d6"),
            (15, "VUELO_15", "Alas de Oro", "#ffc23d"),
            (40, "VUELO_40", "Alas de Platino", "#5ee6d0"),
            (100, "VUELO_100", "Alas del Cóndor", "#c77dff")
        };

        private static readonly (int Cantidad, string Id, string Nombre, string Color)[] MedallasDerribos =
        {
            (10, "PVP_10", "Cazador", "#c77b48"),
            (50, "PVP_50", "As del Cielo", "#b8c6d6"),
            (200, "PVP_200", "Terror de los Andes", "#ffc23d")
        };

        private static readonly (int Cantidad, string Id, string Nombre, string Color)[] MedallasVictorias =
        {
            (1, "VICT_1", "Primera Sangre", "#c77b48"),
            (25, "VICT_25", "Veterano Competitivo", "#b8c6d6"),
            (100, "VICT_100", "Campeón del Escuadrón", "#ffc23d")
        };

        public static List<Medalla> Medallas(long segundosVuelo, int derribosPvp, int victoriasClasificatorias, int mmrMaximo, int partidasClasificatorias)
        {
            var lista = new List<Medalla>();
            double horas = segundosVuelo / 3600.0;
            foreach (var m in MedallasVuelo)
                if (horas >= m.Horas) lista.Add(new Medalla(m.Id, "vuelo", m.Nombre, $"{m.Horas} {(m.Horas == 1 ? "hora" : "horas")} de vuelo", m.Color));
            foreach (var m in MedallasDerribos)
                if (derribosPvp >= m.Cantidad) lista.Add(new Medalla(m.Id, "combate", m.Nombre, $"{m.Cantidad} pilotos derribados", m.Color));
            foreach (var m in MedallasVictorias)
                if (victoriasClasificatorias >= m.Cantidad) lista.Add(new Medalla(m.Id, "combate", m.Nombre, $"{m.Cantidad} {(m.Cantidad == 1 ? "victoria" : "victorias")} competitivas", m.Color));
            if (partidasClasificatorias >= PartidasParaMostrarRango)
            {
                foreach (var liga in Ligas.Skip(1))
                    if (mmrMaximo >= liga.Min) lista.Add(new Medalla("LIGA_" + liga.Clave, "rango", "Liga " + liga.Nombre, $"Alcanzaste {liga.Min} de MMR", liga.Color));
            }
            return lista;
        }

        /// <summary>Próximas medallas con su progreso (para mostrar qué falta).</summary>
        public static List<object> ProximasMedallas(long segundosVuelo, int derribosPvp, int victoriasClasificatorias)
        {
            var lista = new List<object>();
            double horas = segundosVuelo / 3600.0;
            var vuelo = MedallasVuelo.FirstOrDefault(m => horas < m.Horas);
            if (vuelo.Id != null) lista.Add(new { id = vuelo.Id, nombre = vuelo.Nombre, actual = Math.Round(horas, 1), meta = vuelo.Horas, unidad = "h de vuelo", color = vuelo.Color });
            var derr = MedallasDerribos.FirstOrDefault(m => derribosPvp < m.Cantidad);
            if (derr.Id != null) lista.Add(new { id = derr.Id, nombre = derr.Nombre, actual = (double)derribosPvp, meta = derr.Cantidad, unidad = "derribos", color = derr.Color });
            var vict = MedallasVictorias.FirstOrDefault(m => victoriasClasificatorias < m.Cantidad);
            if (vict.Id != null) lista.Add(new { id = vict.Id, nombre = vict.Nombre, actual = (double)victoriasClasificatorias, meta = vict.Cantidad, unidad = "victorias", color = vict.Color });
            return lista;
        }
    }
}
