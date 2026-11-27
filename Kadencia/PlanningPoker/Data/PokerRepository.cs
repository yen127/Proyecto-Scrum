using System.Data;
using Microsoft.Data.SqlClient;
using PlanningPoker.Models;

namespace PlanningPoker.Data;

public class PokerRepository
{
    private readonly string _connectionString;

    public PokerRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    //Consultas

    public Task<List<ProyectoPoker>> ListarProyectosAsync(int idUsuario)
        => ListarAsync("sp_ListarProyectosPoker", r => new ProyectoPoker
        {
            IdProyecto = Entero(r, "id_proyecto"),
            Codigo = Texto(r, "codigo"),
            Nombre = Texto(r, "nombre"),
            Estado = Texto(r, "estado"),
            MiRol = Texto(r, "mi_rol"),
            PuedeFacilitar = Bool(r, "puede_facilitar"),
            Developers = Entero(r, "developers"),
            SesionesAbiertas = Entero(r, "sesiones_abiertas")
        }, ("@id_usuario", idUsuario));

    public Task<List<HistoriaPoker>> ListarHistoriasEstimablesAsync(int idProyecto)
        => ListarAsync("sp_ListarHistoriasEstimablesPoker", r => new HistoriaPoker
        {
            IdHistoria = Entero(r, "id_historia"),
            Codigo = Texto(r, "codigo"),
            Descripcion = Texto(r, "descripcion"),
            Prioridad = TextoNulo(r, "prioridad"),
            Estimacion = EnteroNulo(r, "estimacion"),
            Estado = Texto(r, "estado"),
            CantidadCriterios = Entero(r, "cantidad_criterios")
        }, ("@id_proyecto", idProyecto));

    public Task<List<SesionPoker>> ListarSesionesAsync(int idProyecto, int idUsuario)
        => ListarAsync("sp_ListarSesionesPoker", r => new SesionPoker
        {
            IdSesion = Entero(r, "id_sesion"),
            IdProyecto = Entero(r, "id_proyecto"),
            Nombre = Texto(r, "nombre"),
            Estado = Texto(r, "estado"),
            IdFacilitador = Entero(r, "id_facilitador"),
            Facilitador = Texto(r, "facilitador"),
            CreadaEn = Fecha(r, "creada_en"),
            CerradaEn = FechaNula(r, "cerrada_en"),
            TotalHistorias = Entero(r, "total_historias"),
            Estimadas = Entero(r, "estimadas")
        }, ("@id_proyecto", idProyecto), ("@id_usuario", idUsuario));

