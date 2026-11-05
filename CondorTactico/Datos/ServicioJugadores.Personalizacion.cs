using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace CondorTactico.Datos
{
    public sealed record PersonalizacionAvion(
        [property: JsonPropertyName("esquema")] string Esquema,
        [property: JsonPropertyName("sticker")] string Sticker,
        [property: JsonPropertyName("texto")] string Texto);

    public sealed partial class ServicioJugadores
    {
        public static string LimpiarTextoFuselaje(string? texto)
        {
            // EnumerateRunes reemplaza UTF-16 incompleto antes de normalizar.
            // El límite cuenta caracteres Unicode completos, no mitades de pares.
            string normal = string.Concat((texto ?? "").EnumerateRunes().Select(r => r.ToString())).Normalize(NormalizationForm.FormKC);
            var limpio = new StringBuilder();
            int cantidad = 0;
            bool espacioPendiente = false;
            foreach (var rune in normal.EnumerateRunes())
            {
                // Mismo conjunto que \s en JavaScript: incluye BOM y excluye NEL.
                // Se difiere el espacio hasta después de quitar símbolos o controles.
                if ((rune.Value != 0x85 && Rune.IsWhiteSpace(rune)) || rune.Value == 0xfeff)
                { espacioPendiente = limpio.Length > 0; continue; }
                var categoria = Rune.GetUnicodeCategory(rune);
                bool permitido = categoria is UnicodeCategory.UppercaseLetter or UnicodeCategory.LowercaseLetter or UnicodeCategory.TitlecaseLetter
                    or UnicodeCategory.ModifierLetter or UnicodeCategory.OtherLetter or UnicodeCategory.DecimalDigitNumber
                    or UnicodeCategory.LetterNumber or UnicodeCategory.OtherNumber || rune.Value is '.' or '_' or '-';
                if (!permitido) continue;
                if (espacioPendiente && cantidad < 18) { limpio.Append(' '); cantidad++; }
                espacioPendiente = false;
                if (cantidad >= 18) break;
                limpio.Append(rune.ToString()); cantidad++;
            }
            return limpio.ToString().TrimEnd();
        }

        private static Dictionary<string, PersonalizacionAvion> LeerPersonalizaciones(object? guardadas, IEnumerable<string> inventario)
        {
            var propios = new HashSet<string>(inventario, StringComparer.Ordinal);
            var resultado = new Dictionary<string, PersonalizacionAvion>(StringComparer.Ordinal);
            JsonElement datos = guardadas is JsonElement json && json.ValueKind == JsonValueKind.Object ? json : default;
            foreach (string nave in CatalogoJuego.IdsAeronaves())
            {
                if (!propios.Contains(nave)) continue;
                JsonElement entrada = datos.ValueKind == JsonValueKind.Object && datos.TryGetProperty(nave, out var valor) && valor.ValueKind == JsonValueKind.Object ? valor : default;
                string esquema = Texto(entrada, "esquema", CatalogoJuego.EsquemaInicial);
                string sticker = Texto(entrada, "sticker", CatalogoJuego.StickerInicial);
                if (CatalogoJuego.Buscar(esquema)?.Categoria != CategoriaArticulo.Esquema || !propios.Contains(esquema)) esquema = CatalogoJuego.EsquemaInicial;
                if (CatalogoJuego.Buscar(sticker)?.Categoria != CategoriaArticulo.Sticker || !propios.Contains(sticker)) sticker = CatalogoJuego.StickerInicial;
                resultado[nave] = new(esquema, sticker, LimpiarTextoFuselaje(Texto(entrada, "texto", "")));
            }
            return resultado;
        }

        public ResultadoOperacion GuardarPersonalizacion(long id, string nave, string esquema, string sticker, string texto) => EnTransaccion(() =>
        {
            if (!PoseeEquipo(id, nave, CategoriaArticulo.Aeronave))
                return ResultadoOperacion.Error("Solo puedes personalizar aviones de tu hangar.", "nave");
            if (!PoseeEquipo(id, esquema, CategoriaArticulo.Esquema))
                return ResultadoOperacion.Error("Compra ese esquema antes de aplicarlo.", "esquema");
            if (!PoseeEquipo(id, sticker, CategoriaArticulo.Sticker))
                return ResultadoOperacion.Error("Compra ese sticker antes de aplicarlo.", "sticker");

            var extras = ParsearObjeto(_bd.Escalar<string>("SELECT extras_json FROM perfiles WHERE usuario_id=$p0;", id) ?? "{}");
            extras.TryGetValue("personalizaciones", out var guardadas);
            var inventario = _bd.Consultar("SELECT articulo_id FROM inventario WHERE usuario_id=$p0;", r => r.GetString(0), id);
            var personalizaciones = LeerPersonalizaciones(guardadas, inventario);
            personalizaciones[nave] = new(esquema, sticker, LimpiarTextoFuselaje(texto));
            extras["personalizaciones"] = personalizaciones;
            _bd.Ejecutar("UPDATE perfiles SET extras_json=$p0 WHERE usuario_id=$p1;", JsonSerializer.Serialize(extras), id);
            return new ResultadoOperacion(true, "Personalización aplicada", UsuarioId: id);
        });
    }
}
