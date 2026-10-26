// ==============================================================================
// CÓNDOR TÁCTICO 3D - BASE DE DATOS LOCAL (SQLite)
//
// Archivo: %LocalAppData%\CondorTactico\condor_tactico.db
// Se puede abrir con cualquier visor de SQLite (p. ej. DB Browser for SQLite).
//
// Tablas
//   usuarios          cuentas (usuario, nombre de piloto, contraseña con PBKDF2-SHA256 + sal)
//   perfiles          progreso 1:1 con la cuenta (monedas, XP, equipo, estadísticas, MMR, horas de vuelo)
//   inventario        aviones, pinturas y superpoderes comprados
//   mejoras_nave      nivel de cada mejora POR AVIÓN (nave_id = 'PILOTO' para la mejora de economía)
//   progreso_campana  estrellas y mejor puntaje por misión
//   logros            logros obtenidos
//   compras           registro de cada compra (qué, para qué avión, nivel y precio)
//   partidas          historial de partidas (resultado, derribos, MMR antes/después...)
//   sesiones          "mantener la sesión iniciada" (solo se guarda el hash del token)
//
// El esquema se versiona con PRAGMA user_version: las migraciones futuras se
// añaden al final de Migrar() sin romper las bases de datos existentes.
// ==============================================================================

using System;
using System.Collections.Generic;
using System.IO;
using Microsoft.Data.Sqlite;

namespace CondorTactico.Datos
{
    public sealed class BaseDatosJuego : IDisposable
    {
        public const int VersionEsquema = 3;

        private readonly SqliteConnection _conexion;
        public string RutaArchivo { get; }

        public BaseDatosJuego(string rutaArchivo)
        {
            RutaArchivo = rutaArchivo;
            string? carpeta = Path.GetDirectoryName(rutaArchivo);
            if (!string.IsNullOrEmpty(carpeta)) Directory.CreateDirectory(carpeta);

            _conexion = new SqliteConnection($"Data Source={rutaArchivo}");
            _conexion.Open();
            Ejecutar("PRAGMA foreign_keys = ON;");
            Ejecutar("PRAGMA journal_mode = WAL;");      // escrituras rápidas y seguras ante cierres bruscos
            Ejecutar("PRAGMA synchronous = NORMAL;");
            Migrar();
        }

        public static string RutaPorDefecto() => Path.Combine(GestorEstadoGlobal.DirectorioDatos, "condor_tactico.db");

