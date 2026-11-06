// ==============================================================================
// CÓNDOR TÁCTICO 3D - PUENTE ENTRE LA INTERFAZ (JS) Y LA BASE DE DATOS
// Recibe las acciones de interfaz.js y devuelve los mensajes de respuesta.
// No depende de WinForms ni de WebView2: VentanaJuego3D solo le pasa cada
// mensaje y publica lo que devuelve (y así se puede probar por separado).
// ==============================================================================

using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;

namespace CondorTactico.Datos
{
    public sealed class ControladorDatosJuego : IDisposable
    {
        private readonly string _rutaBaseDatos;
        private readonly string _rutaTokenSesion;
        private BaseDatosJuego? _bd;
        private ServicioJugadores? _servicio;
        private string _errorApertura = "";

        public long? UsuarioActivo { get; private set; }
        public string NombrePiloto { get; private set; } = "PILOTO";
        public event Action<string>? NombrePilotoCambiado;

        public ControladorDatosJuego(string? rutaBaseDatos = null, string? rutaTokenSesion = null)
        {
            _rutaBaseDatos = rutaBaseDatos ?? BaseDatosJuego.RutaPorDefecto();
            _rutaTokenSesion = rutaTokenSesion ?? Path.Combine(Path.GetDirectoryName(_rutaBaseDatos) ?? ".", "sesion.token");
            try
            {
                _bd = new BaseDatosJuego(_rutaBaseDatos);
                _servicio = new ServicioJugadores(_bd);
            }
            catch (Exception ex)
            {
                _errorApertura = ex.Message;
            }
        }

        public bool Disponible => _servicio != null;