    //Estado completo de una sesión. Devuelve null si no existe o el usuario no puede verla.
    public async Task<EstadoSesionPoker?> ObtenerSesionAsync(int idSesion, int idUsuario)
    {
        var cabeceras = await ListarAsync("sp_ObtenerSesionPoker", LeerCabecera,
            ("@id_sesion", idSesion), ("@id_usuario", idUsuario));
        var estado = cabeceras.FirstOrDefault();
        if (estado is null) return null;

        var participantesTask = ListarAsync("sp_ListarParticipantesPoker", r => new ParticipantePoker
        {
            IdUsuario = Entero(r, "id_usuario"),
            Nombre = Texto(r, "nombre"),
            SoyYo = Bool(r, "soy_yo"),
            YaVoto = Bool(r, "ya_voto"),
            Valor = EnteroNulo(r, "valor")
        }, ("@id_sesion", idSesion), ("@id_usuario", idUsuario));

        var colaTask = ListarAsync("sp_ListarColaPoker", r => new ColaPoker
        {
            IdHistoria = Entero(r, "id_historia"),
            Codigo = Texto(r, "codigo"),
            Descripcion = Texto(r, "descripcion"),
            Orden = Entero(r, "orden"),
            Estado = Texto(r, "estado"),
            EstimacionFinal = EnteroNulo(r, "estimacion_final"),
            EstimacionActual = EnteroNulo(r, "estimacion_actual"),
            Rondas = Entero(r, "rondas")
        }, ("@id_sesion", idSesion), ("@id_usuario", idUsuario));

        Task<List<string>>? criteriosTask = null;
        Task<List<(int IdRonda, int Numero, string Usuario, int Valor)>>? previasTask = null;
        if (estado.Ronda is not null)
        {
            criteriosTask = ListarAsync("sp_ListarCriteriosPoker", r => Texto(r, "descripcion"),
                ("@id_historia", estado.Ronda.IdHistoria));
            previasTask = ListarAsync("sp_HistorialRondasPoker",
                r => (Entero(r, "id_ronda"), Entero(r, "numero"), Texto(r, "usuario"), Entero(r, "valor")),
                ("@id_sesion", idSesion), ("@id_historia", estado.Ronda.IdHistoria), ("@id_usuario", idUsuario));
        }

        estado.Cola = await colaTask;

        if (estado.Ronda is not null)
        {
            estado.Ronda.Participantes = await participantesTask;
            estado.Ronda.Criterios = await criteriosTask!;
            estado.RondasPrevias = (await previasTask!)
                .GroupBy(p => (p.IdRonda, p.Numero))
                .OrderBy(g => g.Key.Numero)
                .Select(g => new RondaPrevia
                {
                    IdRonda = g.Key.IdRonda,
                    Numero = g.Key.Numero,
                    Votos = g.Select(v => new VotoPrevio { Usuario = v.Usuario, Valor = v.Valor }).ToList(),
                    Promedio = Math.Round(g.Average(v => (double)v.Valor), 1)
                })
                .ToList();

            if (estado.Ronda.Estado == "Revelada")
                estado.Ronda.Resumen = Resumir(estado.Ronda.Participantes);
        }
        else
        {
            await participantesTask;   
        }

        return estado;
    }


