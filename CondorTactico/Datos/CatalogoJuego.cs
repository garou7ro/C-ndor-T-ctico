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
    public enum CategoriaArticulo { Aeronave, Apariencia, Mejora, Poder, Esquema, Sticker }

    public sealed record ArticuloTienda(string Id, CategoriaArticulo Categoria, int Precio, int PrecioBase = 0, int NivelMaximo = 0, bool PorAvion = false, string? Nombre = null, int? Color = null, string? Descripcion = null, bool SoloRecompensa = false);

    public static class CatalogoJuego
    {
        public const int MonedasIniciales = 600;
        public const string NaveInicial = "NAVE_CONDOR_X";
        public const string SkinInicial = "SKIN_ESTANDAR";
        public const string PoderInicial = "PODER_EMP";
        public const string EsquemaInicial = "ESQUEMA_LISO";
        public const string StickerInicial = "STICKER_NINGUNO";

        /// <summary>Las mejoras que no dependen del avión (economía del piloto) se guardan con esta clave.</summary>
        public const string ClavePiloto = "PILOTO";

        private static readonly IReadOnlyList<ArticuloTienda> ArticulosBase = new List<ArticuloTienda>
        {
            new("NAVE_CONDOR_X", CategoriaArticulo.Aeronave, 0, Nombre: "Cóndor Áureo"),
            new("NAVE_F35", CategoriaArticulo.Aeronave, 0, Nombre: "Prisma NX"),
            new("NAVE_F22", CategoriaArticulo.Aeronave, 450, Nombre: "Espectro V"),
            new("NAVE_B2", CategoriaArticulo.Aeronave, 600, Nombre: "Eclipse B‑2"),
            // Identidades de ciencia ficción: los ID históricos preservan el progreso.
            new("NAVE_HALCON", CategoriaArticulo.Aeronave, 350, Nombre: "Saeta"),
            new("NAVE_VIBORA", CategoriaArticulo.Aeronave, 700, Nombre: "Ofidio"),
            new("NAVE_TITAN", CategoriaArticulo.Aeronave, 850, Nombre: "Bastión"),
            new("NAVE_VALKIRIA", CategoriaArticulo.Aeronave, 1500, Nombre: "Serafín"),
            // Precios de progresión arcade independientes de la apariencia.
            new("NAVE_F16V", CategoriaArticulo.Aeronave, 550, Nombre: "Aguijón"),
            new("NAVE_GRIPEN_E", CategoriaArticulo.Aeronave, 650, Nombre: "Libélula"),
            new("NAVE_FA18E", CategoriaArticulo.Aeronave, 750, Nombre: "Manta"),
            new("NAVE_F15EX", CategoriaArticulo.Aeronave, 900, Nombre: "Martillo"),
            new("NAVE_RAFALE", CategoriaArticulo.Aeronave, 1050, Nombre: "Quimera"),
            new("NAVE_TYPHOON", CategoriaArticulo.Aeronave, 1150, Nombre: "Tempestad"),
            new("NAVE_SU57", CategoriaArticulo.Aeronave, 1300, Nombre: "Némesis"),
            new("NAVE_J20", CategoriaArticulo.Aeronave, 1400, Nombre: "Leviatán"),

            new("SKIN_ESTANDAR", CategoriaArticulo.Apariencia, 0),
            new("SKIN_ORO_IMPERIAL", CategoriaArticulo.Apariencia, 500),
            new("SKIN_CARMESI", CategoriaArticulo.Apariencia, 350),
            new("SKIN_ARTICO_ANDINO", CategoriaArticulo.Apariencia, 300),
            new("SKIN_FURTIVO_NOCTURNO", CategoriaArticulo.Apariencia, 400),
            new("SKIN_GLACIAR", CategoriaArticulo.Apariencia, 180, Nombre: "Glaciar polar", Color: 0x94fcff),
            new("SKIN_COBRE", CategoriaArticulo.Apariencia, 240, Nombre: "Cobre solar", Color: 0xc56c39),
            new("SKIN_OCASO", CategoriaArticulo.Apariencia, 260, Nombre: "Ocaso andino", Color: 0xff764e),
            new("SKIN_AMATISTA", CategoriaArticulo.Apariencia, 360, Nombre: "Amatista", Color: 0x9568f5),
            new("SKIN_LAGUNA", CategoriaArticulo.Apariencia, 300, Nombre: "Laguna turquesa", Color: 0x23bbaa),
            new("SKIN_OBSIDIANA", CategoriaArticulo.Apariencia, 320, Nombre: "Titanio nocturno", Color: 0x576579),

            new("ESQUEMA_LISO", CategoriaArticulo.Esquema, 0, Nombre: "Pintura limpia"),
            new("ESQUEMA_VECTOR", CategoriaArticulo.Esquema, 220, Nombre: "Vector"),
            new("ESQUEMA_CAMUFLAJE", CategoriaArticulo.Esquema, 280, Nombre: "Quebrada"),
            new("ESQUEMA_CIRCUITO", CategoriaArticulo.Esquema, 360, Nombre: "Circuito"),
            new("ESQUEMA_AURORA", CategoriaArticulo.Esquema, 420, Nombre: "Aurora"),
            new("STICKER_NINGUNO", CategoriaArticulo.Sticker, 0, Nombre: "Sin sticker"),
            new("STICKER_CONDOR", CategoriaArticulo.Sticker, 180, Nombre: "Ala del Cóndor"),
            new("STICKER_RAYO", CategoriaArticulo.Sticker, 160, Nombre: "Rayo"),
            new("STICKER_INTI", CategoriaArticulo.Sticker, 220, Nombre: "Sol Inti"),
            new("STICKER_ORBITA", CategoriaArticulo.Sticker, 240, Nombre: "Órbita"),
            new("STICKER_GARRA", CategoriaArticulo.Sticker, 200, Nombre: "Garra"),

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
        public static readonly string[] InventarioInicial = { "NAVE_CONDOR_X", "NAVE_F35", "SKIN_ESTANDAR", "PODER_EMP", EsquemaInicial, StickerInicial };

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