        /// <summary>Procesa una acción de la interfaz. Devuelve null si la acción no es de datos.</summary>
        public List<object>? Procesar(string accion, JsonElement root)
        {
            switch (accion)
            {
                case "solicitarEstadoInicial":
                case "iniciarInvitado":
                case "guardarLoadout":
                case "guardarPersonalizacion":
                case "equiparLoadout":
                case "elegirContrato":
                case "iniciarExpedicion":
                case "elegirVentajaExpedicion":
                case "abandonarExpedicion":
                case "omitirPrologo":
                case "registrarCuenta":
                case "iniciarSesion":
                case "cerrarSesion":
                case "guardarEstado":
                case "comprarArticulo":
                case "comprarMejora":
                case "cambiarNombrePiloto":
                case "cambiarContrasena":
                case "registrarResultadoPartida":
                case "reclamarRegaloDiario":
                    break;
                default:
                    return null;
            }

            var salida = new List<object>();
            if (_servicio == null)
            {
                salida.Add(new { tipo = "errorBaseDatos", mensaje = $"No se pudo abrir la base de datos ({_errorApertura}). Cierra otras copias del juego y vuelve a intentarlo.", ruta = _rutaBaseDatos });
                return salida;
            }

            try
            {
                switch (accion)
                {
                    case "solicitarEstadoInicial":
                        {
                            long? recordado = _servicio.ValidarTokenSesion(LeerToken());
                            if (recordado.HasValue)
                            {
                                ActivarSesion(recordado.Value);
                                GuardarToken(_servicio.CrearTokenSesion(recordado.Value));
                            }
                            if (!recordado.HasValue)
                            {
                                JsonElement? legado = root.TryGetProperty("legado", out var lg) && lg.ValueKind == JsonValueKind.Object ? lg : null;
                                ActivarSesion(_servicio.ObtenerOCrearInvitado(legado));
                            }
                            salida.Add(EstadoSesion(recordado.HasValue ? "Sesión recordada en este equipo" : "Listo para volar como invitado. Tu progreso se guarda en este equipo."));
                        }
                        break;

                    case "iniciarInvitado":
                        _servicio.EliminarTokenSesion(LeerToken());
                        BorrarToken();
                        ActivarSesion(_servicio.ObtenerOCrearInvitado());
                        salida.Add(EstadoSesion("Tu progreso de invitado se guarda en este equipo."));
                        break;

                    case "guardarLoadout":
                    case "guardarPersonalizacion":
                    case "equiparLoadout":
                    case "elegirContrato":
                    case "iniciarExpedicion":
                    case "elegirVentajaExpedicion":
                    case "abandonarExpedicion":
                    case "omitirPrologo":
                        if (!UsuarioActivo.HasValue) ActivarSesion(_servicio.ObtenerOCrearInvitado());
                        long activo = UsuarioActivo!.Value;
                        ResultadoOperacion operacion = accion switch
                        {
                            "guardarLoadout" => _servicio.GuardarLoadout(activo, ServicioJugadores.Entero(root, "slot", 0), ServicioJugadores.Texto(root, "nombre", ""), ServicioJugadores.Texto(root, "nave", ""), ServicioJugadores.Texto(root, "skin", ""), ServicioJugadores.Texto(root, "poder", "")),
                            "guardarPersonalizacion" => _servicio.GuardarPersonalizacion(activo, ServicioJugadores.Texto(root, "nave", ""), ServicioJugadores.Texto(root, "esquema", ""), ServicioJugadores.Texto(root, "sticker", ""), ServicioJugadores.Texto(root, "texto", "")),
                            "equiparLoadout" => _servicio.EquiparLoadout(activo, ServicioJugadores.Entero(root, "slot", 0)),
                            "elegirContrato" => _servicio.ElegirContrato(activo, ServicioJugadores.Texto(root, "id", "")),
                            "iniciarExpedicion" => _servicio.IniciarExpedicion(activo, root),
                            "elegirVentajaExpedicion" => _servicio.ElegirVentajaExpedicion(activo, ServicioJugadores.Texto(root, "opcion", "")),
                            "omitirPrologo" => _servicio.MarcarPrologo(activo),
                            _ => _servicio.AbandonarExpedicion(activo)
                        };
                        salida.Add(new { tipo = "resultadoAccionPerfil", accion, ok = operacion.Ok, mensaje = operacion.Mensaje, perfil = _servicio.ObtenerPerfil(activo) });
                        break;

                    case "registrarCuenta":
                        {
                            JsonElement? legado = root.TryGetProperty("legado", out var lg) && lg.ValueKind == JsonValueKind.Object ? lg : null;
                            var r = _servicio.Registrar(ServicioJugadores.Texto(root, "usuario", ""), ServicioJugadores.Texto(root, "contrasena", ""),
                                ServicioJugadores.Texto(root, "nombrePiloto", ""), legado, UsuarioActivo.HasValue && _servicio.EsInvitado(UsuarioActivo.Value) ? UsuarioActivo : null);
                            salida.Add(new { tipo = "resultadoCuenta", ok = r.Ok, mensaje = r.Mensaje, campo = r.Campo, modo = "registro" });
                            if (r.Ok)
                            {
                                ActivarSesion(r.UsuarioId);
                                if (ServicioJugadores.Bool(root, "recordar")) GuardarToken(_servicio.CrearTokenSesion(r.UsuarioId));
                                else { _servicio.EliminarTokenSesion(LeerToken()); BorrarToken(); }
                                salida.Add(EstadoSesion(r.Mensaje));
                            }
                        }
                        break;

                    case "iniciarSesion":
                        {
                            var r = _servicio.IniciarSesion(ServicioJugadores.Texto(root, "usuario", ""), ServicioJugadores.Texto(root, "contrasena", ""));
                            salida.Add(new { tipo = "resultadoCuenta", ok = r.Ok, mensaje = r.Mensaje, campo = r.Campo, modo = "acceso" });
                            if (r.Ok)
                            {
                                ActivarSesion(r.UsuarioId);
                                if (ServicioJugadores.Bool(root, "recordar")) GuardarToken(_servicio.CrearTokenSesion(r.UsuarioId));
                                else { _servicio.EliminarTokenSesion(LeerToken()); BorrarToken(); }
                                salida.Add(EstadoSesion(""));
                            }
                        }
                        break;

                    case "cerrarSesion":
                        if (UsuarioActivo.HasValue && root.TryGetProperty("estado", out var estFinal)) _servicio.GuardarEstado(UsuarioActivo.Value, estFinal);
                        _servicio.EliminarTokenSesion(LeerToken());
                        BorrarToken();
                        ActivarSesion(_servicio.ObtenerOCrearInvitado());
                        salida.Add(EstadoSesion("Sesión cerrada. Continúas con tu perfil invitado."));
                        break;

                    case "guardarEstado":
                        if (UsuarioActivo.HasValue && root.TryGetProperty("estado", out var est))
                        {
                            _servicio.GuardarEstado(UsuarioActivo.Value, est);
                            salida.Add(new { tipo = "estadoGuardado", ok = true });
                        }
                        break;

                    case "comprarArticulo":
                        if (!UsuarioActivo.HasValue) { salida.Add(SinSesion()); break; }
                        {
                            string id = ServicioJugadores.Texto(root, "id", "");
                            var r = _servicio.Comprar(UsuarioActivo.Value, id);
                            salida.Add(new { tipo = "resultadoCompra", ok = r.Ok, mensaje = r.Mensaje, id, nave = "", perfil = _servicio.ObtenerPerfil(UsuarioActivo.Value) });
                        }
                        break;

                    case "comprarMejora":
                        if (!UsuarioActivo.HasValue) { salida.Add(SinSesion()); break; }
                        {
                            string id = ServicioJugadores.Texto(root, "id", "");
                            string nave = ServicioJugadores.Texto(root, "nave", "");
                            var r = _servicio.ComprarMejora(UsuarioActivo.Value, id, nave);
                            salida.Add(new { tipo = "resultadoCompra", ok = r.Ok, mensaje = r.Mensaje, id, nave, perfil = _servicio.ObtenerPerfil(UsuarioActivo.Value) });
                        }
                        break;

                    case "cambiarNombrePiloto":
                        if (!UsuarioActivo.HasValue) { salida.Add(SinSesion()); break; }
                        {
                            var r = _servicio.CambiarNombrePiloto(UsuarioActivo.Value, ServicioJugadores.Texto(root, "nombre", ""));
                            if (r.Ok) FijarNombre(_servicio.NombrePiloto(UsuarioActivo.Value));
                            salida.Add(new { tipo = "resultadoNombre", ok = r.Ok, mensaje = r.Mensaje, campo = r.Campo, nombrePiloto = NombrePiloto });
                        }
                        break;

                    case "cambiarContrasena":
                        if (!UsuarioActivo.HasValue) { salida.Add(SinSesion()); break; }
                        {
                            var r = _servicio.CambiarContrasena(UsuarioActivo.Value, ServicioJugadores.Texto(root, "actual", ""), ServicioJugadores.Texto(root, "nueva", ""));
                            if (r.Ok) BorrarToken();
                            salida.Add(new { tipo = "resultadoContrasena", ok = r.Ok, mensaje = r.Mensaje, campo = r.Campo });
                        }
                        break;

                    case "reclamarRegaloDiario":
                        if (!UsuarioActivo.HasValue) { salida.Add(new { tipo = "resultadoRegalo", ok = false, mensaje = "Inicia sesión para reclamar el regalo." }); break; }
                        var regalo = _servicio.ReclamarRegaloDiario(UsuarioActivo.Value);
                        salida.Add(new { tipo = "resultadoRegalo", ok = regalo.Ok, mensaje = regalo.Mensaje, premio = regalo.Premio, rachaDias = regalo.RachaDias, perfil = _servicio.ObtenerPerfil(UsuarioActivo.Value) });
                        break;

                    case "registrarResultadoPartida":
                        if (!UsuarioActivo.HasValue) break;
                        salida.Add(new { tipo = "resultadoPartidaRegistrado", datos = _servicio.RegistrarPartida(UsuarioActivo.Value, root), perfil = _servicio.ObtenerPerfil(UsuarioActivo.Value) });
                        break;
                }
            }
            catch (Exception ex)
            {
                salida.Add(new { tipo = "errorBaseDatos", mensaje = "No se pudo guardar en la base de datos: " + ex.Message, ruta = _rutaBaseDatos });
            }
            return salida;
        }

