using System.Data;
using System.Globalization;
using Microsoft.Data.SqlClient;
using HU_07_Tareas.Models;

namespace HU_07_Tareas.Data;

public class TareaRepository
{
    private readonly string _connectionString;

    public TareaRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    //Consultas

    public Task<List<SprintTarea>> ListarSprintsAsync()
        => ListarAsync("sp_ListarSprintsTarea", null, r => new SprintTarea
        {
            IdSprint = Entero(r, "id_sprint"),
            IdProyecto = Entero(r, "id_proyecto"),
            NombreProyecto = Texto(r, "nombre_proyecto"),
            Nombre = Texto(r, "nombre"),
            Estado = Texto(r, "estado"),
            FechaInicio = Fecha(r, "fecha_inicio"),
            FechaFin = Fecha(r, "fecha_fin")
        });

    //idResponsable
    public Task<List<Tarea>> ListarTareasAsync(int idSprint, int? idResponsable)
        => ListarAsync("sp_ListarTareasSprint", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_sprint", idSprint);
            cmd.Parameters.AddWithValue("@id_responsable", (object?)idResponsable ?? DBNull.Value);
        }, r => new Tarea
        {
            IdTarea = Entero(r, "id_tarea"),
            Codigo = Texto(r, "codigo"),
            Titulo = Texto(r, "titulo"),
            IdHistoria = Entero(r, "id_historia"),
            CodigoHistoria = Texto(r, "codigo_historia"),
            DescripcionHistoria = Texto(r, "descripcion_historia"),
            IdResponsable = r.IsDBNull(r.GetOrdinal("id_responsable")) ? null : Entero(r, "id_responsable"),
            Responsable = Texto(r, "responsable"),
            Estado = Texto(r, "estado"),
            EstimacionHoras = Entero(r, "estimacion_horas"),
            HorasReales = Decimal(r, "horas_reales"),
            HorasRestantes = Decimal(r, "horas_restantes"),
            FechaEntrega = FechaHora(r, "fecha_entrega"),
            FechaEntregaReal = FechaHora(r, "fecha_entrega_real"),
            PreavisoHoras = Entero(r, "preaviso_horas"),
            SituacionEntrega = Texto(r, "situacion_entrega"),
            Bloqueada = r.GetBoolean(r.GetOrdinal("bloqueada"))
        });

    public Task<List<HistoriaTarea>> ListarHistoriasAsync(int idSprint)
        => ListarAsync("sp_ListarHistoriasSprintTarea", cmd => cmd.Parameters.AddWithValue("@id_sprint", idSprint),
            r => new HistoriaTarea
            {
                IdHistoria = Entero(r, "id_historia"),
                Codigo = Texto(r, "codigo"),
                Descripcion = Texto(r, "descripcion"),
                Estado = Texto(r, "estado")
            });

    public Task<List<ResponsableTarea>> ListarResponsablesAsync(int idSprint)
        => ListarAsync("sp_ListarResponsablesSprint", cmd => cmd.Parameters.AddWithValue("@id_sprint", idSprint),
            r => new ResponsableTarea
            {
                IdUsuario = Entero(r, "id_usuario"),
                Nombre = Texto(r, "nombre"),
                Rol = Texto(r, "rol")
            });

    public Task<List<CambioTarea>> ListarHistorialAsync(int idSprint)
        => ListarAsync("sp_ListarHistorialTareasSprint", cmd => cmd.Parameters.AddWithValue("@id_sprint", idSprint),
            r => new CambioTarea
            {
                IdCambio = Entero(r, "id_cambio"),
                Codigo = Texto(r, "codigo"),
                Usuario = Texto(r, "usuario"),
                Accion = Texto(r, "accion"),
                Detalle = Texto(r, "detalle"),
                Fecha = FechaHora(r, "ocurrido_en") ?? ""
            });


    public Task<ResultadoOperacion> CrearAsync(int idSprint, int idHistoria, TareaDatos d, string estado, int idUsuario, bool esGestor)
        => EjecutarAsync("sp_CrearTarea", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_sprint", idSprint);
            cmd.Parameters.AddWithValue("@id_historia", idHistoria);
            AgregarDatos(cmd, d);
            cmd.Parameters.AddWithValue("@estado", estado);
            cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
            cmd.Parameters.Add("@es_gestor", SqlDbType.Bit).Value = esGestor;
        });

    public Task<ResultadoOperacion> EditarAsync(int idTarea, TareaDatos d, int idUsuario, bool esGestor)
        => EjecutarAsync("sp_EditarTarea", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_tarea", idTarea);
            AgregarDatos(cmd, d);
            cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
            cmd.Parameters.Add("@es_gestor", SqlDbType.Bit).Value = esGestor;
        });

    public Task<ResultadoOperacion> ActualizarAvanceAsync(int idTarea, AvanceDatos a, int idUsuario, bool esGestor)
        => EjecutarAsync("sp_ActualizarAvanceTarea", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_tarea", idTarea);
            cmd.Parameters.AddWithValue("@estado", a.Estado);
            cmd.Parameters.Add(Horas("@horas_restantes", a.HorasRestantes));
            cmd.Parameters.Add(Horas("@horas_reales", a.HorasReales));
            cmd.Parameters.AddWithValue("@evidencia", (object?)a.Evidencia ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@comentario", (object?)a.Comentario ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
            cmd.Parameters.Add("@es_gestor", SqlDbType.Bit).Value = esGestor;
        });

    public Task<ResultadoOperacion> EliminarAsync(int idTarea, int idUsuario)
        => EjecutarAsync("sp_EliminarTarea", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_tarea", idTarea);
            cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
        });

    //Auxiliares

    private static void AgregarDatos(SqlCommand cmd, TareaDatos d)
    {
        cmd.Parameters.AddWithValue("@titulo", d.Titulo);
        cmd.Parameters.AddWithValue("@id_responsable", d.IdResponsable);
        cmd.Parameters.AddWithValue("@estimacion_horas", d.EstimacionHoras);
        var entrega = cmd.Parameters.Add("@fecha_entrega", SqlDbType.DateTime2);
        entrega.Value = (object?)d.FechaEntrega ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@preaviso_horas", d.PreavisoHoras);
    }

    private static SqlParameter Horas(string nombre, decimal valor)
        => new(nombre, SqlDbType.Decimal) { Precision = 5, Scale = 1, Value = valor };

    private async Task<List<T>> ListarAsync<T>(string sp, Action<SqlCommand>? parametros, Func<SqlDataReader, T> leer)
    {
        var lista = new List<T>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand(sp, conn) { CommandType = CommandType.StoredProcedure };
        parametros?.Invoke(cmd);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            lista.Add(leer(reader));
        return lista;
    }

    private async Task<ResultadoOperacion> EjecutarAsync(string sp, Action<SqlCommand> parametros)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand(sp, conn) { CommandType = CommandType.StoredProcedure };
        parametros(cmd);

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

    private static int Entero(SqlDataReader r, string columna)
        => r.IsDBNull(r.GetOrdinal(columna)) ? 0 : Convert.ToInt32(r.GetValue(r.GetOrdinal(columna)));

    private static decimal Decimal(SqlDataReader r, string columna)
        => r.IsDBNull(r.GetOrdinal(columna)) ? 0m : Convert.ToDecimal(r.GetValue(r.GetOrdinal(columna)));

    private static string Texto(SqlDataReader r, string columna)
        => r.IsDBNull(r.GetOrdinal(columna)) ? "" : r.GetString(r.GetOrdinal(columna));

    private static string Fecha(SqlDataReader r, string columna)
        => r.IsDBNull(r.GetOrdinal(columna))
            ? ""
            : r.GetDateTime(r.GetOrdinal(columna)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static string? FechaHora(SqlDataReader r, string columna)
        => r.IsDBNull(r.GetOrdinal(columna))
            ? null
            : r.GetDateTime(r.GetOrdinal(columna)).ToString("yyyy-MM-dd'T'HH:mm", CultureInfo.InvariantCulture);
}

public record TareaDatos(string Titulo, int IdResponsable, int EstimacionHoras, DateTime? FechaEntrega, int PreavisoHoras);

public record AvanceDatos(string Estado, decimal HorasRestantes, decimal HorasReales, string? Evidencia, string? Comentario);
