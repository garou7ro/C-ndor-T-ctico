using System.Text.Json;
using CondorTactico.Datos;

internal static class FlotaTests
{
    private static readonly string[] Nuevos = { "NAVE_F15EX", "NAVE_F16V", "NAVE_FA18E", "NAVE_RAFALE", "NAVE_TYPHOON", "NAVE_GRIPEN_E", "NAVE_SU57", "NAVE_J20" };

    public static int Ejecutar()
    {
        Check(CatalogoJuego.IdsAeronaves().Count() == 16, "No se conservó la flota de dieciséis aviones.");
        Check(CatalogoJuego.IdsAeronaves().Select(id => CatalogoJuego.Buscar(id)!.Nombre).Where(nombre => !string.IsNullOrWhiteSpace(nombre)).Distinct().Count() == 16, "Las dieciséis naves deben tener nombres propios.");
        Check(CatalogoJuego.IdsAeronaves().All(id => CatalogoJuego.Buscar("SKIN_MAESTRIA_" + id[5..]) is { SoloRecompensa: true, Categoria: CategoriaArticulo.Apariencia }), "Una aeronave carece de cosmético de maestría.");
        Console.WriteLine("PASS catálogo de dieciséis naves originales con identidad y maestría");

        foreach (string nave in Nuevos)
        {
            string ruta = Path.Combine(Path.GetTempPath(), "condor-flota-" + Guid.NewGuid() + ".db");
            try
            {
                long id;
                using (var bd = new BaseDatosJuego(ruta))
                {
                    var servicio = new ServicioJugadores(bd);
                    id = servicio.Registrar("prueba", "clave123", "PILOTO").UsuarioId;
                    Check(!servicio.GuardarLoadout(id, 1, "Sin comprar", nave, "SKIN_ESTANDAR", "PODER_EMP").Ok, "Se permitió guardar una aeronave sin comprar: " + nave);
                    // Ganancias normales de campaña; no se inyectan saldos en el perfil.
                    servicio.RegistrarPartida(id, Resultado("NAVE_CONDOR_X"));
                    servicio.RegistrarPartida(id, Resultado("NAVE_CONDOR_X"));
                    int saldo = (int)servicio.ObtenerPerfil(id)["monedas"]!;
                    var articulo = CatalogoJuego.Buscar(nave)!;
                    Check(articulo.Precio > 0 && servicio.Comprar(id, nave).Ok, "No se pudo adquirir " + nave);
                    var perfil = servicio.ObtenerPerfil(id);
                    Check((string)perfil["aeronaveEquipada"]! == nave, "La compra equipó otra aeronave.");
                    Check((int)perfil["monedas"]! == saldo - articulo.Precio + 150, "No se cobró el precio oficial o el logro de primera compra.");
                    Check(!servicio.Comprar(id, nave).Ok, "Se cobró una segunda compra de la misma aeronave.");
                    servicio.RegistrarPartida(id, Resultado(nave, desafios: true));
                    var maestria = JsonSerializer.SerializeToElement(servicio.ObtenerPerfil(id)).GetProperty("maestria");
                    Check(maestria.GetProperty(nave).GetProperty("xp").GetInt32() == 3, "No se registraron los desafíos propios de " + nave);
                    string skin = "SKIN_MAESTRIA_" + nave[5..];
                    Check(servicio.GuardarLoadout(id, 3, "Configuración " + nave, nave, skin, "PODER_EMP").Ok, "No se guardó el cosmético ganado.");
                    servicio.GuardarEstado(id, Json("""{"aeronaveEquipada":"NAVE_CONDOR_X","skinEquipada":"SKIN_ESTANDAR"}"""));
                    Check(servicio.EquiparLoadout(id, 3).Ok, "No se pudo recuperar el loadout.");
                    perfil = servicio.ObtenerPerfil(id);
                    Check((string)perfil["aeronaveEquipada"]! == nave && (string)perfil["skinEquipada"]! == skin, "El loadout perdió la identidad de la aeronave.");
                }
                using (var bd = new BaseDatosJuego(ruta))
                {
                    var perfil = new ServicioJugadores(bd).ObtenerPerfil(id);
                    Check((string)perfil["aeronaveEquipada"]! == nave, "La aeronave no persistió al reiniciar.");
                    Check(((List<string>)perfil["comprados"]!).Contains("NAVE_F35"), "Se perdió el inventario inicial.");
                    Check(bd.Escalar<int>("PRAGMA user_version;") == 3, "La ampliación alteró innecesariamente el esquema.");
                }
            }
            finally
            {
                Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                foreach (string sufijo in new[] { "", "-wal", "-shm" }) if (File.Exists(ruta + sufijo)) File.Delete(ruta + sufijo);
            }
            Console.WriteLine("PASS adquirir, equipar, conservar, configurar y dominar " + nave);
        }
        return 1 + Nuevos.Length;
    }
    private static JsonElement Resultado(string nave, bool desafios = false) => JsonSerializer.SerializeToElement(new
    {
        partidaId = Guid.NewGuid().ToString("D"),
        modalidad = "CampanaCasual",
        nivelCampana = 1,
        victoria = true,
        nave,
        tiempoMisionSegundos = desafios ? 60 : 0,
        disparos = desafios ? 20 : 0,
        impactos = desafios ? 10 : 0
    });
    private static JsonElement Json(string texto) { using var doc = JsonDocument.Parse(texto); return doc.RootElement.Clone(); }
    private static void Check(bool condicion, string mensaje) { if (!condicion) throw new Exception(mensaje); }
}
