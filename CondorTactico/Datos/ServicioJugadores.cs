// ==============================================================================
// CÓNDOR TÁCTICO 3D - CUENTAS, PROGRESO, COMPRAS E HISTORIAL (LÓGICA DE NEGOCIO)
//
// Reparto de responsabilidades con interfaz.js:
//   · El servidor (C#) es dueño de: cuentas y contraseñas, inventario, mejoras
//     por avión, compras (valida precio y saldo en una transacción), MMR, horas de
//     vuelo e historial de partidas.
//   · La interfaz calcula las recompensas de cada partida (monedas, XP, estrellas,
//     logros) y las envía con "guardarEstado"; aquí se validan y se guardan.
// ==============================================================================

using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace CondorTactico.Datos
{
    public sealed record ResultadoOperacion(bool Ok, string Mensaje, string Campo = "", long UsuarioId = 0)
    {
        public static ResultadoOperacion Error(string mensaje, string campo = "") => new(false, mensaje, campo);
    }

    public sealed class ServicioJugadores
    {
        private const int IteracionesPbkdf2 = 120_000;
        private static readonly Regex PatronUsuario = new(@"^[A-Za-z0-9_.\-]{3,20}$", RegexOptions.Compiled);

        private readonly BaseDatosJuego _bd;

        public ServicioJugadores(BaseDatosJuego bd) { _bd = bd; }

        // ======================================================================
        // CUENTAS
        // ======================================================================
        public static string LimpiarNombrePiloto(string? nombre)
        {
            string n = Regex.Replace((nombre ?? "").Replace('|', ' ').Replace('\n', ' ').Replace('\r', ' '), @"\s+", " ").Trim();
            return n.Length > 16 ? n.Substring(0, 16).Trim() : n;
        }

        public int CantidadCuentas() => (int)_bd.Escalar<long>("SELECT COUNT(*) FROM usuarios;");

        public ResultadoOperacion Registrar(string? usuario, string? contrasena, string? nombrePiloto, JsonElement? legado = null)
        {
            usuario = (usuario ?? "").Trim();
            contrasena ??= "";
            string piloto = LimpiarNombrePiloto(nombrePiloto);

            if (!PatronUsuario.IsMatch(usuario))
                return ResultadoOperacion.Error("El usuario debe tener de 3 a 20 caracteres: letras, números, punto, guion o guion bajo.", "usuario");
            if (contrasena.Length < 6)
                return ResultadoOperacion.Error("La contraseña debe tener al menos 6 caracteres.", "contrasena");
            if (contrasena.Length > 64)
                return ResultadoOperacion.Error("La contraseña es demasiado larga (máximo 64 caracteres).", "contrasena");
            if (piloto.Length < 3)
                return ResultadoOperacion.Error("El nombre de piloto debe tener entre 3 y 16 caracteres.", "piloto");
            if (_bd.Escalar<long>("SELECT COUNT(*) FROM usuarios WHERE usuario = $p0;", usuario) > 0)
                return ResultadoOperacion.Error("Ese usuario ya existe en este equipo. Elige otro o inicia sesión.", "usuario");
            if (NombrePilotoOcupado(piloto, 0))
                return ResultadoOperacion.Error("Ese nombre de piloto ya está en uso. Elige otro.", "piloto");

            // El progreso guardado antes de las cuentas se traspasa solo a la primera cuenta del equipo
            bool importar = legado.HasValue && legado.Value.ValueKind == JsonValueKind.Object && CantidadCuentas() == 0;

            byte[] sal = RandomNumberGenerator.GetBytes(16);
            byte[] hash = DerivarClave(contrasena, sal, IteracionesPbkdf2);
            long id = 0;
            _bd.Transaccion(() =>
            {
                _bd.Ejecutar("INSERT INTO usuarios (usuario, nombre_piloto, hash_contrasena, sal, iteraciones, creado_en, ultimo_acceso) VALUES ($p0, $p1, $p2, $p3, $p4, $p5, $p5);",
                    usuario, piloto, hash, sal, IteracionesPbkdf2, BaseDatosJuego.Ahora());
                id = _bd.Escalar<long>("SELECT last_insert_rowid();");
                _bd.Ejecutar("INSERT INTO perfiles (usuario_id, monedas) VALUES ($p0, $p1);", id, CatalogoJuego.MonedasIniciales);
                foreach (string art in CatalogoJuego.InventarioInicial) AnadirInventario(id, art);
                if (importar) ImportarProgresoAntiguo(id, legado!.Value);
            });
            return new ResultadoOperacion(true, importar ? "Cuenta creada. Se traspasó el progreso que tenías guardado en este equipo." : "Cuenta creada. ¡Bienvenido, " + piloto + "!", "", id);
        }

        public ResultadoOperacion IniciarSesion(string? usuario, string? contrasena)
        {
            usuario = (usuario ?? "").Trim();
            var fila = _bd.ConsultarUno("SELECT id, hash_contrasena, sal, iteraciones FROM usuarios WHERE usuario = $p0;",
                r => new { Id = r.GetInt64(0), Hash = (byte[])r.GetValue(1), Sal = (byte[])r.GetValue(2), Iter = r.GetInt32(3) }, usuario);
            if (fila == null) return ResultadoOperacion.Error("No existe ningún piloto con ese usuario en este equipo.", "usuario");

            byte[] calculado = DerivarClave(contrasena ?? "", fila.Sal, fila.Iter);
            if (!CryptographicOperations.FixedTimeEquals(calculado, fila.Hash))
                return ResultadoOperacion.Error("Contraseña incorrecta.", "contrasena");

            _bd.Ejecutar("UPDATE usuarios SET ultimo_acceso = $p0 WHERE id = $p1;", BaseDatosJuego.Ahora(), fila.Id);
            return new ResultadoOperacion(true, "Sesión iniciada", "", fila.Id);
        }

        public ResultadoOperacion CambiarContrasena(long id, string? actual, string? nueva)
        {
            string usuario = _bd.Escalar<string>("SELECT usuario FROM usuarios WHERE id = $p0;", id) ?? "";
            var verif = IniciarSesion(usuario, actual);
            if (!verif.Ok) return ResultadoOperacion.Error("La contraseña actual no es correcta.", "actual");
            nueva ??= "";
            if (nueva.Length < 6 || nueva.Length > 64) return ResultadoOperacion.Error("La nueva contraseña debe tener entre 6 y 64 caracteres.", "nueva");
            byte[] sal = RandomNumberGenerator.GetBytes(16);
            _bd.Transaccion(() =>
            {
                _bd.Ejecutar("UPDATE usuarios SET hash_contrasena = $p0, sal = $p1, iteraciones = $p2 WHERE id = $p3;", DerivarClave(nueva, sal, IteracionesPbkdf2), sal, IteracionesPbkdf2, id);
                _bd.Ejecutar("DELETE FROM sesiones WHERE usuario_id = $p0;", id); // cierra las sesiones recordadas
            });
            return new ResultadoOperacion(true, "Contraseña actualizada", "", id);
        }

        private static byte[] DerivarClave(string contrasena, byte[] sal, int iteraciones) =>
            Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(contrasena), sal, iteraciones, HashAlgorithmName.SHA256, 32);

        // ---------------------------------------------------- Sesión recordada
        public string CrearTokenSesion(long id)
        {
            string token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
            _bd.Ejecutar("INSERT INTO sesiones (token_hash, usuario_id, creada_en) VALUES ($p0, $p1, $p2);", HashToken(token), id, BaseDatosJuego.Ahora());
            return token;
        }

        public long? ValidarTokenSesion(string? token)
        {
            if (string.IsNullOrWhiteSpace(token)) return null;
            long id = _bd.Escalar<long>("SELECT usuario_id FROM sesiones WHERE token_hash = $p0;", HashToken(token.Trim()));
            if (id <= 0) return null;
            _bd.Ejecutar("UPDATE usuarios SET ultimo_acceso = $p0 WHERE id = $p1;", BaseDatosJuego.Ahora(), id);
            return id;
        }

        public void EliminarTokenSesion(string? token)
        {
            if (!string.IsNullOrWhiteSpace(token)) _bd.Ejecutar("DELETE FROM sesiones WHERE token_hash = $p0;", HashToken(token.Trim()));
        }

        private static string HashToken(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

        public List<object> ListarCuentas() => _bd.Consultar(
            "SELECT u.usuario, u.nombre_piloto, COALESCE(u.ultimo_acceso, u.creado_en), p.mmr, p.partidas_clasificatorias FROM usuarios u JOIN perfiles p ON p.usuario_id = u.id ORDER BY COALESCE(u.ultimo_acceso, u.creado_en) DESC LIMIT 12;",
            r => (object)new { usuario = r.GetString(0), nombrePiloto = r.GetString(1), ultimoAcceso = r.GetString(2), rango = SistemaRango.DescribirRango(r.GetInt32(3), r.GetInt32(4)) });

        // SQLite solo ignora mayúsculas en letras sin tilde (NOCASE): "HALCÓN" y "Halcón" se comparan aquí
        private bool NombrePilotoOcupado(string piloto, long excluirId) =>
            _bd.Consultar("SELECT nombre_piloto FROM usuarios WHERE id <> $p0;", r => r.GetString(0), excluirId)
               .Any(n => string.Equals(n, piloto, StringComparison.OrdinalIgnoreCase));

        public string NombrePiloto(long id) => _bd.Escalar<string>("SELECT nombre_piloto FROM usuarios WHERE id = $p0;", id) ?? "PILOTO";

        public ResultadoOperacion CambiarNombrePiloto(long id, string? nombre)
        {
            string piloto = LimpiarNombrePiloto(nombre);
            if (piloto.Length < 3) return ResultadoOperacion.Error("El nombre debe tener entre 3 y 16 caracteres.", "piloto");
            if (NombrePilotoOcupado(piloto, id))
                return ResultadoOperacion.Error("Ese nombre de piloto ya está en uso en este equipo.", "piloto");
            _bd.Ejecutar("UPDATE usuarios SET nombre_piloto = $p0 WHERE id = $p1;", piloto, id);
            return new ResultadoOperacion(true, "Nombre actualizado", "", id);
        }

        // ======================================================================
        // PERFIL COMPLETO (lo que recibe la interfaz al iniciar sesión)
        // ======================================================================
        public Dictionary<string, object?> ObtenerPerfil(long id)
        {
            var p = _bd.ConsultarUno(@"SELECT u.usuario, u.nombre_piloto, u.creado_en, p.monedas, p.xp, p.nivel_max_campana, p.nave_equipada, p.skin_equipada, p.poder_equipado,
                    p.partidas, p.victorias, p.bajas, p.jefes, p.combo_max, p.ultimo_dia_regalo, p.racha_dias,
                    p.mmr, p.mmr_max, p.partidas_clasificatorias, p.victorias_clasificatorias, p.derribos_pvp, p.muertes_pvp, p.segundos_vuelo,
                    p.config_json, p.extras_json
                FROM usuarios u JOIN perfiles p ON p.usuario_id = u.id WHERE u.id = $p0;",
                r => new Dictionary<string, object?>
                {
                    ["usuario"] = r.GetString(0),
                    ["nombrePiloto"] = r.GetString(1),
                    ["creadoEn"] = r.GetString(2),
                    ["monedas"] = r.GetInt32(3),
                    ["xp"] = r.GetInt32(4),
                    ["nivelMaxCampana"] = r.GetInt32(5),
                    ["aeronaveEquipada"] = r.GetString(6),
                    ["skinEquipada"] = r.GetString(7),
                    ["poderEquipado"] = r.GetString(8),
                    ["partidas"] = r.GetInt32(9),
                    ["victorias"] = r.GetInt32(10),
                    ["bajas"] = r.GetInt32(11),
                    ["jefes"] = r.GetInt32(12),
                    ["comboMax"] = r.GetInt32(13),
                    ["ultimoDiaRecompensa"] = r.GetString(14),
                    ["rachaDias"] = r.GetInt32(15),
                    ["_mmr"] = r.GetInt32(16),
                    ["_mmrMax"] = r.GetInt32(17),
                    ["_pc"] = r.GetInt32(18),
                    ["_vc"] = r.GetInt32(19),
                    ["_dpvp"] = r.GetInt32(20),
                    ["_mpvp"] = r.GetInt32(21),
                    ["_seg"] = r.GetInt64(22),
                    ["_config"] = r.GetString(23),
                    ["_extras"] = r.GetString(24)
                }, id);
            if (p == null) throw new InvalidOperationException("El perfil no existe.");

            p["usuarioId"] = id;
            p["comprados"] = _bd.Consultar("SELECT articulo_id FROM inventario WHERE usuario_id = $p0 ORDER BY adquirido_en;", r => r.GetString(0), id);

            // Mejoras: por avión ({ NAVE_F35: { MEJORA_BLINDAJE: 2, ... } }) y del piloto ({ MEJORA_ECONOMIA: n })
            var filasMejoras = _bd.Consultar("SELECT nave_id, mejora_id, nivel FROM mejoras_nave WHERE usuario_id = $p0;", r => (Nave: r.GetString(0), Mejora: r.GetString(1), Nivel: r.GetInt32(2)), id);
            var porNave = new Dictionary<string, Dictionary<string, int>>();
            foreach (string nave in CatalogoJuego.IdsAeronaves())
                porNave[nave] = CatalogoJuego.MejorasPorAvion().ToDictionary(m => m.Id, _ => 0);
            var piloto = new Dictionary<string, int> { ["MEJORA_ECONOMIA"] = 0 };
            foreach (var f in filasMejoras)
            {
                if (f.Nave == CatalogoJuego.ClavePiloto) piloto[f.Mejora] = f.Nivel;
                else if (porNave.TryGetValue(f.Nave, out var dic)) dic[f.Mejora] = f.Nivel;
            }
            p["mejorasNave"] = porNave;
            p["mejoras"] = piloto;

            var estrellas = new Dictionary<string, int>();
            var puntajes = new Dictionary<string, int>();
            foreach (var f in _bd.Consultar("SELECT nivel, estrellas, mejor_puntaje FROM progreso_campana WHERE usuario_id = $p0;", r => (r.GetInt32(0), r.GetInt32(1), r.GetInt32(2)), id))
            {
                if (f.Item2 > 0) estrellas[f.Item1.ToString()] = f.Item2;
                if (f.Item3 > 0) puntajes[f.Item1.ToString()] = f.Item3;
            }
            p["estrellasNivel"] = estrellas;
            p["mejorPuntaje"] = puntajes;
            p["logros"] = _bd.Consultar("SELECT logro_id FROM logros WHERE usuario_id = $p0 ORDER BY obtenido_en;", r => r.GetString(0), id);

            p["config"] = ParsearObjeto((string)p["_config"]!);
            var extras = ParsearObjeto((string)p["_extras"]!);
            foreach (var kv in extras) if (!p.ContainsKey(kv.Key)) p[kv.Key] = kv.Value; // redPermitida, jugoMultijugador...

            p["competitivo"] = DescribirCompetitivo((int)p["_mmr"]!, (int)p["_mmrMax"]!, (int)p["_pc"]!, (int)p["_vc"]!, (int)p["_dpvp"]!, (int)p["_mpvp"]!, (long)p["_seg"]!);
            p["historial"] = Historial(id, 12);
            foreach (string clave in p.Keys.Where(k => k.StartsWith("_")).ToList()) p.Remove(clave);
            p["nombreConfirmado"] = true;
            return p;
        }

        private static object DescribirCompetitivo(int mmr, int mmrMax, int pc, int vc, int dpvp, int mpvp, long segundos) => new
        {
            mmr,
            mmrMax,
            partidasClasificatorias = pc,
            victoriasClasificatorias = vc,
            derribosPvp = dpvp,
            muertesPvp = mpvp,
            segundosVuelo = segundos,
            rango = SistemaRango.DescribirRango(mmr, pc),
            medallas = SistemaRango.Medallas(segundos, dpvp, vc, mmrMax, pc).Select(m => new { id = m.Id, tipo = m.Tipo, nombre = m.Nombre, desc = m.Descripcion, color = m.Color }).ToList(),
            proximas = SistemaRango.ProximasMedallas(segundos, dpvp, vc)
        };

        public List<object> Historial(long id, int limite) => _bd.Consultar(
            @"SELECT fecha, modalidad, mapa, nave_id, victoria, clasificatoria, posicion, jugadores, derribos, muertes, puntaje, duracion_seg, mmr_antes, mmr_despues
              FROM partidas WHERE usuario_id = $p0 ORDER BY id DESC LIMIT $p1;",
            r => (object)new
            {
                fecha = r.GetString(0),
                modalidad = r.GetString(1),
                mapa = r.GetInt32(2),
                nave = r.IsDBNull(3) ? "" : r.GetString(3),
                victoria = r.GetInt32(4) == 1,
                clasificatoria = r.GetInt32(5) == 1,
                posicion = r.IsDBNull(6) ? 0 : r.GetInt32(6),
                jugadores = r.GetInt32(7),
                derribos = r.GetInt32(8),
                muertes = r.GetInt32(9),
                puntaje = r.GetInt32(10),
                duracion = r.GetInt32(11),
                mmrDelta = r.IsDBNull(12) || r.IsDBNull(13) ? (int?)null : r.GetInt32(13) - r.GetInt32(12)
            }, id, Math.Clamp(limite, 1, 100));

        // ======================================================================
        // GUARDADO DEL ESTADO QUE CALCULA LA INTERFAZ
        // ======================================================================
        public void GuardarEstado(long id, JsonElement e)
        {
            if (e.ValueKind != JsonValueKind.Object) return;
            var inventario = new HashSet<string>(_bd.Consultar("SELECT articulo_id FROM inventario WHERE usuario_id = $p0;", r => r.GetString(0), id));
            string Equipable(string clave, string actual) { string v = Texto(e, clave, actual); return inventario.Contains(v) ? v : actual; }

            var actual = _bd.ConsultarUno("SELECT nave_equipada, skin_equipada, poder_equipado FROM perfiles WHERE usuario_id = $p0;", r => new[] { r.GetString(0), r.GetString(1), r.GetString(2) }, id);
            if (actual == null) return;

            _bd.Transaccion(() =>
            {
                _bd.Ejecutar(@"UPDATE perfiles SET monedas = $p0, xp = $p1, nivel_max_campana = $p2, nave_equipada = $p3, skin_equipada = $p4, poder_equipado = $p5,
                                partidas = $p6, victorias = $p7, bajas = $p8, jefes = $p9, combo_max = $p10, ultimo_dia_regalo = $p11, racha_dias = $p12,
                                config_json = $p13, extras_json = $p14 WHERE usuario_id = $p15;",
                    Math.Max(0, Entero(e, "monedas", 0)),
                    Math.Max(0, Entero(e, "xp", 0)),
                    Math.Clamp(Entero(e, "nivelMaxCampana", 1), 1, 10),
                    Equipable("aeronaveEquipada", actual[0]),
                    Equipable("skinEquipada", actual[1]),
                    Equipable("poderEquipado", actual[2]),
                    Math.Max(0, Entero(e, "partidas", 0)),
                    Math.Max(0, Entero(e, "victorias", 0)),
                    Math.Max(0, Entero(e, "bajas", 0)),
                    Math.Max(0, Entero(e, "jefes", 0)),
                    Math.Max(1, Entero(e, "comboMax", 1)),
                    Texto(e, "ultimoDiaRecompensa", ""),
                    Math.Max(0, Entero(e, "rachaDias", 0)),
                    e.TryGetProperty("config", out var cfg) && cfg.ValueKind == JsonValueKind.Object ? cfg.GetRawText() : "{}",
                    JsonSerializer.Serialize(new Dictionary<string, object>
                    {
                        ["redPermitida"] = Bool(e, "redPermitida"),
                        ["jugoMultijugador"] = Bool(e, "jugoMultijugador")
                    }),
                    id);

                if (e.TryGetProperty("estrellasNivel", out var est) && est.ValueKind == JsonValueKind.Object)
                {
                    foreach (var kv in est.EnumerateObject())
                    {
                        if (!int.TryParse(kv.Name, out int nivel) || nivel < 1 || nivel > 10 || kv.Value.ValueKind != JsonValueKind.Number) continue;
                        int estrellas = Math.Clamp(kv.Value.GetInt32(), 0, 3);
                        _bd.Ejecutar(@"INSERT INTO progreso_campana (usuario_id, nivel, estrellas) VALUES ($p0, $p1, $p2)
                                       ON CONFLICT(usuario_id, nivel) DO UPDATE SET estrellas = MAX(estrellas, excluded.estrellas);", id, nivel, estrellas);
                    }
                }
                if (e.TryGetProperty("logros", out var logros) && logros.ValueKind == JsonValueKind.Array)
                {
                    foreach (var l in logros.EnumerateArray())
                    {
                        string? idLogro = l.ValueKind == JsonValueKind.String ? l.GetString() : null;
                        if (!string.IsNullOrWhiteSpace(idLogro) && idLogro.Length <= 40)
                            _bd.Ejecutar("INSERT OR IGNORE INTO logros (usuario_id, logro_id, obtenido_en) VALUES ($p0, $p1, $p2);", id, idLogro, BaseDatosJuego.Ahora());
                    }
                }
            });
        }

        // ======================================================================
        // TIENDA (precio y saldo validados aquí, en una sola transacción)
        // ======================================================================
        public ResultadoOperacion Comprar(long id, string? articuloId)
        {
            var art = CatalogoJuego.Buscar(articuloId);
            if (art == null || art.Categoria == CategoriaArticulo.Mejora) return ResultadoOperacion.Error("Ese artículo no existe en la tienda.");
            if (_bd.Escalar<long>("SELECT COUNT(*) FROM inventario WHERE usuario_id = $p0 AND articulo_id = $p1;", id, art.Id) > 0)
                return ResultadoOperacion.Error("Ya tienes este artículo en tu hangar.");
            int monedas = _bd.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id = $p0;", id);
            if (monedas < art.Precio) return ResultadoOperacion.Error($"Te faltan {art.Precio - monedas} monedas.");

            string columna = art.Categoria switch
            {
                CategoriaArticulo.Aeronave => "nave_equipada",
                CategoriaArticulo.Apariencia => "skin_equipada",
                _ => "poder_equipado"
            };
            _bd.Transaccion(() =>
            {
                _bd.Ejecutar("UPDATE perfiles SET monedas = monedas - $p0 WHERE usuario_id = $p1;", art.Precio, id);
                AnadirInventario(id, art.Id);
                _bd.Ejecutar($"UPDATE perfiles SET {columna} = $p0 WHERE usuario_id = $p1;", art.Id, id);
                _bd.Ejecutar("INSERT INTO compras (usuario_id, articulo_id, nave_id, nivel_resultante, precio, fecha) VALUES ($p0, $p1, NULL, NULL, $p2, $p3);", id, art.Id, art.Precio, BaseDatosJuego.Ahora());
            });
            return new ResultadoOperacion(true, "Comprado y equipado", "", id);
        }

        public ResultadoOperacion ComprarMejora(long id, string? mejoraId, string? naveId)
        {
            var mejora = CatalogoJuego.Buscar(mejoraId);
            if (mejora == null || mejora.Categoria != CategoriaArticulo.Mejora) return ResultadoOperacion.Error("Esa mejora no existe.");
            string clave;
            if (mejora.PorAvion)
            {
                if (!CatalogoJuego.EsAeronave(naveId)) return ResultadoOperacion.Error("Elige el avión que quieres mejorar.");
                if (_bd.Escalar<long>("SELECT COUNT(*) FROM inventario WHERE usuario_id = $p0 AND articulo_id = $p1;", id, naveId) == 0)
                    return ResultadoOperacion.Error("Primero tienes que comprar ese avión.");
                clave = naveId!;
            }
            else clave = CatalogoJuego.ClavePiloto;

            int nivel = _bd.Escalar<int>("SELECT nivel FROM mejoras_nave WHERE usuario_id = $p0 AND nave_id = $p1 AND mejora_id = $p2;", id, clave, mejora.Id);
            if (nivel >= mejora.NivelMaximo) return ResultadoOperacion.Error("Esta mejora ya está al nivel máximo.");
            int precio = CatalogoJuego.PrecioMejora(mejora, nivel);
            int monedas = _bd.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id = $p0;", id);
            if (monedas < precio) return ResultadoOperacion.Error($"Te faltan {precio - monedas} monedas.");

            _bd.Transaccion(() =>
            {
                _bd.Ejecutar("UPDATE perfiles SET monedas = monedas - $p0 WHERE usuario_id = $p1;", precio, id);
                _bd.Ejecutar(@"INSERT INTO mejoras_nave (usuario_id, nave_id, mejora_id, nivel) VALUES ($p0, $p1, $p2, 1)
                               ON CONFLICT(usuario_id, nave_id, mejora_id) DO UPDATE SET nivel = nivel + 1;", id, clave, mejora.Id);
                _bd.Ejecutar("INSERT INTO compras (usuario_id, articulo_id, nave_id, nivel_resultante, precio, fecha) VALUES ($p0, $p1, $p2, $p3, $p4, $p5);",
                    id, mejora.Id, clave, nivel + 1, precio, BaseDatosJuego.Ahora());
            });
            return new ResultadoOperacion(true, $"Nivel {nivel + 1}", "", id);
        }

        private void AnadirInventario(long id, string articulo) =>
            _bd.Ejecutar("INSERT OR IGNORE INTO inventario (usuario_id, articulo_id, adquirido_en) VALUES ($p0, $p1, $p2);", id, articulo, BaseDatosJuego.Ahora());

        // ======================================================================
        // RESULTADO DE UNA PARTIDA: historial, horas de vuelo y MMR
        // ======================================================================
        public object RegistrarPartida(long id, JsonElement res)
        {
            var antes = _bd.ConsultarUno("SELECT mmr, mmr_max, partidas_clasificatorias, victorias_clasificatorias, derribos_pvp, muertes_pvp, segundos_vuelo FROM perfiles WHERE usuario_id = $p0;",
                r => new int[] { r.GetInt32(0), r.GetInt32(1), r.GetInt32(2), r.GetInt32(3), r.GetInt32(4), r.GetInt32(5), (int)Math.Min(int.MaxValue, r.GetInt64(6)) }, id)
                ?? throw new InvalidOperationException("El perfil no existe.");
            var medallasAntes = SistemaRango.Medallas(antes[6], antes[4], antes[3], antes[1], antes[2]).Select(m => m.Id).ToHashSet();

            string modalidad = Texto(res, "modalidad", "CampanaCasual");
            bool victoria = Bool(res, "victoria");
            int duracion = Math.Clamp(Entero(res, "tiempoMisionSegundos", 0), 0, 4 * 3600);
            int derribosPvp = 0, muertesPvp = 0, posicion = 0, jugadores = 1;
            bool clasificatoria = false;
            double resultado = victoria ? 1 : 0;
            int delta = 0;

            if (InfoModalidad.EsCompetitivo(modalidad) && res.TryGetProperty("competitivo", out var comp) && comp.ValueKind == JsonValueKind.Object)
            {
                clasificatoria = Bool(comp, "clasificatoria");
                derribosPvp = Math.Clamp(Entero(comp, "derribos", 0), 0, 500);
                muertesPvp = Math.Clamp(Entero(comp, "muertes", 0), 0, 500);
                if (comp.TryGetProperty("empate", out var emp) && emp.ValueKind == JsonValueKind.True) resultado = 0.5;
                var aliados = ListaEnteros(comp, "aliados");
                var rivales = ListaEnteros(comp, "rivales");
                posicion = Math.Max(0, Entero(comp, "posicion", 0));
                jugadores = 1 + aliados.Count + rivales.Count;

                if (clasificatoria)
                {
                    if (modalidad == nameof(ModalidadPartida.Multijugador_Deathmatch) && comp.TryGetProperty("tabla", out var tabla) && tabla.ValueKind == JsonValueKind.Array)
                    {
                        var rivalesFfa = new List<RivalPartida>();
                        foreach (var t in tabla.EnumerateArray())
                            rivalesFfa.Add(new RivalPartida(Math.Clamp(Entero(t, "mmr", SistemaRango.MmrInicial), 0, 5000), Math.Max(1, Entero(t, "posicion", 1))));
                        jugadores = 1 + rivalesFfa.Count;
                        delta = SistemaRango.DeltaTodosContraTodos(antes[0], Math.Max(1, posicion), rivalesFfa, antes[2]);
                    }
                    else
                    {
                        delta = SistemaRango.DeltaEquipos(antes[0], aliados, rivales, resultado, antes[2]);
                    }
                }
            }

            int mmrDespues = Math.Max(0, antes[0] + delta);
            int monedas = Entero(res, "monedasGanadas", 0);
            int xp = Entero(res, "xpGanada", 0);

            _bd.Transaccion(() =>
            {
                _bd.Ejecutar(@"INSERT INTO partidas (usuario_id, fecha, modalidad, mapa, nave_id, victoria, clasificatoria, posicion, jugadores, derribos, muertes, disparos, impactos, puntaje, duracion_seg, monedas, xp, mmr_antes, mmr_despues)
                               VALUES ($p0, $p1, $p2, $p3, $p4, $p5, $p6, $p7, $p8, $p9, $p10, $p11, $p12, $p13, $p14, $p15, $p16, $p17, $p18);",
                    id, BaseDatosJuego.Ahora(), modalidad, Math.Clamp(Entero(res, "nivelCampana", 1), 1, 10), Texto(res, "nave", ""),
                    victoria ? 1 : 0, clasificatoria ? 1 : 0, posicion > 0 ? (object)posicion : null, jugadores,
                    Math.Max(0, Entero(res, "bajas", 0)), muertesPvp, Math.Max(0, Entero(res, "disparos", 0)), Math.Max(0, Entero(res, "impactos", 0)),
                    Math.Max(0, Entero(res, "puntaje", 0)), duracion, Math.Max(0, monedas), Math.Max(0, xp),
                    clasificatoria ? (object)antes[0] : null, clasificatoria ? (object)mmrDespues : null);

                _bd.Ejecutar(@"UPDATE perfiles SET segundos_vuelo = segundos_vuelo + $p0, derribos_pvp = derribos_pvp + $p1, muertes_pvp = muertes_pvp + $p2,
                                mmr = $p3, mmr_max = MAX(mmr_max, $p3),
                                partidas_clasificatorias = partidas_clasificatorias + $p4,
                                victorias_clasificatorias = victorias_clasificatorias + $p5
                               WHERE usuario_id = $p6;",
                    duracion, derribosPvp, muertesPvp, mmrDespues, clasificatoria ? 1 : 0, clasificatoria && victoria ? 1 : 0, id);

                if (Texto(res, "modalidad", "") == "CampanaCasual")
                {
                    int nivel = Math.Clamp(Entero(res, "nivelCampana", 1), 1, 10);
                    _bd.Ejecutar(@"INSERT INTO progreso_campana (usuario_id, nivel, mejor_puntaje) VALUES ($p0, $p1, $p2)
                                   ON CONFLICT(usuario_id, nivel) DO UPDATE SET mejor_puntaje = MAX(mejor_puntaje, excluded.mejor_puntaje);", id, nivel, Math.Max(0, Entero(res, "puntaje", 0)));
                }
            });

            var desp = _bd.ConsultarUno("SELECT mmr, mmr_max, partidas_clasificatorias, victorias_clasificatorias, derribos_pvp, muertes_pvp, segundos_vuelo FROM perfiles WHERE usuario_id = $p0;",
                r => new long[] { r.GetInt32(0), r.GetInt32(1), r.GetInt32(2), r.GetInt32(3), r.GetInt32(4), r.GetInt32(5), r.GetInt64(6) }, id)!;
            var medallas = SistemaRango.Medallas(desp[6], (int)desp[4], (int)desp[3], (int)desp[1], (int)desp[2]);
            return new
            {
                clasificatoria,
                mmrAntes = antes[0],
                mmrDespues,
                delta,
                rangoAntes = SistemaRango.DescribirRango(antes[0], antes[2]),
                rangoDespues = SistemaRango.DescribirRango(mmrDespues, (int)desp[2]),
                nuevasMedallas = medallas.Where(m => !medallasAntes.Contains(m.Id)).Select(m => new { id = m.Id, nombre = m.Nombre, desc = m.Descripcion, color = m.Color }).ToList(),
                competitivo = DescribirCompetitivo((int)desp[0], (int)desp[1], (int)desp[2], (int)desp[3], (int)desp[4], (int)desp[5], desp[6]),
                historial = Historial(id, 12)
            };
        }

        // ======================================================================
        // TRASPASO DEL PROGRESO ANTERIOR A LAS CUENTAS (localStorage de la v5.1)
        // ======================================================================
        private void ImportarProgresoAntiguo(long id, JsonElement e)
        {
            var validos = new HashSet<string>(CatalogoJuego.Articulos.Where(a => a.Categoria != CategoriaArticulo.Mejora).Select(a => a.Id));
            if (e.TryGetProperty("comprados", out var comp) && comp.ValueKind == JsonValueKind.Array)
                foreach (var c in comp.EnumerateArray())
                    if (c.ValueKind == JsonValueKind.String && validos.Contains(c.GetString()!)) AnadirInventario(id, c.GetString()!);

            GuardarEstado(id, e);

            // Antes las mejoras eran globales: se asignan al avión que estaba equipado
            string nave = Texto(e, "aeronaveEquipada", CatalogoJuego.NaveInicial);
            if (!CatalogoJuego.EsAeronave(nave)) nave = CatalogoJuego.NaveInicial;
            if (e.TryGetProperty("mejoras", out var mej) && mej.ValueKind == JsonValueKind.Object)
            {
                foreach (var kv in mej.EnumerateObject())
                {
                    var m = CatalogoJuego.Buscar(kv.Name);
                    if (m == null || m.Categoria != CategoriaArticulo.Mejora || kv.Value.ValueKind != JsonValueKind.Number) continue;
                    int nivel = Math.Clamp(kv.Value.GetInt32(), 0, m.NivelMaximo);
                    if (nivel <= 0) continue;
                    _bd.Ejecutar("INSERT OR REPLACE INTO mejoras_nave (usuario_id, nave_id, mejora_id, nivel) VALUES ($p0, $p1, $p2, $p3);",
                        id, m.PorAvion ? nave : CatalogoJuego.ClavePiloto, m.Id, nivel);
                }
            }
            // Formato v5.2 (por si se exporta de otra instalación)
            if (e.TryGetProperty("mejorasNave", out var mn) && mn.ValueKind == JsonValueKind.Object)
            {
                foreach (var porNave in mn.EnumerateObject())
                {
                    if (!CatalogoJuego.EsAeronave(porNave.Name) || porNave.Value.ValueKind != JsonValueKind.Object) continue;
                    foreach (var kv in porNave.Value.EnumerateObject())
                    {
                        var m = CatalogoJuego.Buscar(kv.Name);
                        if (m == null || !m.PorAvion || kv.Value.ValueKind != JsonValueKind.Number) continue;
                        int nivel = Math.Clamp(kv.Value.GetInt32(), 0, m.NivelMaximo);
                        if (nivel > 0) _bd.Ejecutar("INSERT OR REPLACE INTO mejoras_nave (usuario_id, nave_id, mejora_id, nivel) VALUES ($p0, $p1, $p2, $p3);", id, porNave.Name, m.Id, nivel);
                    }
                }
            }
        }

        // ------------------------------------------------------------------ JSON
        private static Dictionary<string, object?> ParsearObjeto(string json)
        {
            var dic = new Dictionary<string, object?>();
            try
            {
                using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(json) ? "{}" : json);
                foreach (var p in doc.RootElement.EnumerateObject()) dic[p.Name] = p.Value.Clone();
            }
            catch { }
            return dic;
        }

        public static int Entero(JsonElement e, string clave, int porDefecto)
        {
            if (e.ValueKind != JsonValueKind.Object || !e.TryGetProperty(clave, out var v)) return porDefecto;
            if (v.ValueKind == JsonValueKind.Number)
            {
                if (v.TryGetInt32(out int i)) return i;
                if (v.TryGetDouble(out double d)) return (int)Math.Clamp(Math.Round(d), int.MinValue, int.MaxValue);
            }
            if (v.ValueKind == JsonValueKind.String && int.TryParse(v.GetString(), out int s)) return s;
            return porDefecto;
        }

        public static string Texto(JsonElement e, string clave, string porDefecto) =>
            e.ValueKind == JsonValueKind.Object && e.TryGetProperty(clave, out var v) && v.ValueKind == JsonValueKind.String ? (v.GetString() ?? porDefecto) : porDefecto;

        public static bool Bool(JsonElement e, string clave) =>
            e.ValueKind == JsonValueKind.Object && e.TryGetProperty(clave, out var v) && v.ValueKind == JsonValueKind.True;

        private static List<int> ListaEnteros(JsonElement e, string clave)
        {
            var lista = new List<int>();
            if (e.TryGetProperty(clave, out var arr) && arr.ValueKind == JsonValueKind.Array)
                foreach (var x in arr.EnumerateArray())
                    if (x.ValueKind == JsonValueKind.Number && x.TryGetInt32(out int n)) lista.Add(Math.Clamp(n, 0, 5000));
            return lista.Take(8).ToList();
        }
    }
}