        private void Migrar()
        {
            long version = Escalar<long>("PRAGMA user_version;");
            if (version > VersionEsquema) throw new InvalidOperationException("La base de datos pertenece a una versión más reciente del juego.");
            if (version < 1)
            {
                Transaccion(() =>
                {
                    Ejecutar(@"
CREATE TABLE IF NOT EXISTS usuarios (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario          TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    nombre_piloto    TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    hash_contrasena  BLOB    NOT NULL,
    sal              BLOB    NOT NULL,
    iteraciones      INTEGER NOT NULL,
    creado_en        TEXT    NOT NULL,
    ultimo_acceso    TEXT
);

CREATE TABLE IF NOT EXISTS perfiles (
    usuario_id                 INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
    monedas                    INTEGER NOT NULL DEFAULT 600 CHECK (monedas >= 0),
    xp                         INTEGER NOT NULL DEFAULT 0,
    nivel_max_campana          INTEGER NOT NULL DEFAULT 1,
    nave_equipada              TEXT    NOT NULL DEFAULT 'NAVE_CONDOR_X',
    skin_equipada              TEXT    NOT NULL DEFAULT 'SKIN_ESTANDAR',
    poder_equipado             TEXT    NOT NULL DEFAULT 'PODER_EMP',
    partidas                   INTEGER NOT NULL DEFAULT 0,
    victorias                  INTEGER NOT NULL DEFAULT 0,
    bajas                      INTEGER NOT NULL DEFAULT 0,
    jefes                      INTEGER NOT NULL DEFAULT 0,
    combo_max                  INTEGER NOT NULL DEFAULT 1,
    ultimo_dia_regalo          TEXT    NOT NULL DEFAULT '',
    racha_dias                 INTEGER NOT NULL DEFAULT 0,
    mmr                        INTEGER NOT NULL DEFAULT 1000,
    mmr_max                    INTEGER NOT NULL DEFAULT 1000,
    partidas_clasificatorias   INTEGER NOT NULL DEFAULT 0,
    victorias_clasificatorias  INTEGER NOT NULL DEFAULT 0,
    derribos_pvp               INTEGER NOT NULL DEFAULT 0,
    muertes_pvp                INTEGER NOT NULL DEFAULT 0,
    segundos_vuelo             INTEGER NOT NULL DEFAULT 0,
    config_json                TEXT    NOT NULL DEFAULT '{}',
    extras_json                TEXT    NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS inventario (
    usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    articulo_id   TEXT    NOT NULL,
    adquirido_en  TEXT    NOT NULL,
    PRIMARY KEY (usuario_id, articulo_id)
);

CREATE TABLE IF NOT EXISTS mejoras_nave (
    usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    nave_id     TEXT    NOT NULL,
    mejora_id   TEXT    NOT NULL,
    nivel       INTEGER NOT NULL DEFAULT 0 CHECK (nivel BETWEEN 0 AND 5),
    PRIMARY KEY (usuario_id, nave_id, mejora_id)
);

CREATE TABLE IF NOT EXISTS progreso_campana (
    usuario_id     INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    nivel          INTEGER NOT NULL,
    estrellas      INTEGER NOT NULL DEFAULT 0 CHECK (estrellas BETWEEN 0 AND 3),
    mejor_puntaje  INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (usuario_id, nivel)
);

CREATE TABLE IF NOT EXISTS logros (
    usuario_id   INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    logro_id     TEXT    NOT NULL,
    obtenido_en  TEXT    NOT NULL,
    PRIMARY KEY (usuario_id, logro_id)
);

CREATE TABLE IF NOT EXISTS compras (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id        INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    articulo_id       TEXT    NOT NULL,
    nave_id           TEXT,
    nivel_resultante  INTEGER,
    precio            INTEGER NOT NULL,
    fecha             TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS partidas (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    fecha           TEXT    NOT NULL,
    modalidad       TEXT    NOT NULL,
    mapa            INTEGER NOT NULL DEFAULT 1,
    nave_id         TEXT,
    victoria        INTEGER NOT NULL DEFAULT 0,
    clasificatoria  INTEGER NOT NULL DEFAULT 0,
    posicion        INTEGER,
    jugadores       INTEGER NOT NULL DEFAULT 1,
    derribos        INTEGER NOT NULL DEFAULT 0,
    muertes         INTEGER NOT NULL DEFAULT 0,
    disparos        INTEGER NOT NULL DEFAULT 0,
    impactos        INTEGER NOT NULL DEFAULT 0,
    puntaje         INTEGER NOT NULL DEFAULT 0,
    duracion_seg    INTEGER NOT NULL DEFAULT 0,
    monedas         INTEGER NOT NULL DEFAULT 0,
    xp              INTEGER NOT NULL DEFAULT 0,
    mmr_antes       INTEGER,
    mmr_despues     INTEGER
);

CREATE TABLE IF NOT EXISTS sesiones (
    token_hash  TEXT    PRIMARY KEY,
    usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    creada_en   TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_partidas_usuario ON partidas(usuario_id, fecha DESC);
CREATE INDEX IF NOT EXISTS ix_compras_usuario  ON compras(usuario_id, fecha DESC);
");
                    Ejecutar("PRAGMA user_version = 1;");
                });
            }
            if (version < 2)
            {
                Transaccion(() =>
                {
                    // Los tokens anteriores no tenían caducidad: se invalidan al migrar.
                    Ejecutar("DELETE FROM sesiones;");
                    Ejecutar("ALTER TABLE sesiones ADD COLUMN expira_en TEXT NOT NULL DEFAULT ''; ");
                    Ejecutar("CREATE UNIQUE INDEX IF NOT EXISTS ix_sesiones_usuario ON sesiones(usuario_id);");
                    Ejecutar(@"CREATE TABLE IF NOT EXISTS resultados_procesados (
                        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                        partida_id TEXT NOT NULL,
                        respuesta_json TEXT NOT NULL,
                        PRIMARY KEY(usuario_id, partida_id));");
                    Ejecutar("PRAGMA user_version = 2;");
                });
            }
            if (version < 3)
            {
                Transaccion(() =>
                {
                    Ejecutar("ALTER TABLE usuarios ADD COLUMN invitado INTEGER NOT NULL DEFAULT 0 CHECK(invitado IN (0,1));");
                    Ejecutar("CREATE UNIQUE INDEX IF NOT EXISTS ix_invitado_local ON usuarios(invitado) WHERE invitado=1;");
                    Ejecutar(@"CREATE TABLE datos_jugabilidad (
                        usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
                        prologo_completado INTEGER NOT NULL DEFAULT 0,
                        expedicion_json TEXT NOT NULL DEFAULT '{}');
                    CREATE TABLE maestria_avion (
                        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                        nave_id TEXT NOT NULL, desafios_json TEXT NOT NULL DEFAULT '[]',
                        PRIMARY KEY(usuario_id,nave_id));
                    CREATE TABLE contratos_juego (
                        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                        contrato_id TEXT NOT NULL, progreso INTEGER NOT NULL DEFAULT 0,
                        completo INTEGER NOT NULL DEFAULT 0, elegido INTEGER NOT NULL DEFAULT 0,
                        mapas_json TEXT NOT NULL DEFAULT '[]', PRIMARY KEY(usuario_id,contrato_id));
                    CREATE TABLE loadouts (
                        usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
                        slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 3),
                        nombre TEXT NOT NULL, nave_id TEXT NOT NULL, skin_id TEXT NOT NULL, poder_id TEXT NOT NULL,
                        PRIMARY KEY(usuario_id,slot));
                    ALTER TABLE partidas ADD COLUMN informe_json TEXT NOT NULL DEFAULT '{}';");
                    Ejecutar("PRAGMA user_version=3;");
                });
            }
            // Próximas versiones del esquema:
            // if (version < 2) { Transaccion(() => { Ejecutar("ALTER TABLE ..."); Ejecutar("PRAGMA user_version = 2;"); }); }
        }

        // ------------------------------------------------------------------ Utilidades
        public static string Ahora() => DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss");

        private SqliteCommand Crear(string sql, object?[] parametros)
        {
            var cmd = _conexion.CreateCommand();
            cmd.CommandText = sql;
            cmd.Transaction = _transaccionActual;
            // Los parámetros se nombran $p0, $p1... en el orden recibido (evita inyección SQL)
            for (int i = 0; i < parametros.Length; i++)
            {
                cmd.Parameters.AddWithValue("$p" + i, parametros[i] ?? DBNull.Value);
            }
            return cmd;
        }

        public int Ejecutar(string sql, params object?[] parametros)
        {
            using var cmd = Crear(sql, parametros);
            return cmd.ExecuteNonQuery();
        }

        public T Escalar<T>(string sql, params object?[] parametros)
        {
            using var cmd = Crear(sql, parametros);
            object? valor = cmd.ExecuteScalar();
            if (valor == null || valor is DBNull) return default!;
            if (valor is T t) return t;
            return (T)Convert.ChangeType(valor, typeof(T), System.Globalization.CultureInfo.InvariantCulture);
        }

        public List<T> Consultar<T>(string sql, Func<SqliteDataReader, T> mapear, params object?[] parametros)
        {
            var lista = new List<T>();
            using var cmd = Crear(sql, parametros);
            using var lector = cmd.ExecuteReader();
            while (lector.Read()) lista.Add(mapear(lector));
            return lista;
        }

        public T? ConsultarUno<T>(string sql, Func<SqliteDataReader, T> mapear, params object?[] parametros) where T : class
        {
            using var cmd = Crear(sql, parametros);
            using var lector = cmd.ExecuteReader();
            return lector.Read() ? mapear(lector) : null;
        }

        private SqliteTransaction? _transaccionActual;

        /// <summary>Todo o nada: si algo falla dentro, no se guarda ningún cambio (p. ej. cobrar sin entregar).</summary>
        public void Transaccion(Action trabajo)
        {
            if (_transaccionActual != null) { trabajo(); return; } // anidada: se une a la exterior
            _transaccionActual = _conexion.BeginTransaction();
            try
            {
                trabajo();
                _transaccionActual.Commit();
            }
            catch
            {
                try { _transaccionActual.Rollback(); } catch { }
                throw;
            }
            finally
            {
                _transaccionActual.Dispose();
                _transaccionActual = null;
            }
        }

        public void Dispose()
        {
            try { _conexion.Close(); } catch { }
            _conexion.Dispose();
        }
    }
}