        /// <summary>Guarda el estado recibido al cerrar el juego (sin generar respuesta).</summary>
        public void GuardarAlSalir(JsonElement? estado)
        {
            if (_servicio == null || !UsuarioActivo.HasValue || !estado.HasValue) return;
            try { _servicio.GuardarEstado(UsuarioActivo.Value, estado.Value); } catch { }
        }

        private object SinSesion() => new { tipo = "resultadoCompra", ok = false, mensaje = "Inicia sesión para comprar.", id = "", nave = "" };

        private void ActivarSesion(long id)
        {
            UsuarioActivo = id;
            GestorEstadoGlobal.UsuarioActivoId = id;
            FijarNombre(_servicio!.NombrePiloto(id));
        }

        private void FijarNombre(string nombre)
        {
            NombrePiloto = nombre;
            GestorEstadoGlobal.NombrePilotoActivo = nombre;
            NombrePilotoCambiado?.Invoke(nombre);
        }

        private object EstadoSesion(string mensaje)
        {
            if (UsuarioActivo.HasValue)
            {
                return new
                {
                    tipo = "estadoSesion",
                    sesion = "iniciada",
                    mensaje,
                    perfil = _servicio!.ObtenerPerfil(UsuarioActivo.Value),
                    cuentas = _servicio.ListarCuentas(),
                    hayCuentas = _servicio.CantidadCuentas() > 0,
                    catalogo = CatalogoJuego.TablaPrecios(),
                    rutaBaseDatos = _rutaBaseDatos
                };
            }
            return new
            {
                tipo = "estadoSesion",
                sesion = "requerida",
                mensaje,
                cuentas = _servicio!.ListarCuentas(),
                hayCuentas = _servicio.CantidadCuentas() > 0,
                catalogo = CatalogoJuego.TablaPrecios(),
                rutaBaseDatos = _rutaBaseDatos
            };
        }

        // "Mantener la sesión iniciada": token aleatorio en la carpeta del usuario de Windows;
        // la base de datos solo guarda su hash.
        private string? LeerToken()
        {
            try { return File.Exists(_rutaTokenSesion) ? File.ReadAllText(_rutaTokenSesion).Trim() : null; } catch { return null; }
        }

        private void GuardarToken(string token)
        {
            try { File.WriteAllText(_rutaTokenSesion, token); } catch { }
        }

        private void BorrarToken()
        {
            try { if (File.Exists(_rutaTokenSesion)) File.Delete(_rutaTokenSesion); } catch { }
        }

        public void Dispose() => _bd?.Dispose();
    }
}
