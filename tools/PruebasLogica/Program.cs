using System.Text.Json;
using CondorTactico.Datos;

var pruebas = new (string Nombre, Action Ejecutar)[]
{
    ("snapshots atrasados no reponen saldo ni estadísticas", () => ConDatos((db, servicio, id, _) =>
    {
        Check(servicio.Comprar(id, "NAVE_F22").Ok, "comprar F22");
        int saldo = db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id);
        servicio.GuardarEstado(id, Json("""{"monedas":999999,"xp":999999,"bajas":99999,"logros":["LOGRO_MILLONARIO"]}"""));
        Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == saldo, "saldo sobrescrito");
        Check(!servicio.Comprar(id, "NAVE_B2").Ok, "segunda compra sin fondos");
        Check(db.Escalar<int>("SELECT xp FROM perfiles WHERE usuario_id=$p0;", id) == 0, "XP sobrescrita");
    })),
    ("dos controladores y regalo durante compra respetan el saldo", () => ConDatos((db, _, id, ruta) =>
    {
        using var a = new ControladorDatosJuego(ruta, ruta + ".token-a");
        using var b = new ControladorDatosJuego(ruta, ruta + ".token-b");
        var acceso = Json("""{"usuario":"prueba","contrasena":"clave123"}""");
        a.Procesar("iniciarSesion", acceso); b.Procesar("iniciarSesion", acceso);
        var compra = Respuesta(a.Procesar("comprarArticulo", Json("""{"id":"NAVE_F22","estado":{"monedas":600}}"""))!);
        Check(compra.GetProperty("ok").GetBoolean(), "primera compra falló");
        var segunda = Respuesta(b.Procesar("comprarArticulo", Json("""{"id":"NAVE_B2","estado":{"monedas":600}}"""))!);
        Check(!segunda.GetProperty("ok").GetBoolean(), "snapshot repuso fondos");
        a.Procesar("guardarEstado", Json("""{"estado":{"monedas":800}}"""));
        a.Procesar("reclamarRegaloDiario", Json("{}"));
        Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == 500, "compra/regalo perdieron el descuento");
    })),
    ("cada ranura solo admite su categoría y propiedad", () => ConDatos((db, servicio, id, _) =>
    {
        servicio.GuardarEstado(id, Json("""{"aeronaveEquipada":"PODER_EMP","skinEquipada":"NAVE_F35","poderEquipado":"SKIN_ESTANDAR"}"""));
        var p = servicio.ObtenerPerfil(id);
        Check((string)p["aeronaveEquipada"]! == "NAVE_CONDOR_X" && (string)p["skinEquipada"]! == "SKIN_ESTANDAR" && (string)p["poderEquipado"]! == "PODER_EMP", "categoría incorrecta");
        servicio.GuardarEstado(id, Json("""{"aeronaveEquipada":"NAVE_B2"}"""));
        Check((string)servicio.ObtenerPerfil(id)["aeronaveEquipada"]! == "NAVE_CONDOR_X", "avión ajeno equipado");
    })),
    ("perfiles antiguos con categorías incorrectas se reparan al cargar", () => ConDatos((db, servicio, id, _) =>
    {
        db.Ejecutar("UPDATE perfiles SET nave_equipada='PODER_EMP',skin_equipada='NAVE_F35',poder_equipado='SKIN_ESTANDAR' WHERE usuario_id=$p0;",id);
        var p=servicio.ObtenerPerfil(id);
        Check((string)p["aeronaveEquipada"]! == "NAVE_CONDOR_X" && (string)p["skinEquipada"]! == "SKIN_ESTANDAR" && (string)p["poderEquipado"]! == "PODER_EMP", "perfil antiguo no reparado");
    })),
    ("regalo diario idempotente, racha y medianoche local", () => ConDatos((db, _, id, _) =>
    {
        var reloj = new Reloj(new DateTimeOffset(2026, 10, 26, 23, 59, 0, TimeSpan.FromHours(-5)));
        var s = new ServicioJugadores(db, reloj);
        Check(s.ReclamarRegaloDiario(id).Premio == 200, "primer regalo");
        Check(!s.ReclamarRegaloDiario(id).Ok, "regalo duplicado");
        reloj.Ahora = reloj.Ahora.AddMinutes(2);
        Check(s.ReclamarRegaloDiario(id).Premio == 250, "medianoche local o racha");
        reloj.Ahora = reloj.Ahora.AddDays(2);
        var tercero = s.ReclamarRegaloDiario(id);
        Check(tercero.Premio == 200 && tercero.RachaDias == 1, "la racha no se reinició");
    })),
    ("resultados repetidos no duplican recompensas, MMR ni historial", () => ConDatos((db, servicio, id, ruta) =>
    {
        var resultado = Resultado("Multijugador_1v1");
        var primero = JsonSerializer.Serialize(servicio.RegistrarPartida(id, resultado));
        int saldo = db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id);
        using var db2 = new BaseDatosJuego(ruta);
        var repetido = JsonSerializer.Serialize(new ServicioJugadores(db2).RegistrarPartida(id, resultado));
        Check(primero == repetido, "respuesta no idempotente");
        Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == saldo, "premios duplicados");
        Check(db.Escalar<int>("SELECT COUNT(*) FROM partidas WHERE usuario_id=$p0;", id) == 1, "historial duplicado");
        Check(db.Escalar<int>("SELECT mmr FROM perfiles WHERE usuario_id=$p0;", id) == 1020, "MMR duplicado");
        Check(db.Escalar<int>("SELECT segundos_vuelo FROM perfiles WHERE usuario_id=$p0;", id) == 60, "tiempo duplicado");
    })),
    ("premios nativos ignoran importes enviados y conservan estrellas", () => ConDatos((db, servicio, id, _) =>
    {
        var resultado = Resultado("CampanaCasual");
        var respuesta = JsonSerializer.SerializeToElement(servicio.RegistrarPartida(id, resultado));
        Check(respuesta.GetProperty("monedasGanadas").GetInt32() == 350, "se aceptaron monedas enviadas");
        Check(respuesta.GetProperty("xpGanada").GetInt32() == 188, "se aceptó XP enviada");
        Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == 1100, "recompensa/logro incorrectos");
        Check(db.Escalar<int>("SELECT estrellas FROM progreso_campana WHERE usuario_id=$p0 AND nivel=1;", id) == 3, "estrellas no guardadas");
        Check(db.Escalar<int>("SELECT nivel_max_campana FROM perfiles WHERE usuario_id=$p0;", id) == 2, "misión no desbloqueada");
        servicio.GuardarEstado(id, Json("""{"nivelMaxCampana":1,"estrellasNivel":{},"partidas":0}"""));
        Check(db.Escalar<int>("SELECT partidas FROM perfiles WHERE usuario_id=$p0;", id) == 1, "snapshot borró estadísticas");
    })),
    ("operación Titicaca guarda mejores marcas separadas, fija recompensa y conserva campaña y MMR", () => ConDatos((db, servicio, id, _) =>
    {
        var resultado = Json(JsonSerializer.Serialize(new { partidaId = Guid.NewGuid(), modalidad = "CampanaIntercepcion", nivelCampana = 10, victoria = true, estrellas = 3, puntaje = 2200, tiempoMisionSegundos = 240, monedasGanadas = 999999, competitivo = new { clasificatoria = true } }));
        var respuesta = JsonSerializer.SerializeToElement(servicio.RegistrarPartida(id, resultado));
        Check(respuesta.GetProperty("monedasGanadas").GetInt32() == 480, "se aceptó recompensa de nivel ajeno");
        Check(respuesta.GetProperty("xpGanada").GetInt32() == 212, "experiencia de vuelo incorrecta");
        Check(db.Escalar<int>("SELECT nivel_max_campana FROM perfiles WHERE usuario_id=$p0;", id) == 1, "operación saltó campaña clásica");
        Check(db.Escalar<int>("SELECT COUNT(*) FROM progreso_campana WHERE usuario_id=$p0;", id) == 0, "operación ocupó estrellas clásicas");
        Check(db.Escalar<int>("SELECT mmr FROM perfiles WHERE usuario_id=$p0;", id) == 1000, "operación alteró MMR");
        var mejor = JsonSerializer.SerializeToElement(servicio.ObtenerPerfil(id)["operacionTiticaca"]);
        Check(mejor.GetProperty("estrellas").GetInt32() == 3 && mejor.GetProperty("mejorPuntaje").GetInt32() == 2200, "mejor marca perdida");
        int saldo = db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id);
        servicio.RegistrarPartida(id, resultado);
        Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == saldo, "premio duplicado");
        servicio.RegistrarPartida(id, Json(JsonSerializer.Serialize(new { partidaId = Guid.NewGuid(), modalidad = "CampanaIntercepcion", victoria = true, estrellas = 1, puntaje = 1200 })));
        mejor = JsonSerializer.SerializeToElement(servicio.ObtenerPerfil(id)["operacionTiticaca"]);
        Check(mejor.GetProperty("estrellas").GetInt32() == 3 && mejor.GetProperty("mejorPuntaje").GetInt32() == 2200, "repetir empeoró la marca");
        servicio.RegistrarPartida(id, Json(JsonSerializer.Serialize(new { partidaId = Guid.NewGuid(), modalidad = "CampanaIntercepcion", victoria = false, estrellas = 3, puntaje = 9999 })));
        mejor = JsonSerializer.SerializeToElement(servicio.ObtenerPerfil(id)["operacionTiticaca"]);
        Check(mejor.GetProperty("mejorPuntaje").GetInt32() == 2200, "derrota actualizó marca");
    })),
    ("fallo de persistencia revierte también los premios", () => ConDatos((db, servicio, id, _) =>
    {
        db.Ejecutar("CREATE TRIGGER fallo BEFORE INSERT ON resultados_procesados BEGIN SELECT RAISE(ABORT,'fallo simulado'); END;");
        bool fallo = false;
        try { servicio.RegistrarPartida(id, Resultado("CampanaCasual")); } catch { fallo = true; }
        Check(fallo, "no se ejecutó el fallo");
        Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == 600 && db.Escalar<int>("SELECT COUNT(*) FROM partidas;") == 0, "resultado parcial persistido");
    })),
    ("rareza y logro de carga se premian una sola vez", () => ConDatos((db, servicio, id, _) =>
    {
        for (int i = 0; i < 2; i++)
            servicio.RegistrarPartida(id, Json(JsonSerializer.Serialize(new { partidaId = Guid.NewGuid(), modalidad = "CampanaCasual", victoria = false, rarezas = new[] { "RAREZA_AURORA", "RAREZA_AURORA", "inventada" }, cargasMaximas = 1 })));
        Check(db.Escalar<int>("SELECT COUNT(*) FROM logros WHERE usuario_id=$p0 AND logro_id='RAREZA_AURORA';", id) == 1, "rareza duplicada");
        Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == 1030, "premios repetidos o desconocidos");
    })),
    ("tokens rotan, caducan y se revocan al cambiar contraseña", () => ConDatos((db, _, id, _) =>
    {
        var reloj = new Reloj(DateTimeOffset.UtcNow);
        var s = new ServicioJugadores(db, reloj);
        string a = s.CrearTokenSesion(id), b = s.CrearTokenSesion(id);
        Check(s.ValidarTokenSesion(a) == null && s.ValidarTokenSesion(b) == id, "token anterior aún válido");
        Check(db.Escalar<int>("SELECT COUNT(*) FROM sesiones;") == 1, "tokens acumulados");
        reloj.Ahora = reloj.Ahora.AddDays(31);
        Check(s.ValidarTokenSesion(b) == null, "token sin caducidad");
        string c = s.CrearTokenSesion(id);
        Check(s.CambiarContrasena(id, "clave123", "nueva123").Ok && s.ValidarTokenSesion(c) == null, "sesión no revocada");
    })),
    ("migración de esquema conserva perfiles e invalida tokens antiguos", () =>
    {
        string ruta = Ruta();
        try
        {
            using (var db = new BaseDatosJuego(ruta))
            {
                var s = new ServicioJugadores(db); long id = s.Registrar("prueba", "clave123", "PILOTO").UsuarioId;
                s.CrearTokenSesion(id);
                db.Ejecutar("DROP TABLE datos_jugabilidad; DROP TABLE maestria_avion; DROP TABLE contratos_juego; DROP TABLE loadouts; DROP INDEX ix_invitado_local; ALTER TABLE usuarios DROP COLUMN invitado; ALTER TABLE partidas DROP COLUMN informe_json;");
                db.Ejecutar("DROP INDEX ix_sesiones_usuario; ALTER TABLE sesiones DROP COLUMN expira_en; DROP TABLE resultados_procesados; PRAGMA user_version=1;");
            }
            using (var db = new BaseDatosJuego(ruta))
                Check(db.Escalar<int>("PRAGMA user_version;") == 3 && db.Escalar<int>("SELECT monedas FROM perfiles;") == 600 && db.Escalar<int>("SELECT COUNT(*) FROM sesiones;") == 0, "migración no preservó datos");
        }
        finally { Limpiar(ruta); }
    }),
    ("migración única de progreso anterior conserva monedas y mejoras", () =>
    {
        string ruta = Ruta();
        try
        {
            using var db = new BaseDatosJuego(ruta); var s = new ServicioJugadores(db);
            var legado = Json("""{"monedas":2000,"xp":123,"comprados":["NAVE_B2"],"aeronaveEquipada":"NAVE_B2","estrellasNivel":{"1":3},"mejoras":{"MEJORA_BLINDAJE":2}}""");
            var r = s.Registrar("prueba", "clave123", "PILOTO", legado);
            Check(r.Ok && (int)s.ObtenerPerfil(r.UsuarioId)["monedas"]! == 2000, "economía antigua perdida");
            Check(db.Escalar<int>("SELECT nivel FROM mejoras_nave WHERE usuario_id=$p0;", r.UsuarioId) == 2, "mejora antigua perdida");
            var otro = s.Registrar("segundo", "clave123", "OTRO", legado);
            Check((int)s.ObtenerPerfil(otro.UsuarioId)["monedas"]! == 600, "legado importado más de una vez");
        }
        finally { Limpiar(ruta); }
    })
};
foreach (var p in pruebas) { p.Ejecutar(); Console.WriteLine("PASS " + p.Nombre); }
int jugabilidad = JugabilidadTests.Ejecutar();
int flota = FlotaTests.Ejecutar();
int cosmeticos = CosmeticosTests.Ejecutar();
Console.WriteLine($"{pruebas.Length + jugabilidad + flota + cosmeticos} pruebas de lógica aprobadas.");

