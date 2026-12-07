using System.Data;
using Microsoft.Data.SqlClient;
using HU_13_Daily_Scrum.Models;

namespace HU_13_Daily_Scrum.Data;

// Todas las lecturas y cambios de la Daily pasan por procedimientos almacenados.
// Las reglas (5 a 15 minutos, plan A/B/C, solo la Daily de hoy, integrante del proyecto...)
// se validan dentro de cada SP, así se cumplen aunque llamen desde otro lado.
public class DailyRepository
{
    private readonly string _connectionString;

    public DailyRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    // ----------------------------- Consultas -----------------------------

    public Task<List<SprintDaily>> ListarSprintsAsync(int idUsuario, bool esGestion)
        => LeerListaAsync("sp_ListarSprintsDaily", r => new SprintDaily
        {
            IdSprint = Entero(r, "id_sprint"),
            IdProyecto = Entero(r, "id_proyecto"),
            NombreProyecto = Texto(r, "nombre_proyecto"),
            Nombre = Texto(r, "nombre"),
            Estado = Texto(r, "estado"),
            FechaInicio = Fecha(r, "fecha_inicio"),
            FechaFin = Fecha(r, "fecha_fin")
        }, ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    public Task<List<Daily>> ListarDailiesAsync(int idSprint)
        => LeerListaAsync("sp_ListarDailiesSprint", r => new Daily
        {
            IdDaily = Entero(r, "id_daily"),
            IdSprint = Entero(r, "id_sprint"),
            Fecha = Fecha(r, "fecha"),
            Hora = Texto(r, "hora"),
            DuracionMin = Entero(r, "duracion_min"),
            Plan = Texto(r, "plan_daily").Trim(),
            IdFacilitador = EnteroONulo(r, "id_facilitador"),
            Facilitador = Texto(r, "facilitador"),
            Estado = Texto(r, "estado"),
            Minuta = r.IsDBNull("minuta") ? null : r.GetString("minuta"),
            Actualizaciones = Entero(r, "actualizaciones"),
            Asistentes = Entero(r, "asistentes"),
            TotalEquipo = Entero(r, "total_equipo"),
            DuracionReal = EnteroONulo(r, "duracion_real"),
            SegundosEnCurso = EnteroONulo(r, "segundos_en_curso"),
            ImpedimentosNuevos = Entero(r, "impedimentos_nuevos"),
            Ausencias = Entero(r, "ausencias")
        }, ("@id_sprint", idSprint));

    public Task<List<ActualizacionDaily>> ListarActualizacionesAsync(int idDaily)
        => LeerListaAsync("sp_ListarActualizacionesDaily", r => new ActualizacionDaily
        {
            IdAct = Entero(r, "id_act"),
            IdUsuario = Entero(r, "id_usuario"),
            Nombre = Texto(r, "nombre"),
            QueTermine = Texto(r, "que_termine"),
            QueHareHoy = Texto(r, "que_hare_hoy"),
            Impedimento = r.IsDBNull("impedimento") ? null : r.GetString("impedimento"),
            EnviadoEn = r.GetDateTime("enviado_en")
        }, ("@id_daily", idDaily));

    public Task<List<IntegranteDaily>> ListarEquipoAsync(int idDaily)
        => LeerListaAsync("sp_ListarEquipoDaily", r => new IntegranteDaily
        {
            IdUsuario = Entero(r, "id_usuario"),
            Nombre = Texto(r, "nombre"),
            RolProyecto = Texto(r, "rol_proyecto"),
            EnvioActualizacion = r.GetBoolean("envio_actualizacion"),
            Asistio = r.IsDBNull("asistio") ? null : r.GetBoolean("asistio"),
            AvisoAusencia = r.GetBoolean("aviso_ausencia"),
            MotivoAusencia = r.IsDBNull("motivo_ausencia") ? null : r.GetString("motivo_ausencia")
        }, ("@id_daily", idDaily));

    // ------------------------------ Cambios ------------------------------

    public Task<ResultadoOperacion> ProgramarAsync(int idSprint, TimeSpan hora, int duracion, string plan, string dias, int idUsuario)
        => EjecutarAsync("sp_ProgramarDailies",
            ("@id_sprint", idSprint), ("@hora", hora), ("@duracion", duracion),
            ("@plan", plan), ("@dias", dias), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> EditarAsync(int idDaily, TimeSpan hora, int duracion, string plan, int idUsuario)
        => EjecutarAsync("sp_EditarDaily",
            ("@id_daily", idDaily), ("@hora", hora), ("@duracion", duracion), ("@plan", plan), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> CancelarAsync(int idDaily, string motivo, int idUsuario)
        => EjecutarAsync("sp_CancelarDaily", ("@id_daily", idDaily), ("@motivo", motivo), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> IniciarAsync(int idDaily, int idUsuario)
        => EjecutarAsync("sp_IniciarDaily", ("@id_daily", idDaily), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> EnviarActualizacionAsync(int idDaily, int idUsuario, string queTermine, string queHareHoy, string? impedimento)
        => EjecutarAsync("sp_EnviarActualizacionDaily",
            ("@id_daily", idDaily), ("@id_usuario", idUsuario),
            ("@que_termine", queTermine), ("@que_hare_hoy", queHareHoy), ("@impedimento", impedimento));

    public Task<ResultadoOperacion> AvisarAusenciaAsync(int idDaily, int idUsuario, string motivo)
        => EjecutarAsync("sp_AvisarAusenciaDaily", ("@id_daily", idDaily), ("@id_usuario", idUsuario), ("@motivo", motivo));

    public Task<ResultadoOperacion> RetirarAusenciaAsync(int idDaily, int idUsuario)
        => EjecutarAsync("sp_RetirarAusenciaDaily", ("@id_daily", idDaily), ("@id_usuario", idUsuario));

    // Finalizar = asistencia de cada integrante + minuta, en UNA transacción:
    // si algo falla (por ejemplo, falta la minuta) no queda nada a medias.
    public async Task<ResultadoOperacion> FinalizarAsync(int idDaily, IReadOnlyCollection<int> asistentes, string minuta, int idUsuario)
    {
        var equipo = await ListarEquipoAsync(idDaily);

        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        using var tx = (SqlTransaction)await conn.BeginTransactionAsync();
        try
        {
            foreach (var integrante in equipo)
            {
                var r = await EjecutarAsync(conn, tx, "sp_GuardarAsistenciaDaily",
                    ("@id_daily", idDaily), ("@id_miembro", integrante.IdUsuario),
                    ("@asistio", asistentes.Contains(integrante.IdUsuario)));
                if (!r.Exito) { await tx.RollbackAsync(); return r; }
            }

            var fin = await EjecutarAsync(conn, tx, "sp_FinalizarDaily",
                ("@id_daily", idDaily), ("@minuta", minuta), ("@id_usuario", idUsuario));
            if (!fin.Exito) { await tx.RollbackAsync(); return fin; }

            await tx.CommitAsync();
            return fin;
        }
        catch
        {
            await tx.RollbackAsync();
            throw;
        }
    }

    // ----------------------------- Auxiliares ----------------------------

    private async Task<List<T>> LeerListaAsync<T>(string sp, Func<SqlDataReader, T> leer, params (string Nombre, object? Valor)[] parametros)
    {
        var lista = new List<T>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand(sp, conn) { CommandType = CommandType.StoredProcedure };
        foreach (var (nombre, valor) in parametros)
            cmd.Parameters.AddWithValue(nombre, valor ?? DBNull.Value);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            lista.Add(leer(reader));
        return lista;
    }

    private async Task<ResultadoOperacion> EjecutarAsync(string sp, params (string Nombre, object? Valor)[] parametros)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        return await EjecutarAsync(conn, null, sp, parametros);
    }

    private static async Task<ResultadoOperacion> EjecutarAsync(SqlConnection conn, SqlTransaction? tx, string sp, params (string Nombre, object? Valor)[] parametros)
    {
        using var cmd = new SqlCommand(sp, conn, tx) { CommandType = CommandType.StoredProcedure };
        foreach (var (nombre, valor) in parametros)
            cmd.Parameters.AddWithValue(nombre, valor ?? DBNull.Value);

        using var reader = await cmd.ExecuteReaderAsync();
        if (await reader.ReadAsync())
        {
            return new ResultadoOperacion
            {
                Exito = Entero(reader, "exito") == 1,
                Mensaje = Texto(reader, "mensaje")
            };
        }
        return new ResultadoOperacion { Exito = false, Mensaje = "Error desconocido" };
    }

    // Convierte cualquier número (int, smallint, tinyint, decimal) a int
    private static int Entero(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? 0 : Convert.ToInt32(reader.GetValue(reader.GetOrdinal(columna)));

    private static int? EnteroONulo(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? null : Convert.ToInt32(reader.GetValue(reader.GetOrdinal(columna)));

    // Si la BD trae NULL en un texto, se devuelve "" y no se cae
    private static string Texto(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? "" : Convert.ToString(reader.GetValue(reader.GetOrdinal(columna))) ?? "";

    // Fechas como texto yyyy-MM-dd: así no cambian de día por la zona horaria del navegador
    private static string Fecha(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? "" : reader.GetDateTime(reader.GetOrdinal(columna)).ToString("yyyy-MM-dd");
}
