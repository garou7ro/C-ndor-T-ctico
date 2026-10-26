using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Json;

namespace CondorTactico.Datos
{
    public sealed partial class ServicioJugadores
    {
        private static readonly JsonSerializerOptions JsonJugabilidad = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, PropertyNameCaseInsensitive = true };
        private static readonly (string Id, string Nombre, string Desc, int Meta, int Premio)[] Contratos =
        {
            ("CONTRATO_EXPLORADOR", "Rutas del altiplano", "Gana en tres mapas de campaña diferentes.", 3, 400),
            ("CONTRATO_PRECISION", "Disparo consciente", "Termina dos partidas con al menos diez disparos y un 35 % de precisión.", 2, 300),
            ("CONTRATO_SUMINISTROS", "Auxilio aéreo", "Recoge cinco suministros durante tus partidas.", 5, 250)
        };
        private static readonly (string Id, string Nombre, string Desc)[] DesafiosMaestria =
        {
            ("VUELO", "Conocer las alas", "Vuela al menos sesenta segundos en una partida."),
            ("PRECISION", "Control de tiro", "Termina con un 35 % de precisión y al menos diez disparos."),
            ("VICTORIA", "Misión cumplida", "Gana una partida con esta aeronave."),
            ("EVASION", "Reflejos del cóndor", "Evita una amenaza con un tonel evasivo."),
            ("PODER", "Momento decisivo", "Utiliza un superpoder durante una partida.")
        };

        public bool EsInvitado(long id) => _bd.Escalar<int>("SELECT invitado FROM usuarios WHERE id=$p0;", id) == 1;