    public Task<ResultadoOperacion> CrearSesionAsync(int idProyecto, string? nombre, string idsHistorias, int idUsuario)
        => EjecutarAsync("sp_CrearSesionPoker",
            ("@id_proyecto", idProyecto), ("@nombre", nombre), ("@ids_historias", idsHistorias), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> VotarAsync(int idRonda, int valor, int idUsuario)
        => EjecutarAsync("sp_VotarPoker", ("@id_ronda", idRonda), ("@valor", valor), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> RevelarAsync(int idRonda, int idUsuario)
        => EjecutarAsync("sp_RevelarVotosPoker", ("@id_ronda", idRonda), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> NuevaRondaAsync(int idRonda, int idUsuario)
        => EjecutarAsync("sp_NuevaRondaPoker", ("@id_ronda", idRonda), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> ConfirmarEstimacionAsync(int idRonda, int valor, int idUsuario)
        => EjecutarAsync("sp_ConfirmarEstimacionPoker", ("@id_ronda", idRonda), ("@valor", valor), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> SiguienteHistoriaAsync(int idSesion, int idUsuario)
        => EjecutarAsync("sp_SiguienteHistoriaPoker", ("@id_sesion", idSesion), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> OmitirHistoriaAsync(int idSesion, int idUsuario)
        => EjecutarAsync("sp_OmitirHistoriaPoker", ("@id_sesion", idSesion), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> CerrarSesionAsync(int idSesion, int idUsuario)
        => EjecutarAsync("sp_CerrarSesionPoker", ("@id_sesion", idSesion), ("@id_usuario", idUsuario));

    private static ResumenVotos? Resumir(List<ParticipantePoker> participantes)
    {
        var valores = participantes.Where(p => p.Valor.HasValue).Select(p => p.Valor!.Value).ToList();
        if (valores.Count == 0) return null;

        var promedio = valores.Average();
        var moda = valores.GroupBy(v => v)
                          .OrderByDescending(g => g.Count()).ThenByDescending(g => g.Key)
                          .First().Key;
        var sugerida = EstadoSesionPoker.BarajaValida
            .OrderBy(c => Math.Abs(c - promedio)).ThenByDescending(c => c)
            .First();

        return new ResumenVotos
        {
            Cantidad = valores.Count,
            Promedio = Math.Round(promedio, 1),
            Moda = moda,
            Minimo = valores.Min(),
            Maximo = valores.Max(),
            HayConsenso = valores.Min() == valores.Max(),
            Sugerida = sugerida
        };
    }

    private static EstadoSesionPoker LeerCabecera(SqlDataReader r)
    {
        var estado = new EstadoSesionPoker
        {
            IdSesion = Entero(r, "id_sesion"),
            IdProyecto = Entero(r, "id_proyecto"),
            NombreProyecto = Texto(r, "nombre_proyecto"),
            Nombre = Texto(r, "nombre"),
            Estado = Texto(r, "estado"),
            IdFacilitador = Entero(r, "id_facilitador"),
            Facilitador = Texto(r, "facilitador"),
            CreadaEn = Fecha(r, "creada_en"),
            CerradaEn = FechaNula(r, "cerrada_en"),
            EsFacilitador = Bool(r, "es_facilitador"),
            PuedoVotar = Bool(r, "puedo_votar")
        };

        //Sin ronda activa, las columnas de la ronda vienen en NULL
        if (!EsNulo(r, "id_ronda"))
        {
            estado.Ronda = new RondaActual
            {
                IdRonda = Entero(r, "id_ronda"),
                Numero = Entero(r, "numero_ronda"),
                Estado = Texto(r, "estado_ronda"),
                IdHistoria = Entero(r, "id_historia"),
                Codigo = Texto(r, "codigo"),
                Descripcion = Texto(r, "descripcion"),
                Prioridad = TextoNulo(r, "prioridad"),
                EstimacionActual = EnteroNulo(r, "estimacion_actual"),
                MiVoto = EnteroNulo(r, "mi_voto"),
                VotosEmitidos = Entero(r, "votos_emitidos"),
                TotalVotantes = Entero(r, "total_votantes")
            };
        }
        return estado;
    }

    private async Task<List<T>> ListarAsync<T>(string sp, Func<SqlDataReader, T> mapa,
        params (string Nombre, object? Valor)[] parametros)
    {
        var lista = new List<T>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand(sp, conn) { CommandType = CommandType.StoredProcedure };
        foreach (var (nombre, valor) in parametros)
            cmd.Parameters.AddWithValue(nombre, valor ?? DBNull.Value);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            lista.Add(mapa(reader));
        return lista;
    }

    private async Task<ResultadoOperacion> EjecutarAsync(string sp, params (string Nombre, object? Valor)[] parametros)
    {
        var filas = await ListarAsync(sp, r => new ResultadoOperacion
        {
            Exito = Entero(r, "exito") == 1,
            Mensaje = Texto(r, "mensaje"),
            Id = Entero(r, "id")
        }, parametros);
        return filas.FirstOrDefault() ?? new ResultadoOperacion { Exito = false, Mensaje = "Error desconocido" };
    }

    private static bool EsNulo(SqlDataReader r, string columna) => r.IsDBNull(r.GetOrdinal(columna));

    //Convierte cualquier número (int, smallint, tinyint, decimal) a int
    private static int Entero(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? 0 : Convert.ToInt32(r.GetValue(r.GetOrdinal(columna)));

    private static int? EnteroNulo(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToInt32(r.GetValue(r.GetOrdinal(columna)));

    private static bool Bool(SqlDataReader r, string columna)
        => !EsNulo(r, columna) && Convert.ToBoolean(r.GetValue(r.GetOrdinal(columna)));

    //Si la BD trae NULL en un texto se devuelve "" y no se cae
    private static string Texto(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? "" : Convert.ToString(r.GetValue(r.GetOrdinal(columna))) ?? "";

    private static string? TextoNulo(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToString(r.GetValue(r.GetOrdinal(columna)));

    private static DateTime Fecha(SqlDataReader r, string columna)
        => Convert.ToDateTime(r.GetValue(r.GetOrdinal(columna)));

    private static DateTime? FechaNula(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToDateTime(r.GetValue(r.GetOrdinal(columna)));
}
