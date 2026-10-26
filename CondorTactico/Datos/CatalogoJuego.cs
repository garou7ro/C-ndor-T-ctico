// ==============================================================================
// CÓNDOR TÁCTICO 3D - CATÁLOGO DE LA TIENDA (FUENTE DE PRECIOS DEL SERVIDOR)
// Los precios que se cobran se toman de aquí, no de lo que envía la interfaz:
// así una compra siempre descuenta lo correcto. Al iniciar sesión se envían a
// interfaz.js, que solo conserva los textos y colores de cada artículo.
// ==============================================================================

using System;
using System.Collections.Generic;
using System.Linq;

namespace CondorTactico.Datos
{
    public enum CategoriaArticulo { Aeronave, Apariencia, Mejora, Poder }

    public sealed record ArticuloTienda(string Id, CategoriaArticulo Categoria, int Precio, int PrecioBase = 0, int NivelMaximo = 0, bool PorAvion = false, string? Nombre = null, int? Color = null, string? Descripcion = null, bool SoloRecompensa = false);

    public static class CatalogoJuego
    {
        public const int MonedasIniciales = 600;
        public const string NaveInicial = "NAVE_CONDOR_X";
        public const string SkinInicial = "SKIN_ESTANDAR";
        public const string PoderInicial = "PODER_EMP";

        /// <summary>Las mejoras que no dependen del avión (economía del piloto) se guardan con esta clave.</summary>
        public const string ClavePiloto = "PILOTO";

        private static readonly IReadOnlyList<ArticuloTienda> ArticulosBase = new List<ArticuloTienda>
        {
            new("NAVE_CONDOR_X", CategoriaArticulo.Aeronave, 0),
            new("NAVE_F35", CategoriaArticulo.Aeronave, 0),
            new("NAVE_F22", CategoriaArticulo.Aeronave, 450),
            new("NAVE_B2", CategoriaArticulo.Aeronave, 600),
            // v5.3: cuatro aviones nuevos, cada uno con un rasgo propio
            new("NAVE_HALCON", CategoriaArticulo.Aeronave, 350),
            new("NAVE_VIBORA", CategoriaArticulo.Aeronave, 700),
            new("NAVE_TITAN", CategoriaArticulo.Aeronave, 850),
            new("NAVE_VALKIRIA", CategoriaArticulo.Aeronave, 1500),
            // Precios y perfiles de progresión arcade: no son comparaciones militares.
            new("NAVE_F16V", CategoriaArticulo.Aeronave, 550, Nombre: "F-16V Viper"),
            new("NAVE_GRIPEN_E", CategoriaArticulo.Aeronave, 650, Nombre: "Gripen E"),
            new("NAVE_FA18E", CategoriaArticulo.Aeronave, 750, Nombre: "F/A-18E Super Hornet"),
            new("NAVE_F15EX", CategoriaArticulo.Aeronave, 900, Nombre: "F-15EX Eagle II"),
            new("NAVE_RAFALE", CategoriaArticulo.Aeronave, 1050, Nombre: "Rafale"),
            new("NAVE_TYPHOON", CategoriaArticulo.Aeronave, 1150, Nombre: "Eurofighter Typhoon"),
            new("NAVE_SU57", CategoriaArticulo.Aeronave, 1300, Nombre: "Su-57"),
            new("NAVE_J20", CategoriaArticulo.Aeronave, 1400, Nombre: "J-20"),

            new("SKIN_ESTANDAR", CategoriaArticulo.Apariencia, 0),
            new("SKIN_ORO_IMPERIAL", CategoriaArticulo.Apariencia, 500),
            new("SKIN_CARMESI", CategoriaArticulo.Apariencia, 350),
            new("SKIN_ARTICO_ANDINO", CategoriaArticulo.Apariencia, 300),
            new("SKIN_FURTIVO_NOCTURNO", CategoriaArticulo.Apariencia, 400),

            // Mejoras del avión: cada avión tiene sus propios niveles
            new("MEJORA_BLINDAJE", CategoriaArticulo.Mejora, 0, 180, 5, PorAvion: true),
            new("MEJORA_ESCUDO", CategoriaArticulo.Mejora, 0, 200, 5, PorAvion: true),
            new("MEJORA_MOTOR", CategoriaArticulo.Mejora, 0, 200, 5, PorAvion: true),
            new("MEJORA_CANON", CategoriaArticulo.Mejora, 0, 220, 5, PorAvion: true),
            // Mejora del piloto: multiplica monedas y XP en cualquier avión
            new("MEJORA_ECONOMIA", CategoriaArticulo.Mejora, 0, 200, 5, PorAvion: false),

            new("PODER_EMP", CategoriaArticulo.Poder, 0),
            new("PODER_ESCUDO", CategoriaArticulo.Poder, 400),
            new("PODER_OVERDRIVE", CategoriaArticulo.Poder, 550),
            new("PODER_TERMOBARICO", CategoriaArticulo.Poder, 750),
            // v5.3: poderes cargables (mantener la tecla para cargar, soltar para lanzar)
            new("PODER_LANZA", CategoriaArticulo.Poder, 650),
            new("PODER_SALTO", CategoriaArticulo.Poder, 700),
            new("PODER_ENJAMBRE", CategoriaArticulo.Poder, 800),
            new("PODER_SINGULARIDAD", CategoriaArticulo.Poder, 900)
        };