static JsonElement Json(string texto) { using var doc = JsonDocument.Parse(texto); return doc.RootElement.Clone(); }
static JsonElement Respuesta(List<object> lista) => JsonSerializer.SerializeToElement(lista[0]);
static void Check(bool condicion, string mensaje) { if (!condicion) throw new Exception(mensaje); }
static JsonElement Resultado(string modalidad) => Json(JsonSerializer.Serialize(new { partidaId = Guid.NewGuid(), modalidad, victoria = true, estrellas = 3, tiempoMisionSegundos = 60, monedasGanadas = 99999999, xpGanada = 99999999, competitivo = new { clasificatoria = true, rivales = new[] { 1000 } } }));
static string Ruta() => Path.Combine(Path.GetTempPath(), "condor-regresion-" + Guid.NewGuid() + ".db");
static void Limpiar(string ruta) { Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools(); foreach (string sufijo in new[] { "", "-wal", "-shm", ".token-a", ".token-b" }) if (File.Exists(ruta + sufijo)) File.Delete(ruta + sufijo); }
static void ConDatos(Action<BaseDatosJuego, ServicioJugadores, long, string> prueba)
{
    string ruta = Ruta();
    try { using var db = new BaseDatosJuego(ruta); var s = new ServicioJugadores(db); long id = s.Registrar("prueba", "clave123", "PILOTO").UsuarioId; prueba(db, s, id, ruta); }
    finally { Limpiar(ruta); }
}
sealed class Reloj(DateTimeOffset ahora) : TimeProvider
{
    public DateTimeOffset Ahora { get; set; } = ahora;
    public override DateTimeOffset GetUtcNow() => Ahora.ToUniversalTime();
    public override TimeZoneInfo LocalTimeZone => TimeZoneInfo.CreateCustomTimeZone("Prueba", TimeSpan.FromHours(-5), "Prueba", "Prueba");
}
