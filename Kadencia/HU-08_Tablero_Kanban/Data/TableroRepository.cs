using System.Data;
using Microsoft.Data.SqlClient;
using HU_08_Tablero_Kanban.Models;

namespace HU_08_Tablero_Kanban.Data;

// El tablero lee y mueve tareas con procedimientos almacenados.
// Las reglas (dueño de la tarea, límite WIP, Sprint en curso, impedimentos) están en los SP.
public class TableroRepository
{
    private readonly string _connectionString;

    public TableroRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    public Task<List<SprintTablero>> ListarSprintsAsync(int idUsuario, bool esGestion)
        => LeerListaAsync("sp_ListarSprintsTablero", r => new SprintTablero
        {
            IdSprint = Entero(r, "id_sprint"),
            IdProyecto = Entero(r, "id_proyecto"),
            NombreProyecto = Texto(r, "nombre_proyecto"),
            Nombre = Texto(r, "nombre"),
            Estado = Texto(r, "estado"),
            FechaInicio = Fecha(r, "fecha_inicio"),
            FechaFin = Fecha(r, "fecha_fin")
        }, ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    public Task<List<TarjetaTablero>> ListarTableroAsync(int idSprint)
        => LeerListaAsync("sp_ListarTableroSprint", r => new TarjetaTablero
        {
            IdTarea = Entero(r, "id_tarea"),
            Codigo = Texto(r, "codigo"),
            Titulo = Texto(r, "titulo"),
            IdHistoria = Entero(r, "id_historia"),
            CodigoHistoria = Texto(r, "codigo_historia"),
            TituloHistoria = Texto(r, "titulo_historia"),
            OrdenBacklog = Entero(r, "orden_backlog"),
            IdResponsable = EnteroONulo(r, "id_responsable"),
            Responsable = Texto(r, "responsable"),
            Estado = Texto(r, "estado"),
            EstimacionHoras = Decimal(r, "estimacion_horas"),
            HorasReales = Decimal(r, "horas_reales"),
            HorasRestantes = Decimal(r, "horas_restantes"),
            FechaEntrega = r.IsDBNull("fecha_entrega") ? null : r.GetDateTime(r.GetOrdinal("fecha_entrega")).ToString("yyyy-MM-dd HH:mm"),
            SituacionEntrega = Texto(r, "situacion_entrega"),
            Bloqueada = r.GetBoolean("bloqueada")
        }, ("@id_sprint", idSprint));

    public async Task<ResultadoOperacion> MoverAsync(int idTarea, string estado, int idUsuario, bool esGestor)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_MoverTareaTablero", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@id_tarea", idTarea);
        cmd.Parameters.AddWithValue("@estado", estado);
        cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
        cmd.Parameters.AddWithValue("@es_gestor", esGestor);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        if (await reader.ReadAsync())
            return new ResultadoOperacion { Exito = Entero(reader, "exito") == 1, Mensaje = Texto(reader, "mensaje") };
        return new ResultadoOperacion { Exito = false, Mensaje = "Error desconocido" };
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

    private static int Entero(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? 0 : Convert.ToInt32(reader.GetValue(reader.GetOrdinal(columna)));

    private static int? EnteroONulo(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? null : Convert.ToInt32(reader.GetValue(reader.GetOrdinal(columna)));

    private static decimal Decimal(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? 0 : Convert.ToDecimal(reader.GetValue(reader.GetOrdinal(columna)));

    private static string Texto(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? "" : Convert.ToString(reader.GetValue(reader.GetOrdinal(columna))) ?? "";

    private static string Fecha(SqlDataReader reader, string columna)
        => reader.IsDBNull(columna) ? "" : reader.GetDateTime(reader.GetOrdinal(columna)).ToString("yyyy-MM-dd");
}