        // Cada incorporación obtiene automáticamente su propia recompensa de maestría.
        public static readonly IReadOnlyList<ArticuloTienda> Articulos = ArticulosBase.Concat(
            ArticulosBase.Where(a => a.Categoria == CategoriaArticulo.Aeronave).Select((a, i) =>
                new ArticuloTienda("SKIN_MAESTRIA_" + a.Id[5..], CategoriaArticulo.Apariencia, 0,
                    Nombre: "Emblema de maestría · " + (a.Nombre ?? a.Id[5..].Replace('_', ' ')), Color: 0xe8b64c + i * 256,
                    Descripcion: "Acabado cosmético obtenido al completar tres desafíos distintos con este avión.", SoloRecompensa: true))).ToList();

        /// <summary>Lo que todo piloto nuevo tiene desde el primer día.</summary>
        public static readonly string[] InventarioInicial = { "NAVE_CONDOR_X", "NAVE_F35", "SKIN_ESTANDAR", "PODER_EMP" };

        public static ArticuloTienda? Buscar(string? id) =>
            string.IsNullOrEmpty(id) ? null : Articulos.FirstOrDefault(a => a.Id == id);

        public static bool EsAeronave(string? id) => Buscar(id)?.Categoria == CategoriaArticulo.Aeronave;

        public static IEnumerable<string> IdsAeronaves() =>
            Articulos.Where(a => a.Categoria == CategoriaArticulo.Aeronave).Select(a => a.Id);

        public static IEnumerable<ArticuloTienda> MejorasPorAvion() =>
            Articulos.Where(a => a.Categoria == CategoriaArticulo.Mejora && a.PorAvion);

        /// <summary>Precio del siguiente nivel de una mejora: precio base × (nivel actual + 1).</summary>
        public static int PrecioMejora(ArticuloTienda mejora, int nivelActual) =>
            mejora.PrecioBase * (Math.Max(0, nivelActual) + 1);

        /// <summary>Tabla de precios para la interfaz (sincroniza la tienda con el servidor).</summary>
        public static object TablaPrecios() => Articulos.Select(a => new
        {
            id = a.Id,
            categoria = a.Categoria.ToString(),
            precio = a.Precio,
            precioBase = a.PrecioBase,
            nivelMax = a.NivelMaximo,
            porAvion = a.PorAvion,
            nombre = a.Nombre,
            color = a.Color,
            desc = a.Descripcion,
            soloRecompensa = a.SoloRecompensa
        }).ToList();
    }
}
