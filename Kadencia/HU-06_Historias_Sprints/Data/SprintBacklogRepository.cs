using System.Data;
using Microsoft.Data.SqlClient;
using HU_06_Historias_Sprints.Models;

namespace HU_06_Historias_Sprints.Data;

public class SprintBacklogRepository
{
    private readonly string _connectionString;

    public SprintBacklogRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    // ----------------------------- Consultas -----------------------------

    public async Task<List<Sprint>> ListarSprintsAsync(int? idProyecto)
    {
        var lista = new List<Sprint>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ListarSprints", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@id_proyecto", (object?)idProyecto ?? DBNull.Value);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            lista.Add(LeerSprint(reader));
        return lista;
    }

    public async Task<Sprint?> ObtenerSprintAsync(int idSprint)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ObtenerSprint", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@id_sprint", idSprint);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() ? LeerSprint(reader) : null;
    }

    public Task<List<HistoriaSprint>> ListarHistoriasSprintAsync(int idSprint)
        => ListarHistoriasAsync("sp_ListarHistoriasSprint", idSprint);

    public Task<List<HistoriaSprint>> ListarHistoriasDisponiblesAsync(int idSprint)
        => ListarHistoriasAsync("sp_ListarHistoriasDisponiblesSprint", idSprint);

    // ------------------------------ Cambios ------------------------------
    // Las reglas de negocio (estado "Lista", capacidad, un solo Sprint activo...)
    // se validan dentro de cada SP, así se cumplen aunque llamen desde otro lado.

    public Task<ResultadoOperacion> AgregarHistoriaAsync(int idSprint, int idHistoria, int idUsuario)
        => EjecutarAsync("sp_AgregarHistoriaSprint",
            ("@id_sprint", idSprint), ("@id_historia", idHistoria), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> QuitarHistoriaAsync(int idSprint, int idHistoria, int idUsuario)
        => EjecutarAsync("sp_QuitarHistoriaSprint",
            ("@id_sprint", idSprint), ("@id_historia", idHistoria), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> ConfirmarCompromisoAsync(int idSprint, int idUsuario)
        => EjecutarAsync("sp_ConfirmarCompromisoSprint",
            ("@id_sprint", idSprint), ("@id_usuario", idUsuario));

    // ----------------------------- Auxiliares ----------------------------

    private async Task<List<HistoriaSprint>> ListarHistoriasAsync(string sp, int idSprint)
    {
        var lista = new List<HistoriaSprint>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand(sp, conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@id_sprint", idSprint);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            lista.Add(new HistoriaSprint
            {
                IdHistoria = Entero(reader, "id_historia"),
                Codigo = Texto(reader, "codigo"),
                Descripcion = Texto(reader, "descripcion"),
                Prioridad = reader.IsDBNull("prioridad") ? null : reader.GetString("prioridad"),
                Estimacion = reader.IsDBNull("estimacion") ? null : Entero(reader, "estimacion"),
                Estado = Texto(reader, "estado"),
                CantidadCriterios = Entero(reader, "cantidad_criterios"),
                Seleccionable = reader.GetBoolean("seleccionable"),
                Motivo = reader.IsDBNull("motivo") ? null : reader.GetString("motivo")
            });
        }
        return lista;
    }

    private async Task<ResultadoOperacion> EjecutarAsync(string sp, params (string Nombre, int Valor)[] parametros)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand(sp, conn) { CommandType = CommandType.StoredProcedure };
        foreach (var (nombre, valor) in parametros)
            cmd.Parameters.AddWithValue(nombre, valor);

        await conn.OpenAsync();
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

    private static Sprint LeerSprint(SqlDataReader reader) => new()
    {
        IdSprint = Entero(reader, "id_sprint"),
        IdProyecto = Entero(reader, "id_proyecto"),
        NombreProyecto = Texto(reader, "nombre_proyecto"),
        Nombre = Texto(reader, "nombre"),
        Objetivo = Texto(reader, "objetivo"),
        FechaInicio = reader.GetDateTime("fecha_inicio"),
        FechaFin = reader.GetDateTime("fecha_fin"),
        Capacidad = Entero(reader, "capacidad"),
        Estado = Texto(reader, "estado"),
        CompromisoConfirmado = reader.GetBoolean("compromiso_confirmado"),
        FechaCompromiso = reader.IsDBNull("fecha_compromiso") ? null : reader.GetDateTime("fecha_compromiso"),
        PuntosComprometidos = Entero(reader, "puntos_comprometidos"),
        CantidadHistorias = Entero(reader, "cantidad_historias")
    };

    // Convierte cualquier número (int, smallint, tinyint, decimal) a int
    private static int Entero(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? 0 : Convert.ToInt32(reader.GetValue(reader.GetOrdinal(columna)));

    // Evita el error de la HU-01: si la BD trae NULL en un texto, se devuelve "" y no se cae
    private static string Texto(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? "" : reader.GetString(columna);
}
