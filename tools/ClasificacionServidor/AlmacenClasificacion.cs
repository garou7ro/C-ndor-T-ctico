using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace CondorTactico.Clasificacion;

public sealed class AlmacenClasificacion : IDisposable
{
    private readonly SqliteConnection db;
    private readonly TimeProvider reloj;
    private readonly object gate = new();
    private long Ahora => reloj.GetUtcNow().ToUnixTimeSeconds();
    public AlmacenClasificacion(string ruta, TimeProvider? reloj = null)
    {
        this.reloj = reloj ?? TimeProvider.System;
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(ruta))!);
        db = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = ruta, ForeignKeys = true }.ToString()); db.Open();
        Exec(@"PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS jugadores(id TEXT PRIMARY KEY,usuario TEXT NOT NULL UNIQUE,nombre TEXT NOT NULL,sal TEXT NOT NULL,hash TEXT NOT NULL,mmr INTEGER NOT NULL DEFAULT 1000,partidas INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sesiones(hash TEXT PRIMARY KEY,jugador TEXT NOT NULL REFERENCES jugadores(id),expira INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS servidores(id TEXT PRIMARY KEY,nombre TEXT NOT NULL,clave TEXT NOT NULL,activo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS consentimientos(hash TEXT PRIMARY KEY,jugador TEXT NOT NULL REFERENCES jugadores(id),ronda TEXT NOT NULL,expira INTEGER NOT NULL,usado INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS rondas(id TEXT PRIMARY KEY,servidor TEXT NOT NULL REFERENCES servidores(id),inicio INTEGER NOT NULL,modalidad TEXT NOT NULL,plantilla TEXT NOT NULL,resultado TEXT,respuesta TEXT);
CREATE INDEX IF NOT EXISTS ix_ranking ON jugadores(mmr DESC);");
    }
    private SqliteCommand Cmd(string sql, params object?[] p) { var c = db.CreateCommand(); c.CommandText = sql; for (int i = 0; i < p.Length; i++) c.Parameters.AddWithValue("$p" + i, p[i] ?? DBNull.Value); return c; }
    private int Exec(string sql, params object?[] p) { using var c = Cmd(sql, p); return c.ExecuteNonQuery(); }
    private string? Scalar(string sql, params object?[] p) { using var c = Cmd(sql, p); var x = c.ExecuteScalar(); return x == null || x is DBNull ? null : Convert.ToString(x, System.Globalization.CultureInfo.InvariantCulture); }
    private T Transaccion<T>(Func<T> f) { Exec("BEGIN IMMEDIATE;"); try { var v = f(); Exec("COMMIT;"); return v; } catch { Exec("ROLLBACK;"); throw; } }
    private static string Hash(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s)));
    private static string Token() => Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    private static string Derivar(string pass, string sal) => Convert.ToHexString(Rfc2898DeriveBytes.Pbkdf2(pass, Convert.FromHexString(sal), 600000, HashAlgorithmName.SHA256, 32));
    private string Autenticar(string token) => Scalar("SELECT jugador FROM sesiones WHERE hash=$p0 AND expira>$p1;", Hash(token), Ahora) ?? throw new ErrorApi(401, "Inicia sesión en la clasificación.");
    private static string Ronda(string? id) => id != null && Regex.IsMatch(id, @"^[A-Za-z0-9:_\-]{1,96}$") ? id : throw new ErrorApi(400, "Identificador de ronda inválido.");
    public object Registrar(Credenciales c)
    {
        string user = (c.Usuario ?? "").Trim().ToLowerInvariant(), name = (c.Nombre ?? c.Usuario ?? "").Trim(), pass = c.Contrasena ?? "";
        if (!Regex.IsMatch(user, @"^[a-z0-9_.\-]{3,24}$") || pass.Length < 10 || pass.Length > 128 || name.Length < 3 || name.Length > 24 || name.Any(char.IsControl)) throw new ErrorApi(400, "Usuario de 3–24 caracteres, nombre de 3–24 y contraseña de 10–128.");
        lock (gate) { if (Scalar("SELECT id FROM jugadores WHERE usuario=$p0;", user) != null) throw new ErrorApi(409, "Ese usuario ya existe."); string id = Guid.NewGuid().ToString("N"), salt = Token(); Exec("INSERT INTO jugadores(id,usuario,nombre,sal,hash)VALUES($p0,$p1,$p2,$p3,$p4);", id, user, name, salt, Derivar(pass, salt)); return CrearSesion(id, name); }
    }
    public object IniciarSesion(Credenciales c)
    {
        lock (gate)
        {
            using var cmd = Cmd("SELECT id,nombre,sal,hash FROM jugadores WHERE usuario=$p0;", (c.Usuario ?? "").Trim().ToLowerInvariant()); using var r = cmd.ExecuteReader();
            if (!r.Read()) { _ = Derivar(c.Contrasena ?? "", new string('0', 64)); throw new ErrorApi(401, "Usuario o contraseña incorrectos."); }
            string id = r.GetString(0), name = r.GetString(1), salt = r.GetString(2), hash = r.GetString(3); r.Close();
            if (c.Contrasena == null || c.Contrasena.Length > 128 || !ServidorClasificacion.Igual(hash, Derivar(c.Contrasena, salt))) throw new ErrorApi(401, "Usuario o contraseña incorrectos."); return CrearSesion(id, name);
        }
    }
    private object CrearSesion(string id, string nombre) { string token = Token(); Exec("DELETE FROM sesiones WHERE jugador=$p0 OR expira<=$p1;", id, Ahora); Exec("INSERT INTO sesiones VALUES($p0,$p1,$p2);", Hash(token), id, Ahora + 30 * 86400); return new { playerId = id, nombre, token, expiraEn = Ahora + 30 * 86400 }; }
    public void CerrarSesion(string token) { lock (gate) Exec("DELETE FROM sesiones WHERE hash=$p0;", Hash(token)); }
    public object Consentir(string token, Consentir c)
    {
        lock (gate) { string id = Autenticar(token), round = Ronda(c.RondaId), consent = Token(); Exec("DELETE FROM consentimientos WHERE expira<=$p0;", Ahora); Exec("INSERT INTO consentimientos VALUES($p0,$p1,$p2,$p3,0);", Hash(consent), id, round, Ahora + 600); return new { playerId = id, rondaId = round, consentimiento = consent, expiraEn = Ahora + 600 }; }
    }
    public object AltaServidor(AltaServidor c) { if (string.IsNullOrWhiteSpace(c.Nombre) || c.Nombre.Length > 80) throw new ErrorApi(400, "Nombre de servidor inválido."); lock (gate) { string id = Guid.NewGuid().ToString("N"), key = Token(); Exec("INSERT INTO servidores(id,nombre,clave)VALUES($p0,$p1,$p2);", id, c.Nombre, key); return new { serverId = id, clave = key }; } }
    public void RevocarServidor(string id)
    {
        lock (gate)
        {
            if (Exec("UPDATE servidores SET activo=0 WHERE id=$p0;", id) == 0)
                throw new ErrorApi(404, "El anfitrión no existe.");
        }
    }
    public string VerificarFirma(HttpContext c, string body)
    {
        lock (gate)
        {
            string id = c.Request.Headers["X-Servidor"].ToString(), stamp = c.Request.Headers["X-Fecha"].ToString(), sig = c.Request.Headers["X-Firma"].ToString();
            string? key = Scalar("SELECT clave FROM servidores WHERE id=$p0 AND activo=1;", id);
            if (key == null || !long.TryParse(stamp, out long t) || Math.Abs((double)t - Ahora) > 120 || !ServidorClasificacion.Igual(sig, ServidorClasificacion.Firma(key, c.Request.Method, c.Request.Path.Value ?? "", t, body))) throw new ErrorApi(401, "Firma de anfitrión inválida o caducada."); return id;
        }
    }
    public object IniciarRonda(string host, InicioRonda c)
    {
        lock (gate) return Transaccion<object>(() =>
        {
            string round = Ronda(c.RondaId);
            bool duel = c.Modalidad == "Multijugador_1v1", team = c.Modalidad is "Multijugador_2v2" or "Multijugador_2v2_Arena", ffa = c.Modalidad == "Multijugador_Deathmatch";
            if ((!duel && !team && !ffa) || c.Pilotos == null || c.Pilotos.Count < 2 || c.Pilotos.Count > (duel ? 2 : team ? 4 : 8) || c.Pilotos.Any(x => x == null) || c.Pilotos.Select(x => x.PlayerId).Distinct().Count() != c.Pilotos.Count) throw new ErrorApi(400, "Plantilla o modalidad inválida.");
            if (team && (c.Pilotos.Any(x => x.Equipo is not (1 or 2)) || c.Pilotos.Count(x => x.Equipo == 1) != c.Pilotos.Count(x => x.Equipo == 2))) throw new ErrorApi(400, "Los equipos deben estar equilibrados.");
            string canonical = JsonSerializer.Serialize(c, ServidorClasificacion.JsonWeb);
            using (var cmd = Cmd("SELECT servidor,plantilla FROM rondas WHERE id=$p0;", round)) using (var r = cmd.ExecuteReader()) if (r.Read()) { if (r.GetString(0) != host || r.GetString(1) != canonical) throw new ErrorApi(409, "La ronda ya existe con otra plantilla."); return new { rondaId = round, estado = "iniciada" }; }
            foreach (var p in c.Pilotos) { int ok = Exec("UPDATE consentimientos SET usado=1 WHERE hash=$p0 AND jugador=$p1 AND ronda=$p2 AND expira>$p3 AND usado=0;", Hash(p.Consentimiento ?? ""), p.PlayerId, round, Ahora); if (ok != 1) throw new ErrorApi(403, "Todos los pilotos deben consentir esta ronda."); }
            Exec("INSERT INTO rondas(id,servidor,inicio,modalidad,plantilla)VALUES($p0,$p1,$p2,$p3,$p4);", round, host, Ahora, c.Modalidad, canonical); return new { rondaId = round, estado = "iniciada" };
        });
    }
    public object FinalizarRonda(string host, string round, FinRonda c)
    {
        lock (gate) return Transaccion<object>(() =>
        {
            string? rosterJson, previous, response, mode; long began;
            using (var cmd = Cmd("SELECT servidor,inicio,modalidad,plantilla,resultado,respuesta FROM rondas WHERE id=$p0;", Ronda(round))) using (var r = cmd.ExecuteReader())
            {
                if (!r.Read()) throw new ErrorApi(404, "La ronda no existe."); if (r.GetString(0) != host) throw new ErrorApi(403, "La ronda pertenece a otro anfitrión."); began = r.GetInt64(1); mode = r.GetString(2); rosterJson = r.GetString(3); previous = r.IsDBNull(4) ? null : r.GetString(4); response = r.IsDBNull(5) ? null : r.GetString(5);
            }
            var roster = JsonSerializer.Deserialize<InicioRonda>(rosterJson!, ServidorClasificacion.JsonWeb)!;
            string canonical = JsonSerializer.Serialize(c, ServidorClasificacion.JsonWeb);
            if (previous != null) { if (previous != canonical) throw new ErrorApi(409, "El resultado de esta ronda ya fue confirmado."); return JsonSerializer.Deserialize<JsonElement>(response!); }
            if (c.Resultados == null || c.Resultados.Count != roster.Pilotos.Count || c.Resultados.Any(p => p == null) || c.Resultados.Select(p => p.PlayerId).Distinct().Count() != c.Resultados.Count || !c.Resultados.Select(p => p.PlayerId).Order().SequenceEqual(roster.Pilotos.Select(p => p.PlayerId).Order()) || c.DuracionSeg < 5 || c.DuracionSeg > 14400 || Ahora - began < 5 || c.DuracionSeg > Ahora - began + 10 || c.Resultados.Any(p => p.Posicion < 1 || p.Posicion > c.Resultados.Count || p.Derribos < 0 || p.Derribos > 500 || p.Muertes < 0 || p.Muertes > 500) || c.Resultados.Sum(p => p.Derribos) > c.Resultados.Sum(p => p.Muertes)) throw new ErrorApi(400, "Resultado incompleto o incoherente con la ronda.");
            if (c.Resultados.Min(p => p.Posicion) != 1) throw new ErrorApi(400, "El resultado debe incluir el primer puesto.");
            if (mode == "Multijugador_Deathmatch" && c.Resultados.Any(p => c.Resultados.Any(q => (p.Derribos > q.Derribos || p.Derribos == q.Derribos && p.Muertes < q.Muertes) && p.Posicion >= q.Posicion))) throw new ErrorApi(400, "Las posiciones no corresponden al marcador.");
            if (mode is "Multijugador_2v2" or "Multijugador_2v2_Arena") foreach (var team in roster.Pilotos.GroupBy(p => p.Equipo)) if (c.Resultados.Where(r => team.Any(p => p.PlayerId == r.PlayerId)).Select(r => r.Posicion).Distinct().Count() != 1) throw new ErrorApi(400, "Los miembros de un equipo deben compartir resultado.");
            var ratings = c.Resultados.ToDictionary(p => p.PlayerId, p => int.Parse(Scalar("SELECT mmr FROM jugadores WHERE id=$p0;", p.PlayerId)!)); var updates = new List<object>();
            foreach (var p in c.Resultados) { var others = c.Resultados.Where(q => q.PlayerId != p.PlayerId && (mode is not ("Multijugador_2v2" or "Multijugador_2v2_Arena") || roster.Pilotos.First(x => x.PlayerId == q.PlayerId).Equipo != roster.Pilotos.First(x => x.PlayerId == p.PlayerId).Equipo)).ToArray(); double delta = others.Average(q => 32 * ((p.Posicion < q.Posicion ? 1 : p.Posicion == q.Posicion ? 0.5 : 0) - 1 / (1 + Math.Pow(10, (ratings[q.PlayerId] - ratings[p.PlayerId]) / 400.0)))); int mmr = Math.Clamp(ratings[p.PlayerId] + (int)Math.Round(delta), 0, 5000); Exec("UPDATE jugadores SET mmr=$p0,partidas=partidas+1 WHERE id=$p1;", mmr, p.PlayerId); updates.Add(new { playerId = p.PlayerId, mmrAntes = ratings[p.PlayerId], mmrDespues = mmr }); }
            var final = new { rondaId = round, estado = "confirmada", pilotos = updates }; Exec("UPDATE rondas SET resultado=$p0,respuesta=$p1 WHERE id=$p2;", canonical, JsonSerializer.Serialize(final, ServidorClasificacion.JsonWeb), round); return final;
        });
    }
    public object Clasificacion() { lock (gate) { var list = new List<object>(); using var c = Cmd("SELECT id,nombre,mmr,partidas FROM jugadores WHERE partidas>0 ORDER BY mmr DESC,partidas DESC,id LIMIT 100;"); using var r = c.ExecuteReader(); while (r.Read()) list.Add(new { playerId = r.GetString(0), nombre = r.GetString(1), mmr = r.GetInt32(2), partidas = r.GetInt32(3) }); return new { pilotos = list, autoridad = "Resultados de anfitriones autorizados; no prueba antitrampas." }; } }
    public void Dispose() => db.Dispose();
}