        public long ObtenerOCrearInvitado(JsonElement? legado = null) => EnTransaccion(() =>
        {
            long existente = _bd.Escalar<long>("SELECT id FROM usuarios WHERE invitado=1;");
            string NuevoNombre()
            {
                string candidato;
                do { candidato = "Cóndor-" + Convert.ToHexString(RandomNumberGenerator.GetBytes(4)); }
                while (NombrePilotoOcupado(candidato, 0));
                return candidato;
            }
            if (existente > 0)
            {
                // Sustituir solo el nombre predeterminado antiguo; respetar los nombres elegidos.
                if (NombrePiloto(existente) == "Cóndor invitado")
                    _bd.Ejecutar("UPDATE usuarios SET nombre_piloto=$p0 WHERE id=$p1;", NuevoNombre(), existente);
                return existente;
            }
            string piloto = NuevoNombre();
            // El invitado no tiene contraseña ni credenciales; no admite iniciar sesión.
            _bd.Ejecutar(@"INSERT INTO usuarios(usuario,nombre_piloto,hash_contrasena,sal,iteraciones,creado_en,invitado)
                VALUES($p0,$p1,$p2,$p3,0,$p4,1);", "@invitado-" + Guid.NewGuid().ToString("N"), piloto, Array.Empty<byte>(), Array.Empty<byte>(), BaseDatosJuego.Ahora());
            long id = _bd.Escalar<long>("SELECT last_insert_rowid();");
            _bd.Ejecutar("INSERT INTO perfiles(usuario_id,monedas) VALUES($p0,$p1);", id, CatalogoJuego.MonedasIniciales);
            foreach (string art in CatalogoJuego.InventarioInicial) AnadirInventario(id, art);
            if (CantidadCuentas() == 0 && legado.HasValue && legado.Value.ValueKind == JsonValueKind.Object) ImportarProgresoAntiguo(id, legado.Value);
            return id;
        });

        private void AnadirJugabilidadPerfil(long id, Dictionary<string, object?> perfil)
        {
            bool invitado = EsInvitado(id);
            perfil["invitado"] = invitado;
            if (invitado) perfil["usuario"] = "";
            perfil["prologoCompletado"] = _bd.Escalar<int>("SELECT prologo_completado FROM datos_jugabilidad WHERE usuario_id=$p0;", id) == 1;
            var maestria = new Dictionary<string, object>();
            foreach (string nave in CatalogoJuego.IdsAeronaves())
            {
                var obtenidos = LeerLista(_bd.Escalar<string>("SELECT desafios_json FROM maestria_avion WHERE usuario_id=$p0 AND nave_id=$p1;", id, nave));
                string skin = "SKIN_MAESTRIA_" + nave[5..];
                maestria[nave] = new
                {
                    nivel = obtenidos.Count,
                    xp = obtenidos.Count,
                    xpSiguiente = obtenidos.Count < 3 ? 3 : 5,
                    desafios = DesafiosMaestria.Select(d => new { id = d.Id, nombre = d.Nombre, desc = d.Desc, completo = obtenidos.Contains(d.Id) }).ToArray(),
                    cosmetico = skin,
                    desbloqueado = obtenidos.Count >= 3
                };
            }
            perfil["maestria"] = maestria;
            perfil["contratos"] = Contratos.Select(c =>
            {
                var fila = _bd.ConsultarUno("SELECT progreso,completo,elegido FROM contratos_juego WHERE usuario_id=$p0 AND contrato_id=$p1;",
                    r => new[] { r.GetInt32(0), r.GetInt32(1), r.GetInt32(2) }, id, c.Id) ?? new int[3];
                return new { id = c.Id, nombre = c.Nombre, desc = c.Desc, premio = c.Premio, progreso = fila[0], meta = c.Meta, completo = fila[1] == 1, elegido = fila[2] == 1 };
            }).ToArray();
            var guardados = _bd.Consultar("SELECT slot,nombre,nave_id,skin_id,poder_id FROM loadouts WHERE usuario_id=$p0 ORDER BY slot;",
                r => new { slot = r.GetInt32(0), nombre = r.GetString(1), nave = r.GetString(2), skin = r.GetString(3), poder = r.GetString(4) }, id);
            perfil["loadouts"] = Enumerable.Range(1, 3).Select(slot => (object?)guardados.Find(x => x.slot == slot) ?? new { slot, nombre = "Configuración " + slot, nave = "", skin = "", poder = "" }).ToArray();
            perfil["expedicion"] = JsonSerializer.SerializeToElement(LeerExpedicion(id), JsonJugabilidad);
        }

        public ResultadoOperacion GuardarLoadout(long id, int slot, string nombre, string nave, string skin, string poder) => EnTransaccion(() =>
        {
            if (slot < 1 || slot > 3) return ResultadoOperacion.Error("Elige una de las tres configuraciones.");
            if (!PoseeEquipo(id, nave, CategoriaArticulo.Aeronave) || !PoseeEquipo(id, skin, CategoriaArticulo.Apariencia) || !PoseeEquipo(id, poder, CategoriaArticulo.Poder))
                return ResultadoOperacion.Error("Solo puedes guardar equipo que pertenezca a tu hangar.");
            nombre = (nombre ?? "").Trim();
            if (nombre.Length == 0) nombre = "Configuración " + slot;
            if (nombre.Length > 28) nombre = nombre[..28];
            _bd.Ejecutar(@"INSERT INTO loadouts(usuario_id,slot,nombre,nave_id,skin_id,poder_id) VALUES($p0,$p1,$p2,$p3,$p4,$p5)
                ON CONFLICT(usuario_id,slot) DO UPDATE SET nombre=excluded.nombre,nave_id=excluded.nave_id,skin_id=excluded.skin_id,poder_id=excluded.poder_id;", id, slot, nombre, nave, skin, poder);
            return new ResultadoOperacion(true, "Configuración guardada", UsuarioId: id);
        });

        public ResultadoOperacion EquiparLoadout(long id, int slot) => EnTransaccion(() =>
        {
            var equipo = _bd.ConsultarUno("SELECT nave_id,skin_id,poder_id FROM loadouts WHERE usuario_id=$p0 AND slot=$p1;", r => new[] { r.GetString(0), r.GetString(1), r.GetString(2) }, id, slot);
            if (equipo == null) return ResultadoOperacion.Error("Guarda primero una configuración en ese espacio.");
            if (!PoseeEquipo(id, equipo[0], CategoriaArticulo.Aeronave) || !PoseeEquipo(id, equipo[1], CategoriaArticulo.Apariencia) || !PoseeEquipo(id, equipo[2], CategoriaArticulo.Poder))
                return ResultadoOperacion.Error("Esta configuración contiene equipo que ya no está disponible.");
            _bd.Ejecutar("UPDATE perfiles SET nave_equipada=$p0,skin_equipada=$p1,poder_equipado=$p2 WHERE usuario_id=$p3;", equipo[0], equipo[1], equipo[2], id);
            return new ResultadoOperacion(true, "Configuración equipada", UsuarioId: id);
        });

        private bool PoseeEquipo(long id, string articulo, CategoriaArticulo categoria) => CatalogoJuego.Buscar(articulo)?.Categoria == categoria &&
            _bd.Escalar<int>("SELECT COUNT(*) FROM inventario WHERE usuario_id=$p0 AND articulo_id=$p1;", id, articulo) > 0;

        public ResultadoOperacion ElegirContrato(long id, string contratoId) => EnTransaccion(() =>
        {
            if (!Contratos.Any(c => c.Id == contratoId)) return ResultadoOperacion.Error("Ese contrato no existe.");
            if (_bd.Escalar<int>("SELECT completo FROM contratos_juego WHERE usuario_id=$p0 AND contrato_id=$p1;", id, contratoId) == 1)
                return ResultadoOperacion.Error("Ya completaste este contrato.");
            _bd.Ejecutar("UPDATE contratos_juego SET elegido=0 WHERE usuario_id=$p0;", id);
            _bd.Ejecutar(@"INSERT INTO contratos_juego(usuario_id,contrato_id,elegido) VALUES($p0,$p1,1)
                ON CONFLICT(usuario_id,contrato_id) DO UPDATE SET elegido=1;", id, contratoId);
            return new ResultadoOperacion(true, "Contrato elegido: sin límite de días ni rachas", UsuarioId: id);
        });

        public ResultadoOperacion MarcarPrologo(long id)
        {
            _bd.Ejecutar("INSERT INTO datos_jugabilidad(usuario_id,prologo_completado) VALUES($p0,1) ON CONFLICT(usuario_id) DO UPDATE SET prologo_completado=1;", id);
            return new ResultadoOperacion(true, "Puedes volver al entrenamiento cuando quieras.", UsuarioId: id);
        }

        public sealed class ExpedicionEstado
        {
            public string Id { get; set; } = "";
            public bool Activa { get; set; }
            public int[] Niveles { get; set; } = Array.Empty<int>();
            public int Etapa { get; set; }
            public bool PendienteEleccion { get; set; }
            public string Ventaja { get; set; } = "";
            public bool Completada { get; set; }
            public bool Fallida { get; set; }
        }

        private ExpedicionEstado LeerExpedicion(long id)
        {
            string? json = _bd.Escalar<string>("SELECT expedicion_json FROM datos_jugabilidad WHERE usuario_id=$p0;", id);
            return string.IsNullOrWhiteSpace(json) ? new() : JsonSerializer.Deserialize<ExpedicionEstado>(json, JsonJugabilidad) ?? new();
        }
        private void GuardarExpedicion(long id, ExpedicionEstado e) => _bd.Ejecutar(@"INSERT INTO datos_jugabilidad(usuario_id,expedicion_json) VALUES($p0,$p1)
            ON CONFLICT(usuario_id) DO UPDATE SET expedicion_json=excluded.expedicion_json;", id, JsonSerializer.Serialize(e, JsonJugabilidad));

        public ResultadoOperacion IniciarExpedicion(long id, JsonElement solicitud) => EnTransaccion(() =>
        {
            if (LeerExpedicion(id).Activa) return ResultadoOperacion.Error("Ya hay una expedición en curso.");
            int desbloqueado = _bd.Escalar<int>("SELECT nivel_max_campana FROM perfiles WHERE usuario_id=$p0;", id);
            int inicio = Math.Clamp(desbloqueado - 1, 1, 8);
            int[] niveles = new[] { inicio, inicio + 1, inicio + 2 };
            if (solicitud.TryGetProperty("niveles", out var elegidos) && elegidos.ValueKind == JsonValueKind.Array)
            {
                niveles = elegidos.EnumerateArray().Select(n => n.ValueKind == JsonValueKind.Number && n.TryGetInt32(out int v) ? v : 0).ToArray();
                if (niveles.Length != 3 || niveles[0] < 1 || niveles[0] > Math.Clamp(desbloqueado, 1, 8) || niveles[1] != niveles[0] + 1 || niveles[2] != niveles[0] + 2)
                    return ResultadoOperacion.Error("La expedición necesita tres misiones consecutivas desde una ruta desbloqueada.");
            }
            GuardarExpedicion(id, new() { Id = Guid.NewGuid().ToString("D"), Activa = true, Niveles = niveles });
            return new ResultadoOperacion(true, "Expedición preparada: tres misiones, una ruta", UsuarioId: id);
        });

        public ResultadoOperacion ElegirVentajaExpedicion(long id, string opcion) => EnTransaccion(() =>
        {
            var e = LeerExpedicion(id);
            if (!e.Activa || !e.PendienteEleccion) return ResultadoOperacion.Error("No hay una elección de expedición pendiente.");
            if (opcion != "reparar" && opcion != "mejora" && opcion != "riesgo") return ResultadoOperacion.Error("Elige reparación, mejora o riesgo.");
            e.Ventaja = opcion; e.PendienteEleccion = false;
            GuardarExpedicion(id, e);
            return new ResultadoOperacion(true, "Ventaja de la próxima misión elegida", UsuarioId: id);
        });

        public ResultadoOperacion AbandonarExpedicion(long id) => EnTransaccion(() =>
        {
            var e = LeerExpedicion(id); e.Activa = false; e.PendienteEleccion = false;
            GuardarExpedicion(id, e);
            return new ResultadoOperacion(true, "Expedición finalizada. Conservas los premios ya ganados.", UsuarioId: id);
        });

        private object ProcesarJugabilidadResultado(long id, JsonElement res, string nave, string partidaId)
        {
            var desafios = LeerLista(_bd.Escalar<string>("SELECT desafios_json FROM maestria_avion WHERE usuario_id=$p0 AND nave_id=$p1;", id, nave));
            int antes = desafios.Count;
            int disparos = Math.Max(0, Entero(res, "disparos", 0)), impactos = Math.Max(0, Entero(res, "impactos", 0));
            bool preciso = disparos >= 10 && (double)impactos / disparos >= 0.35;
            var metricas = res.TryGetProperty("metricas", out var m) && m.ValueKind == JsonValueKind.Object ? m : default;
            void Completar(string clave, bool cumple) { if (cumple && !desafios.Contains(clave)) desafios.Add(clave); }
            Completar("VUELO", Entero(res, "tiempoMisionSegundos", 0) >= 60);
            Completar("PRECISION", preciso);
            Completar("VICTORIA", Bool(res, "victoria"));
            Completar("EVASION", Entero(metricas, "evasionesExitosas", 0) > 0);
            Completar("PODER", Entero(metricas, "poderesUsados", 0) > 0);
            _bd.Ejecutar(@"INSERT INTO maestria_avion(usuario_id,nave_id,desafios_json) VALUES($p0,$p1,$p2)
                ON CONFLICT(usuario_id,nave_id) DO UPDATE SET desafios_json=excluded.desafios_json;", id, nave, JsonSerializer.Serialize(desafios));
            string? cosmetico = null;
            if (antes < 3 && desafios.Count >= 3) { cosmetico = "SKIN_MAESTRIA_" + nave[5..]; AnadirInventario(id, cosmetico); }
            var completados = new List<string>();
            foreach (var c in Contratos)
            {
                var contrato = _bd.ConsultarUno("SELECT progreso,completo,elegido,mapas_json FROM contratos_juego WHERE usuario_id=$p0 AND contrato_id=$p1;",
                    r => new { Progreso = r.GetInt32(0), Completo = r.GetInt32(1) == 1, Elegido = r.GetInt32(2) == 1, Mapas = r.GetString(3) }, id, c.Id);
                if (contrato == null || contrato.Completo || !contrato.Elegido) continue;
                int progreso = contrato.Progreso;
                var mapas = LeerLista(contrato.Mapas);
                if (c.Id == "CONTRATO_PRECISION" && preciso) progreso++;
                if (c.Id == "CONTRATO_SUMINISTROS") progreso += Math.Clamp(Entero(metricas, "suministrosRecogidos", 0), 0, 1000);
                if (c.Id == "CONTRATO_EXPLORADOR" && Bool(res, "victoria") && Texto(res, "modalidad", "") == "CampanaCasual")
                {
                    string nivel = Math.Clamp(Entero(res, "nivelCampana", 1), 1, 10).ToString();
                    if (!mapas.Contains(nivel)) mapas.Add(nivel);
                    progreso = mapas.Count;
                }
                bool completo = progreso >= c.Meta;
                _bd.Ejecutar("UPDATE contratos_juego SET progreso=$p0,completo=$p1,mapas_json=$p2 WHERE usuario_id=$p3 AND contrato_id=$p4;", Math.Min(c.Meta, progreso), completo ? 1 : 0, JsonSerializer.Serialize(mapas), id, c.Id);
                if (completo) { _bd.Ejecutar("UPDATE perfiles SET monedas=MIN(2147483647,monedas+$p0) WHERE usuario_id=$p1;", c.Premio, id); completados.Add(c.Nombre); }
            }
            if (Bool(res, "prologo") && Bool(res, "victoria")) MarcarPrologo(id);
            var expedicion = LeerExpedicion(id);
            int premioExpedicion = 0;
            if (expedicion.Activa && !expedicion.PendienteEleccion && Texto(res, "expedicionId", "") == expedicion.Id &&
                Texto(res, "modalidad", "") == "CampanaCasual" && expedicion.Etapa < 3 && Entero(res, "nivelCampana", 0) == expedicion.Niveles[expedicion.Etapa])
            {
                if (!Bool(res, "victoria")) { expedicion.Activa = false; expedicion.Fallida = true; }
                else
                {
                    expedicion.Etapa++;
                    expedicion.PendienteEleccion = expedicion.Etapa < 3;
                    expedicion.Completada = expedicion.Etapa == 3;
                    if (expedicion.Completada) { expedicion.Activa = false; premioExpedicion = 500; _bd.Ejecutar("UPDATE perfiles SET monedas=MIN(2147483647,monedas+500) WHERE usuario_id=$p0;", id); }
                }
                GuardarExpedicion(id, expedicion);
            }
            _bd.Ejecutar("UPDATE partidas SET informe_json=$p0 WHERE id=(SELECT MAX(id) FROM partidas WHERE usuario_id=$p1);", JsonSerializer.Serialize(CrearInforme(res)), id);
            return new { maestriaNuevos = desafios.Count - antes, cosmeticoDesbloqueado = cosmetico, contratosCompletados = completados, premioExpedicion };
        }

        private static List<string> LeerLista(string? json) => string.IsNullOrEmpty(json) ? new() : JsonSerializer.Deserialize<List<string>>(json) ?? new();

        private static object CrearInforme(JsonElement res)
        {
            var eventos = new List<object>();
            if (res.TryGetProperty("eventos", out var lista) && lista.ValueKind == JsonValueKind.Array)
                foreach (var e in lista.EnumerateArray().Take(64))
                {
                    string tipo = Texto(e, "tipo", "evento"), categoria = Texto(e, "categoria", "combate");
                    eventos.Add(new { tipo = tipo[..Math.Min(32, tipo.Length)], categoria = categoria[..Math.Min(32, categoria.Length)], cantidad = Math.Clamp(Entero(e, "cantidad", 1), 0, 100000), segundo = Math.Clamp(Entero(e, "segundo", 0), 0, 14400) });
                }
            var metricas = res.TryGetProperty("metricas", out var m) && m.ValueKind == JsonValueKind.Object ? m : default;
            var categorias = new Dictionary<string, double>();
            if (metricas.ValueKind == JsonValueKind.Object && metricas.TryGetProperty("danioPorCategoria", out var danos) && danos.ValueKind == JsonValueKind.Object)
                foreach (var c in danos.EnumerateObject().Take(16))
                    if (c.Value.ValueKind == JsonValueKind.Number && c.Value.TryGetDouble(out double valor) && double.IsFinite(valor)) categorias[c.Name[..Math.Min(32, c.Name.Length)]] = Math.Clamp(valor, 0, 100000);
            return new { eventos, danioPorCategoria = categorias, evasionesExitosas = Math.Clamp(Entero(metricas, "evasionesExitosas", 0), 0, 10000), poderesUsados = Math.Clamp(Entero(metricas, "poderesUsados", 0), 0, 10000), suministrosRecogidos = Math.Clamp(Entero(metricas, "suministrosRecogidos", 0), 0, 10000) };
        }
    }
}
