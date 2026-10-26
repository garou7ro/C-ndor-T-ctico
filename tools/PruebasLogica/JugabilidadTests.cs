using System.Text.Json;
using CondorTactico.Datos;

internal static class JugabilidadTests
{
    public static int Ejecutar()
    {
        var pruebas = new (string Nombre, Action Ejecutar)[]
        {
            ("invitado entra sin cuenta, persiste al reiniciar y no tiene credenciales", () => ConDatos((bd,s,id,ruta) =>
            {
                using(var a=new ControladorDatosJuego(ruta,ruta+".token"))
                {
                    var sesion=Respuesta(a.Procesar("solicitarEstadoInicial",Json("{}"))!);
                    Check(sesion.GetProperty("sesion").GetString()=="iniciada" && sesion.GetProperty("perfil").GetProperty("invitado").GetBoolean(),"entrada bloqueada");
                    a.Procesar("registrarResultadoPartida",Resultado(false));
                    id=a.UsuarioActivo!.Value;
                }
                using var b=new ControladorDatosJuego(ruta,ruta+".token");
                var otra=Respuesta(b.Procesar("solicitarEstadoInicial",Json("{}"))!);
                Check(b.UsuarioActivo==id && otra.GetProperty("perfil").GetProperty("partidas").GetInt32()==1,"invitado no persistente");
                Check(s.CantidadCuentas()==1,"invitado contado como cuenta registrada");
                string usuario=bd.Escalar<string>("SELECT usuario FROM usuarios WHERE invitado=1;");
                Check(!s.IniciarSesion(usuario,"").Ok,"invitado admite contraseña vacía");
            })),
            ("nombre inicial invitado diferencia equipos y se mantiene con su progreso", () => ConDatos((bd,s,_,ruta) =>
            {
                long id=s.ObtenerOCrearInvitado();
                string nombre=s.NombrePiloto(id);
                Check(System.Text.RegularExpressions.Regex.IsMatch(nombre,"^Cóndor-[0-9A-F]{8}$"),"nombre inicial común entre equipos");
                Check(s.ObtenerOCrearInvitado()==id && s.NombrePiloto(id)==nombre,"nombre cambia al reabrir");
                bd.Ejecutar("UPDATE usuarios SET nombre_piloto=$p0 WHERE id=$p1;","Cóndor invitado",id);
                int monedas=Perfil(s,id).GetProperty("monedas").GetInt32();
                Check(s.ObtenerOCrearInvitado()==id && s.NombrePiloto(id)!="Cóndor invitado","no migra nombre antiguo");
                Check(Perfil(s,id).GetProperty("monedas").GetInt32()==monedas,"migración altera saldo");
                bd.Ejecutar("UPDATE usuarios SET nombre_piloto=$p0 WHERE id=$p1;","Mi piloto",id);
                s.ObtenerOCrearInvitado();
                Check(s.NombrePiloto(id)=="Mi piloto","sobrescribe nombre personalizado");
            })),
            ("registrar convierte invitado sin perder inventario, contratos ni configuraciones", () => ConDatos((bd,s,_,ruta) =>
            {
                long invitado=s.ObtenerOCrearInvitado();
                s.ElegirContrato(invitado,"CONTRATO_PRECISION");
                s.RegistrarPartida(invitado,Resultado(true,extra:new { disparos=20,impactos=10,tiempoMisionSegundos=60 }));
                s.GuardarLoadout(invitado,1,"Mis alas","NAVE_F35","SKIN_ESTANDAR","PODER_EMP");
                var antes=Perfil(s,invitado);
                var convertido=s.Registrar("convertido","clave123","NUEVO",invitadoId:invitado);
                var despues=Perfil(s,invitado);
                Check(convertido.Ok && convertido.UsuarioId==invitado && !s.EsInvitado(invitado),"no convirtió la identidad");
                foreach(string clave in new[]{"monedas","xp","partidas","comprados","maestria","contratos","loadouts"}) Check(antes.GetProperty(clave).GetRawText()==despues.GetProperty(clave).GetRawText(),"se perdió "+clave);
                Check(s.IniciarSesion("convertido","clave123").UsuarioId==invitado,"nueva cuenta no autentica");
                Check(s.ObtenerOCrearInvitado()!=invitado,"cuenta convertida sigue siendo invitado");
            })),
            ("invitado no puede obtener MMR aunque lo solicite el cliente", () => ConDatos((bd,s,_,_) =>
            {
                long invitado=s.ObtenerOCrearInvitado();
                var res=Resultado(true,"Multijugador_1v1",new { competitivo=new {clasificatoria=true,rivales=new[]{1000}} });
                var datos=JsonSerializer.SerializeToElement(s.RegistrarPartida(invitado,res));
                Check(!datos.GetProperty("clasificatoria").GetBoolean() && bd.Escalar<int>("SELECT mmr FROM perfiles WHERE usuario_id=$p0;",invitado)==1000,"invitado clasificado");
            })),
            ("maestría exige desafíos diferentes y desbloquea solo cosmético", () => ConDatos((bd,s,id,_) =>
            {
                for(int i=0;i<3;i++) s.RegistrarPartida(id,Resultado(true));
                Check(Perfil(s,id).GetProperty("maestria").GetProperty("NAVE_CONDOR_X").GetProperty("xp").GetInt32()==1,"victorias repetidas farmearon maestría");
                Check(!s.Comprar(id,"SKIN_MAESTRIA_CONDOR_X").Ok,"cosmético comprado sin desafío");
                s.RegistrarPartida(id,Resultado(false,extra:new { disparos=20,impactos=10,tiempoMisionSegundos=60 }));
                var maestria=Perfil(s,id).GetProperty("maestria").GetProperty("NAVE_CONDOR_X");
                Check(maestria.GetProperty("xp").GetInt32()==3 && maestria.GetProperty("desbloqueado").GetBoolean(),"desafíos no desbloquearon maestría");
                Check(bd.Escalar<int>("SELECT COUNT(*) FROM inventario WHERE usuario_id=$p0 AND articulo_id='SKIN_MAESTRIA_CONDOR_X';",id)==1,"cosmético no entregado");
                Check(bd.Escalar<int>("SELECT COUNT(*) FROM mejoras_nave WHERE usuario_id=$p0;",id)==0,"maestría alteró potencia");
            })),
            ("contrato elegido progresa sin calendario y se cobra una sola vez", () => ConDatos((bd,s,id,_) =>
            {
                var objetivo=new { disparos=20,impactos=10 };
                s.RegistrarPartida(id,Resultado(false,extra:objetivo));
                Check(s.ElegirContrato(id,"CONTRATO_PRECISION").Ok,"contrato no elegible");
                var primero=Resultado(false,extra:objetivo); s.RegistrarPartida(id,primero); s.RegistrarPartida(id,primero);
                Check(Contrato(s,id,"CONTRATO_PRECISION").GetProperty("progreso").GetInt32()==1,"replay progresó contrato");
                int saldo=bd.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;",id);
                var segundo=Resultado(false,extra:objetivo); s.RegistrarPartida(id,segundo);
                Check(Contrato(s,id,"CONTRATO_PRECISION").GetProperty("completo").GetBoolean(),"no completó contrato");
                Check(bd.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;",id)==saldo+60+300,"premio de contrato incorrecto");
                s.RegistrarPartida(id,segundo);
                Check(!s.ElegirContrato(id,"CONTRATO_PRECISION").Ok,"contrato completado reutilizable");
            })),
            ("tres loadouts validan propiedad y sobreviven a nueva conexión", () => ConDatos((bd,s,id,ruta) =>
            {
                Check(!s.GuardarLoadout(id,4,"Malo","NAVE_F35","SKIN_ESTANDAR","PODER_EMP").Ok,"cuarto slot permitido");
                Check(!s.GuardarLoadout(id,1,"Ajeno","NAVE_B2","SKIN_ESTANDAR","PODER_EMP").Ok,"equipo ajeno permitido");
                for(int slot=1;slot<=3;slot++) Check(s.GuardarLoadout(id,slot,"Equipo "+slot,slot==2?"NAVE_F35":"NAVE_CONDOR_X","SKIN_ESTANDAR","PODER_EMP").Ok,"no guardó slot");
                using var otra=new BaseDatosJuego(ruta); var servicio=new ServicioJugadores(otra);
                Check(servicio.EquiparLoadout(id,2).Ok && (string)servicio.ObtenerPerfil(id)["aeronaveEquipada"]! == "NAVE_F35","loadout no persistió");
                Check(Perfil(servicio,id).GetProperty("loadouts").GetArrayLength()==3,"cantidad de slots incorrecta");
            })),
            ("expedición de tres etapas exige elecciones y evita progreso tardío", () => ConDatos((bd,s,id,_) =>
            {
                Check(s.IniciarExpedicion(id,Json("{}")).Ok,"no inició expedición");
                string expedicion=Perfil(s,id).GetProperty("expedicion").GetProperty("id").GetString()!;
                var etapa1=Resultado(true,extra:new{nivelCampana=1,expedicionId=expedicion}); s.RegistrarPartida(id,etapa1); s.RegistrarPartida(id,etapa1);
                var estado=Perfil(s,id).GetProperty("expedicion");
                Check(estado.GetProperty("etapa").GetInt32()==1 && estado.GetProperty("pendienteEleccion").GetBoolean(),"etapa duplicada");
                Check(!s.ElegirVentajaExpedicion(id,"inventada").Ok && s.ElegirVentajaExpedicion(id,"riesgo").Ok,"elección inválida aceptada");
                s.RegistrarPartida(id,Resultado(true,extra:new{nivelCampana=2,expedicionId="otra"}));
                Check(Perfil(s,id).GetProperty("expedicion").GetProperty("etapa").GetInt32()==1,"resultado de otra ruta avanzó etapa");
                var etapa2=JsonSerializer.SerializeToElement(s.RegistrarPartida(id,Resultado(true,extra:new{nivelCampana=2,expedicionId=expedicion})));
                Check(etapa2.GetProperty("monedasGanadas").GetInt32()==600,"riesgo no aplicó su premio");
                Check(s.ElegirVentajaExpedicion(id,"reparar").Ok,"segunda elección bloqueada");
                var etapa3=Resultado(true,extra:new{nivelCampana=3,expedicionId=expedicion});
                var fin=JsonSerializer.SerializeToElement(s.RegistrarPartida(id,etapa3));
                Check(fin.GetProperty("jugabilidad").GetProperty("premioExpedicion").GetInt32()==500,"sin premio final");
                estado=Perfil(s,id).GetProperty("expedicion");
                Check(!estado.GetProperty("activa").GetBoolean() && estado.GetProperty("completada").GetBoolean(),"ruta no completada");
                int saldo=bd.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;",id);s.RegistrarPartida(id,etapa3);
                Check(bd.Escalar<int>("SELECT monedas FROM perfiles WHERE usuario_id=$p0;",id)==saldo,"premio final duplicado");
            })),
            ("práctica prestada no concede progreso y prólogo puede omitirse", () => ConDatos((bd,s,id,_) =>
            {
                s.ElegirContrato(id,"CONTRATO_PRECISION");
                s.RegistrarPartida(id,Resultado(true,extra:new{practicaAvion=true,disparos=20,impactos=20,tiempoMisionSegundos=60,prologo=true}));
                var p=Perfil(s,id);
                Check(p.GetProperty("monedas").GetInt32()==600 && p.GetProperty("partidas").GetInt32()==0 && p.GetProperty("maestria").GetProperty("NAVE_CONDOR_X").GetProperty("xp").GetInt32()==0,"práctica concedió progreso");
                Check(!p.GetProperty("prologoCompletado").GetBoolean(),"práctica completó prólogo");
                s.MarcarPrologo(id);
                Check(Perfil(s,id).GetProperty("prologoCompletado").GetBoolean(),"no persistió omitir prólogo");
            })),
            ("informe de eventos persiste y limita datos malformados", () => ConDatos((bd,s,id,_) =>
            {
                var eventos=Enumerable.Range(0,100).Select(i=>new{tipo="impacto",categoria="meteoro",cantidad=999999,segundo=i}).ToArray();
                s.RegistrarPartida(id,Resultado(false,extra:new{eventos,metricas=new{danioPorCategoria=new{laser=12,meteoro=5,malo="texto"},poderesUsados=1}}));
                var historial=JsonSerializer.SerializeToElement(s.Historial(id,1))[0].GetProperty("informe");
                Check(historial.GetProperty("eventos").GetArrayLength()==64 && historial.GetProperty("danioPorCategoria").GetProperty("laser").GetInt32()==12,"informe no conservado");
                Check(!historial.GetProperty("danioPorCategoria").TryGetProperty("malo",out var desconocido),"tipo inválido aceptado");
            })),
            ("migración dos a tres conserva cuenta, token y economía", () =>
            {
                string ruta=Ruta();
                try
                {
                    long id;string token;
                    using(var bd=new BaseDatosJuego(ruta))
                    {
                        var s=new ServicioJugadores(bd);id=s.Registrar("migrado","clave123","MIGRADO").UsuarioId;token=s.CrearTokenSesion(id);
                        bd.Ejecutar("UPDATE perfiles SET monedas=1234 WHERE usuario_id=$p0;",id);
                        bd.Ejecutar("DROP TABLE datos_jugabilidad; DROP TABLE maestria_avion; DROP TABLE contratos_juego; DROP TABLE loadouts; DROP INDEX ix_invitado_local; ALTER TABLE usuarios DROP COLUMN invitado; ALTER TABLE partidas DROP COLUMN informe_json; PRAGMA user_version=2;");
                    }
                    using(var bd=new BaseDatosJuego(ruta))
                    {
                        var s=new ServicioJugadores(bd);
                        Check(s.ValidarTokenSesion(token)==id && (int)s.ObtenerPerfil(id)["monedas"]! ==1234 && !s.EsInvitado(id),"migración cambió cuenta");
                    }
                }
                finally{Limpiar(ruta);}
            })
        };
        foreach (var prueba in pruebas) { prueba.Ejecutar(); Console.WriteLine("PASS " + prueba.Nombre); }
        return pruebas.Length;
    }
    private static void Check(bool c, string mensaje) { if (!c) throw new Exception(mensaje); }
    private static JsonElement Json(string s) { using var d = JsonDocument.Parse(s); return d.RootElement.Clone(); }
    private static JsonElement Respuesta(List<object> lista) => JsonSerializer.SerializeToElement(lista[0]);
    private static JsonElement Perfil(ServicioJugadores s, long id) => JsonSerializer.SerializeToElement(s.ObtenerPerfil(id));
    private static JsonElement Contrato(ServicioJugadores s, long id, string clave) => Perfil(s, id).GetProperty("contratos").EnumerateArray().First(c => c.GetProperty("id").GetString() == clave);
    private static JsonElement Resultado(bool victoria, string modalidad = "CampanaCasual", object? extra = null)
    {
        var campos = new Dictionary<string, object?> { ["partidaId"] = Guid.NewGuid().ToString("D"), ["modalidad"] = modalidad, ["victoria"] = victoria, ["nave"] = "NAVE_CONDOR_X", ["nivelCampana"] = 1 };
        if (extra != null) foreach (var p in JsonSerializer.SerializeToElement(extra).EnumerateObject()) campos[p.Name] = p.Value.Clone();
        return JsonSerializer.SerializeToElement(campos);
    }
    private static string Ruta() => Path.Combine(Path.GetTempPath(), "condor-jugabilidad-" + Guid.NewGuid() + ".db");
    private static void Limpiar(string ruta) { Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools(); foreach (string sufijo in new[] { "", "-wal", "-shm", ".token" }) if (File.Exists(ruta + sufijo)) File.Delete(ruta + sufijo); }
    private static void ConDatos(Action<BaseDatosJuego, ServicioJugadores, long, string> prueba)
    {
        string ruta = Ruta();
        try { using var bd = new BaseDatosJuego(ruta); var s = new ServicioJugadores(bd); long id = s.Registrar("prueba", "clave123", "PILOTO").UsuarioId; prueba(bd, s, id, ruta); }
        finally { Limpiar(ruta); }
    }
}
