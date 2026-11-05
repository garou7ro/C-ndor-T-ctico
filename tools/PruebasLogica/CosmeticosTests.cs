using System.Text.Json;
using CondorTactico.Datos;

internal static class CosmeticosTests
{
    public static int Ejecutar()
    {
        var pruebas = new (string Nombre, Action Ejecutar)[]
        {
            ("cosméticos gratuitos actualizan perfiles antiguos sin alterar progreso", () => ConDatos((db, servicio, id, _) =>
            {
                db.Ejecutar("DELETE FROM inventario WHERE usuario_id=$p0 AND articulo_id IN ('ESQUEMA_LISO','STICKER_NINGUNO');", id);
                db.Ejecutar("UPDATE perfiles SET extras_json='{\"redPermitida\":true,\"marcaAnterior\":42}' WHERE usuario_id=$p0;", id);
                var p = Perfil(servicio, id);
                Check(p.GetProperty("comprados").EnumerateArray().Any(a => a.GetString() == "ESQUEMA_LISO"), "falta esquema gratuito");
                Check(p.GetProperty("comprados").EnumerateArray().Any(a => a.GetString() == "STICKER_NINGUNO"), "falta sticker vacío");
                Check(Acabado(p, "NAVE_F35").GetProperty("esquema").GetString() == "ESQUEMA_LISO", "default de avión antiguo");
                Check(p.GetProperty("monedas").GetInt32() == 600 && p.GetProperty("marcaAnterior").GetInt32() == 42 && p.GetProperty("redPermitida").GetBoolean(), "se alteró progreso anterior");
                Check(db.Escalar<int>("PRAGMA user_version;") == 3 && db.Escalar<int>("SELECT COUNT(*) FROM compras;") == 0, "migración innecesaria o compra ficticia");
            })),
            ("tienda cobra catálogo una sola vez y conserva las ranuras al comprar un sticker", () => ConDatos((db, servicio, id, ruta) =>
            {
                using var a = new ControladorDatosJuego(ruta, ruta + ".token-a");
                using var b = new ControladorDatosJuego(ruta, ruta + ".token-b");
                a.Procesar("iniciarSesion", Json("""{"usuario":"prueba","contrasena":"clave123"}"""));
                b.Procesar("iniciarSesion", Json("""{"usuario":"prueba","contrasena":"clave123"}"""));
                var solicitud = Json("""{"id":"STICKER_ORBITA","precio":0,"estado":{"monedas":999999}}""");
                Check(Respuesta(a.Procesar("comprarArticulo", solicitud)! ).GetProperty("ok").GetBoolean(), "compra falló");
                int saldo = db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id);
                Check(db.Escalar<int>("SELECT precio FROM compras WHERE usuario_id=$p0 AND articulo_id='STICKER_ORBITA';", id) == 240, "precio del cliente aceptado");
                Check(!Respuesta(b.Procesar("comprarArticulo", solicitud)! ).GetProperty("ok").GetBoolean(), "compra repetida aceptada");
                Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == saldo && db.Escalar<int>("SELECT COUNT(*) FROM compras;") == 1, "doble cobro");
                var p = Perfil(servicio, id);
                Check(p.GetProperty("poderEquipado").GetString() == "PODER_EMP" && p.GetProperty("skinEquipada").GetString() == "SKIN_ESTANDAR", "sticker ocupó otra ranura");
                Check(Acabado(p, "NAVE_CONDOR_X").GetProperty("sticker").GetString() == "STICKER_NINGUNO", "compra aplicó sin confirmar");
            })),
            ("cosméticos gratuitos no conceden el logro de primera compra", () => ConDatos((db, servicio, id, _) =>
            {
                db.Ejecutar("DELETE FROM inventario WHERE usuario_id=$p0 AND articulo_id='ESQUEMA_LISO';", id);
                Check(servicio.Comprar(id, "ESQUEMA_LISO").Ok, "adquirir esquema gratuito");
                Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == 600, "recompensa por artículo gratuito");
                Check(db.Escalar<int>("SELECT COUNT(*) FROM logros WHERE usuario_id=$p0 AND logro_id='LOGRO_PRIMERA_COMPRA';", id) == 0, "logro sin gasto");
                Check(servicio.Comprar(id, "ESQUEMA_VECTOR").Ok, "comprar esquema de pago");
                Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == 530, "primera compra no premia exactamente una vez");
                Check(servicio.Comprar(id, "STICKER_RAYO").Ok, "segunda compra");
                Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == 370, "logro de compra duplicado");
            })),
            ("personalización valida propiedad y los snapshots no conceden acabados", () => ConDatos((db, servicio, id, _) =>
            {
                Check(!servicio.GuardarPersonalizacion(id, "NAVE_B2", "ESQUEMA_LISO", "STICKER_NINGUNO", "AJENO").Ok, "avión sin comprar");
                Check(!servicio.GuardarPersonalizacion(id, "NAVE_F35", "ESQUEMA_AURORA", "STICKER_NINGUNO", "AJENO").Ok, "esquema sin comprar");
                Check(!servicio.GuardarPersonalizacion(id, "NAVE_F35", "ESQUEMA_LISO", "STICKER_INTI", "AJENO").Ok, "sticker sin comprar");
                Check(!servicio.GuardarPersonalizacion(id, "NAVE_F35", "SKIN_ESTANDAR", "PODER_EMP", "AJENO").Ok, "categorías inválidas");
                Check(servicio.GuardarPersonalizacion(id, "NAVE_F35", "ESQUEMA_LISO", "STICKER_NINGUNO", "PRISMA-01").Ok, "texto libre");
                servicio.GuardarEstado(id, Json("""{"personalizaciones":{"NAVE_F35":{"esquema":"ESQUEMA_AURORA","sticker":"STICKER_INTI","texto":"FALSO"}},"redPermitida":true}"""));
                var p = Perfil(servicio, id);
                Check(Acabado(p, "NAVE_F35").GetProperty("texto").GetString() == "PRISMA-01", "snapshot sobrescribió acabado");
                Check(p.GetProperty("redPermitida").GetBoolean(), "preferencias válidas perdidas");
                Check(db.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;", id) == 600, "personalizar texto cobró monedas");
            })),
            ("esquema, sticker y texto propios persisten por avión y al recuperar loadout", () => ConDatos((db, servicio, id, ruta) =>
            {
                Check(servicio.Comprar(id, "ESQUEMA_VECTOR").Ok && servicio.Comprar(id, "STICKER_CONDOR").Ok && servicio.Comprar(id, "SKIN_GLACIAR").Ok, "compras de acabado");
                Check(servicio.GuardarPersonalizacion(id, "NAVE_CONDOR_X", "ESQUEMA_VECTOR", "STICKER_CONDOR", "Co\u0301ndor\n ALFA").Ok, "guardar acabado");
                Check(servicio.GuardarPersonalizacion(id, "NAVE_F35", "ESQUEMA_LISO", "STICKER_NINGUNO", "PRISMA_02").Ok, "guardar segundo avión");
                Check(servicio.GuardarLoadout(id, 1, "Escuadrón", "NAVE_CONDOR_X", "SKIN_GLACIAR", "PODER_EMP").Ok, "guardar equipo");
                servicio.GuardarEstado(id, Json("""{"aeronaveEquipada":"NAVE_F35","skinEquipada":"SKIN_ESTANDAR"}"""));
                Check(servicio.EquiparLoadout(id, 1).Ok, "recuperar equipo");
                using var otra = new BaseDatosJuego(ruta);
                var p = Perfil(new ServicioJugadores(otra), id);
                var condor = Acabado(p, "NAVE_CONDOR_X");
                Check(condor.GetProperty("texto").GetString() == "Cóndor ALFA" && condor.GetProperty("esquema").GetString() == "ESQUEMA_VECTOR" && condor.GetProperty("sticker").GetString() == "STICKER_CONDOR", "acabado perdió datos");
                Check(Acabado(p, "NAVE_F35").GetProperty("texto").GetString() == "PRISMA_02", "un avión sobrescribió al otro");
                Check(p.GetProperty("skinEquipada").GetString() == "SKIN_GLACIAR", "loadout perdió pintura");
            })),
            ("texto de fuselaje normaliza Unicode y no admite marcado ni controles", () =>
            {
                Check(ServicioJugadores.LimpiarTextoFuselaje("  Ｃo\u0301ndor\t１２  ") == "Cóndor 12", "NFKC o espacios");
                Check(ServicioJugadores.LimpiarTextoFuselaje("Cóndor 🚀 <script>") == "Cóndor script", "espacios tras quitar símbolos");
                Check(ServicioJugadores.LimpiarTextoFuselaje("A\ufeffB\u0085C") == "A BC", "paridad de espacios con JavaScript");
                Check(ServicioJugadores.LimpiarTextoFuselaje("<b>ALFA</b>\u202e\0😈") == "bALFAb", "marcado/control no retirado");
                Check(ServicioJugadores.LimpiarTextoFuselaje("01234567890123456 ABC") == "01234567890123456", "espacio final tras truncar");
                string suplemento = string.Concat(Enumerable.Repeat("𐐀", 20));
                string limpio = ServicioJugadores.LimpiarTextoFuselaje(suplemento);
                Check(limpio.EnumerateRunes().Count() == 18 && limpio.Length == 36, "pares Unicode cortados");
                Check(ServicioJugadores.LimpiarTextoFuselaje("A\ud800B") == "AB", "UTF-16 incompleto");
            }),
            ("registro de invitado y cambio de sesión conservan y aíslan personalizaciones", () =>
            {
                string ruta = Ruta();
                try
                {
                    using var c = new ControladorDatosJuego(ruta, ruta + ".token-a");
                    c.Procesar("iniciarInvitado", Json("{}"));
                    long invitado = c.UsuarioActivo!.Value;
                    Check(Respuesta(c.Procesar("guardarPersonalizacion", Json("""{"nave":"NAVE_F35","esquema":"ESQUEMA_LISO","sticker":"STICKER_NINGUNO","texto":"MI PRISMA"}"""))!).GetProperty("ok").GetBoolean(), "acción nativa no manejada");
                    var registro = c.Procesar("registrarCuenta", Json("""{"usuario":"nuevo","contrasena":"clave123","nombrePiloto":"PILOTO NUEVO"}"""))!;
                    Check(c.UsuarioActivo == invitado, "registro no convirtió invitado");
                    var salida = RespuestaConPerfil(registro);
                    Check(Acabado(salida.GetProperty("perfil"), "NAVE_F35").GetProperty("texto").GetString() == "MI PRISMA", "registro perdió acabado");
                    c.Procesar("cerrarSesion", Json("{}"));
                    Check(c.UsuarioActivo != invitado, "sesiones no separadas");
                    salida = RespuestaConPerfil(c.Procesar("solicitarEstadoInicial", Json("{}"))!);
                    Check(Acabado(salida.GetProperty("perfil"), "NAVE_F35").GetProperty("texto").GetString() == "", "otro invitado heredó texto");
                    salida = RespuestaConPerfil(c.Procesar("iniciarSesion", Json("""{"usuario":"nuevo","contrasena":"clave123"}"""))!);
                    Check(Acabado(salida.GetProperty("perfil"), "NAVE_F35").GetProperty("texto").GetString() == "MI PRISMA", "sesión no restauró acabado");
                }
                finally { Limpiar(ruta); }
            }),
            ("importación inicial conserva acabados válidos y un fallo de escritura los revierte", () =>
            {
                string ruta = Ruta();
                try
                {
                    using var db = new BaseDatosJuego(ruta); var servicio = new ServicioJugadores(db);
                    var legado = Json("""{"comprados":["ESQUEMA_VECTOR","STICKER_RAYO"],"personalizaciones":{"NAVE_F35":{"esquema":"ESQUEMA_VECTOR","sticker":"STICKER_RAYO","texto":"LEGADO"},"NAVE_B2":{"texto":"NO PROPIO"}}}""");
                    long id = servicio.ObtenerOCrearInvitado(legado);
                    var p = Perfil(servicio, id);
                    Check(Acabado(p, "NAVE_F35").GetProperty("texto").GetString() == "LEGADO" && !p.GetProperty("personalizaciones").TryGetProperty("NAVE_B2", out _), "legado no validado");
                    db.Ejecutar("CREATE TRIGGER fallo_acabado BEFORE UPDATE OF extras_json ON perfiles BEGIN SELECT RAISE(ABORT,'fallo simulado'); END;");
                    bool fallo = false;
                    try { servicio.GuardarPersonalizacion(id, "NAVE_F35", "ESQUEMA_VECTOR", "STICKER_RAYO", "CAMBIO"); } catch { fallo = true; }
                    Check(fallo && Acabado(Perfil(servicio, id), "NAVE_F35").GetProperty("texto").GetString() == "LEGADO", "escritura parcial persistió");
                }
                finally { Limpiar(ruta); }
            })
        };
        foreach (var prueba in pruebas) { prueba.Ejecutar(); Console.WriteLine("PASS " + prueba.Nombre); }
        return pruebas.Length;
    }

    private static JsonElement Perfil(ServicioJugadores s, long id) => JsonSerializer.SerializeToElement(s.ObtenerPerfil(id));
    private static JsonElement Acabado(JsonElement perfil, string nave) => perfil.GetProperty("personalizaciones").GetProperty(nave);
    private static JsonElement Json(string texto) { using var doc = JsonDocument.Parse(texto); return doc.RootElement.Clone(); }
    private static JsonElement Respuesta(List<object> salida) => JsonSerializer.SerializeToElement(salida[0]);
    private static JsonElement RespuestaConPerfil(List<object> salida) => salida.Select(v => JsonSerializer.SerializeToElement(v)).First(v => v.TryGetProperty("perfil", out _));
    private static void Check(bool condicion, string mensaje) { if (!condicion) throw new Exception(mensaje); }
    private static string Ruta() => Path.Combine(Path.GetTempPath(), "condor-cosmeticos-" + Guid.NewGuid() + ".db");
    private static void Limpiar(string ruta)
    {
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        foreach (string sufijo in new[] { "", "-wal", "-shm", ".token-a", ".token-b" }) if (File.Exists(ruta + sufijo)) File.Delete(ruta + sufijo);
    }
    private static void ConDatos(Action<BaseDatosJuego, ServicioJugadores, long, string> prueba)
    {
        string ruta = Ruta();
        try { using var db = new BaseDatosJuego(ruta); var servicio = new ServicioJugadores(db); long id = servicio.Registrar("prueba", "clave123", "PILOTO").UsuarioId; prueba(db, servicio, id, ruta); }
        finally { Limpiar(ruta); }
    }
}
