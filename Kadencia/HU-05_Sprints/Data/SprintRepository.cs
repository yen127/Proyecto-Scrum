using System.Data;
using System.Globalization;
using Microsoft.Data.SqlClient;
using HU_05_Sprints.Models;

namespace HU_05_Sprints.Data;

public class SprintRepository
{
    private readonly string _connectionString;

    public SprintRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }


    public async Task<List<ProyectoSprint>> ListarProyectosAsync()
    {
        var lista = new List<ProyectoSprint>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ListarProyectosSprint", conn) { CommandType = CommandType.StoredProcedure };

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            lista.Add(new ProyectoSprint
            {
                IdProyecto = Entero(reader, "id_proyecto"),
                Codigo = Texto(reader, "codigo"),
                Nombre = Texto(reader, "nombre"),
                Estado = Texto(reader, "estado")
            });
        }
        return lista;
    }

    public async Task<List<Sprint>> ListarSprintsAsync(int? idProyecto)
    {
        var lista = new List<Sprint>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ListarSprintsGestion", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@id_proyecto", (object?)idProyecto ?? DBNull.Value);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            lista.Add(new Sprint
            {
                IdSprint = Entero(reader, "id_sprint"),
                IdProyecto = Entero(reader, "id_proyecto"),
                NombreProyecto = Texto(reader, "nombre_proyecto"),
                Numero = Entero(reader, "numero"),
                Nombre = Texto(reader, "nombre"),
                Objetivo = Texto(reader, "objetivo"),
                FechaInicio = Fecha(reader, "fecha_inicio"),
                FechaFin = Fecha(reader, "fecha_fin"),
                Capacidad = Entero(reader, "capacidad"),
                Estado = Texto(reader, "estado"),
                CompromisoConfirmado = reader.GetBoolean(reader.GetOrdinal("compromiso_confirmado")),
                PuntosComprometidos = Entero(reader, "puntos_comprometidos"),
                CantidadHistorias = Entero(reader, "cantidad_historias"),
                HistoriasTerminadas = Entero(reader, "historias_terminadas"),
                CantidadTareas = Entero(reader, "cantidad_tareas"),
                HorasEstimadas = Entero(reader, "horas_estimadas"),
                DiasTotales = Entero(reader, "dias_totales"),
                DiasTranscurridos = Entero(reader, "dias_transcurridos")
            });
        }
        return lista;
    }


    public Task<ResultadoOperacion> CrearAsync(int idProyecto, SprintDatos d, int idUsuario)
        => EjecutarAsync("sp_CrearSprint", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_proyecto", idProyecto);
            AgregarDatos(cmd, d);
            cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
        });

    public Task<ResultadoOperacion> EditarAsync(int idSprint, SprintDatos d, int idUsuario)
        => EjecutarAsync("sp_EditarSprint", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_sprint", idSprint);
            AgregarDatos(cmd, d);
            cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
        });

    public Task<ResultadoOperacion> IniciarAsync(int idSprint, int idUsuario)
        => EjecutarAsync("sp_IniciarSprint", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_sprint", idSprint);
            cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
        });

    public Task<ResultadoOperacion> CerrarAsync(int idSprint, int idUsuario)
        => EjecutarAsync("sp_CerrarSprint", cmd =>
        {
            cmd.Parameters.AddWithValue("@id_sprint", idSprint);
            cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
        });

    //Auxiliares

    private static void AgregarDatos(SqlCommand cmd, SprintDatos d)
    {
        cmd.Parameters.AddWithValue("@nombre", d.Nombre);
        cmd.Parameters.AddWithValue("@objetivo", d.Objetivo);
        cmd.Parameters.Add("@fecha_inicio", SqlDbType.Date).Value = d.FechaInicio.Date;
        cmd.Parameters.Add("@fecha_fin", SqlDbType.Date).Value = d.FechaFin.Date;
        cmd.Parameters.AddWithValue("@capacidad", d.Capacidad);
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

    //Convierte cualquier número (int, smallint, tinyint, decimal) a int
    private static int Entero(SqlDataReader reader, string columna)
        => reader.IsDBNull(reader.GetOrdinal(columna)) ? 0 : Convert.ToInt32(reader.GetValue(reader.GetOrdinal(columna)));
    private static string Texto(SqlDataReader reader, string columna)
        => reader.IsDBNull(reader.GetOrdinal(columna)) ? "" : reader.GetString(reader.GetOrdinal(columna));

    private static string Fecha(SqlDataReader reader, string columna)
        => reader.IsDBNull(reader.GetOrdinal(columna))
            ? ""
            : reader.GetDateTime(reader.GetOrdinal(columna)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
}

public record SprintDatos(string Nombre, string Objetivo, DateTime FechaInicio, DateTime FechaFin, int Capacidad);
