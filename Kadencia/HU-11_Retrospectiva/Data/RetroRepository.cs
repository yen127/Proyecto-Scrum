using System.Data;
using Microsoft.Data.SqlClient;
using HU_11_Retrospectiva.Models;

namespace HU_11_Retrospectiva.Data;

// Todas las lecturas y cambios de la retrospectiva pasan por procedimientos almacenados.
// Las reglas (abierta/cerrada, responsable y fecha de cada acción, quién puede qué) están en los SP.
public class RetroRepository
{
    private readonly string _connectionString;

    public RetroRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    // ----------------------------- Consultas -----------------------------

    public Task<List<RetroSprint>> ListarAsync(int idUsuario, bool esGestion)
        => LeerListaAsync("sp_ListarRetrospectivas", r => new RetroSprint
        {
            IdSprint = Entero(r, "id_sprint"),
            IdProyecto = Entero(r, "id_proyecto"),
            NombreProyecto = Texto(r, "nombre_proyecto"),
            NombreSprint = Texto(r, "nombre_sprint"),
            EstadoSprint = Texto(r, "estado_sprint"),
            FechaInicio = Fecha(r, "fecha_inicio"),
            FechaFin = Fecha(r, "fecha_fin"),
            IdRetro = EnteroONulo(r, "id_retro"),
            EstadoRetro = r.IsDBNull("estado_retro") ? null : Texto(r, "estado_retro"),
            AbiertaEn = r.IsDBNull("abierta_en") ? null : r.GetDateTime("abierta_en"),
            CerradaEn = r.IsDBNull("cerrada_en") ? null : r.GetDateTime("cerrada_en"),
            Positivos = Entero(r, "positivos"),
            Mejoras = Entero(r, "mejoras"),
            Ideas = Entero(r, "ideas"),
            Acciones = Entero(r, "acciones"),
            AccionesCumplidas = Entero(r, "acciones_cumplidas")
        }, ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    public Task<List<ItemRetro>> ListarItemsAsync(int idRetro)
        => LeerListaAsync("sp_ListarItemsRetro", r => new ItemRetro
        {
            IdItem = Entero(r, "id_item"),
            IdUsuario = EnteroONulo(r, "id_usuario"),
            Nombre = Texto(r, "nombre"),
            Categoria = Texto(r, "categoria"),
            Descripcion = Texto(r, "descripcion"),
            CreadoEn = r.GetDateTime("creado_en")
        }, ("@id_retro", idRetro));

    public Task<List<AccionRetro>> ListarAccionesAsync(int idRetro) => LeerAccionesAsync("sp_ListarAccionesRetro", idRetro);

    public Task<List<AccionRetro>> ListarAccionesAnterioresAsync(int idRetro) => LeerAccionesAsync("sp_ListarAccionesAnterioresRetro", idRetro);

    public Task<List<ResumenIntegrante>> ResumenAsync(int idRetro)
        => LeerListaAsync("sp_ResumenRetro", r => new ResumenIntegrante
        {
            IdUsuario = Entero(r, "id_usuario"),
            Nombre = Texto(r, "nombre"),
            RolProyecto = Texto(r, "rol_proyecto"),
            HorasPlanificadas = Decimal(r, "horas_planificadas"),
            HorasReales = Decimal(r, "horas_reales"),
            Tareas = Entero(r, "tareas"),
            TareasFinalizadas = Entero(r, "tareas_finalizadas"),
            Impedimentos = Entero(r, "impedimentos")
        }, ("@id_retro", idRetro));

    private Task<List<AccionRetro>> LeerAccionesAsync(string sp, int idRetro)
        => LeerListaAsync(sp, r => new AccionRetro
        {
            IdAccion = Entero(r, "id_accion"),
            IdRetro = Entero(r, "id_retro"),
            Descripcion = Texto(r, "descripcion"),
            IdResponsable = EnteroONulo(r, "id_responsable"),
            Responsable = Texto(r, "responsable"),
            FechaLimite = Fecha(r, "fecha_limite"),
            Estado = Texto(r, "estado"),
            Vencida = r.GetBoolean("vencida"),
            NombreSprint = Texto(r, "nombre_sprint")
        }, ("@id_retro", idRetro));

    // ------------------------------ Cambios ------------------------------

    public Task<ResultadoOperacion> AbrirAsync(int idSprint, int idUsuario)
        => EjecutarAsync("sp_AbrirRetrospectiva", ("@id_sprint", idSprint), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> CerrarAsync(int idRetro, int idUsuario)
        => EjecutarAsync("sp_CerrarRetrospectiva", ("@id_retro", idRetro), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> AgregarItemAsync(int idRetro, int idUsuario, string categoria, string descripcion, bool esGestion)
        => EjecutarAsync("sp_AgregarItemRetro", ("@id_retro", idRetro), ("@id_usuario", idUsuario),
            ("@categoria", categoria), ("@descripcion", descripcion), ("@es_gestion", esGestion));

    public Task<ResultadoOperacion> EliminarItemAsync(int idItem, int idUsuario, bool esGestor)
        => EjecutarAsync("sp_EliminarItemRetro", ("@id_item", idItem), ("@id_usuario", idUsuario), ("@es_gestor", esGestor));

    public Task<ResultadoOperacion> AgregarAccionAsync(int idRetro, string descripcion, int idResponsable, DateTime fechaLimite, int idUsuario)
        => EjecutarAsync("sp_AgregarAccionRetro", ("@id_retro", idRetro), ("@descripcion", descripcion),
            ("@id_responsable", idResponsable), ("@fecha_limite", fechaLimite.Date), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> EliminarAccionAsync(int idAccion, int idUsuario)
        => EjecutarAsync("sp_EliminarAccionRetro", ("@id_accion", idAccion), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> ActualizarEstadoAccionAsync(int idAccion, string estado, int idUsuario, bool esGestor)
        => EjecutarAsync("sp_ActualizarEstadoAccion", ("@id_accion", idAccion), ("@estado", estado),
            ("@id_usuario", idUsuario), ("@es_gestor", esGestor));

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
        using var cmd = new SqlCommand(sp, conn) { CommandType = CommandType.StoredProcedure };
        foreach (var (nombre, valor) in parametros)
            cmd.Parameters.AddWithValue(nombre, valor ?? DBNull.Value);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        if (await reader.ReadAsync())
            return new ResultadoOperacion { Exito = Entero(reader, "exito") == 1, Mensaje = Texto(reader, "mensaje") };
        return new ResultadoOperacion { Exito = false, Mensaje = "Error desconocido" };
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
