using System.Data;
using Microsoft.Data.SqlClient;
using HU_10_Dashboard.Models;

namespace HU_10_Dashboard.Data;

// Solo lectura: cada indicador se calcula en un procedimiento almacenado con los datos registrados.
public class DashboardRepository
{
    private readonly string _connectionString;

    public DashboardRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    public Task<List<SprintDashboard>> ListarSprintsAsync(int idUsuario, bool esGestion)
        => LeerListaAsync("sp_ListarSprintsDashboard", r => new SprintDashboard
        {
            IdSprint = Entero(r, "id_sprint"),
            IdProyecto = Entero(r, "id_proyecto"),
            CodigoProyecto = Texto(r, "codigo_proyecto"),
            NombreProyecto = Texto(r, "nombre_proyecto"),
            Numero = Entero(r, "numero"),
            Nombre = Texto(r, "nombre"),
            Estado = Texto(r, "estado"),
            FechaInicio = Fecha(r, "fecha_inicio") ?? "",
            FechaFin = Fecha(r, "fecha_fin") ?? ""
        }, ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    // Dashboard completo del Sprint. Devuelve null si no existe o el usuario no tiene acceso.
    public async Task<DashboardSprint?> ObtenerDashboardAsync(int idSprint, int idUsuario, bool esGestion)
    {
        var p = new (string, object?)[] { ("@id_sprint", idSprint), ("@id_usuario", idUsuario), ("@es_gestion", esGestion) };

        var resumen = (await LeerListaAsync("sp_DashboardResumen", LeerResumen, p)).FirstOrDefault();
        if (resumen is null) return null;

        // Las demás consultas son independientes: se piden al mismo tiempo
        var estados = LeerListaAsync("sp_DashboardTareasPorEstado", r => new TareasPorEstado
        {
            Estado = Texto(r, "estado"),
            Cantidad = Entero(r, "cantidad"),
            Horas = Entero(r, "horas")
        }, p);
        var burndown = LeerListaAsync("sp_DashboardBurndown", r => new PuntoBurndown
        {
            Fecha = Fecha(r, "fecha") ?? "",
            Dia = Entero(r, "dia"),
            RestanteIdeal = Decimal(r, "restante_ideal"),
            RestanteReal = DecimalONulo(r, "restante_real")
        }, p);
        var carga = LeerListaAsync("sp_DashboardCarga", r => new CargaIntegrante
        {
            IdUsuario = EnteroONulo(r, "id_usuario"),
            Nombre = Texto(r, "nombre"),
            Tareas = Entero(r, "tareas"),
            TareasFinalizadas = Entero(r, "tareas_finalizadas"),
            HorasAsignadas = Entero(r, "horas_asignadas"),
            HorasFinalizadas = Entero(r, "horas_finalizadas")
        }, p);
        var historias = LeerListaAsync("sp_DashboardHistorias", r => new AvanceHistoria
        {
            IdHistoria = Entero(r, "id_historia"),
            Codigo = Texto(r, "codigo"),
            Titulo = Texto(r, "titulo"),
            Estado = Texto(r, "estado"),
            Puntos = Entero(r, "puntos"),
            Tareas = Entero(r, "tareas"),
            TareasFinalizadas = Entero(r, "tareas_finalizadas"),
            Horas = Entero(r, "horas"),
            HorasFinalizadas = Entero(r, "horas_finalizadas")
        }, p);
        var proyecto = LeerListaAsync("sp_DashboardProyecto", r => new ResumenProyecto
        {
            HistoriasTotal = Entero(r, "historias_total"),
            HistoriasTerminadas = Entero(r, "historias_terminadas"),
            PuntosTotal = Entero(r, "puntos_total"),
            PuntosTerminados = Entero(r, "puntos_terminados"),
            SprintsTotal = Entero(r, "sprints_total"),
            SprintsCerrados = Entero(r, "sprints_cerrados"),
            Velocidad = Decimal(r, "velocidad")
        }, p);
        var misTareas = LeerListaAsync("sp_DashboardMisTareas", r => new MiTarea
        {
            IdTarea = Entero(r, "id_tarea"),
            Codigo = Texto(r, "codigo"),
            Titulo = Texto(r, "titulo"),
            CodigoHistoria = Texto(r, "codigo_historia"),
            Estado = Texto(r, "estado"),
            EstimacionHoras = Entero(r, "estimacion_horas"),
            HorasRestantes = DecimalONulo(r, "horas_restantes"),
            FechaEntrega = Fecha(r, "fecha_entrega"),
            Bloqueada = Booleano(r, "bloqueada")
        }, p);

        await Task.WhenAll(estados, burndown, carga, historias, proyecto, misTareas);

        resumen.TareasPorEstado = estados.Result;
        resumen.Burndown = burndown.Result;
        resumen.Carga = carga.Result;
        resumen.Historias = historias.Result;
        resumen.Proyecto = proyecto.Result.FirstOrDefault() ?? new ResumenProyecto();
        resumen.MisTareas = misTareas.Result;
        return resumen;
    }

    // ----------------------------- Auxiliares ----------------------------

    private static DashboardSprint LeerResumen(SqlDataReader r) => new()
    {
        IdSprint = Entero(r, "id_sprint"),
        IdProyecto = Entero(r, "id_proyecto"),
        CodigoProyecto = Texto(r, "codigo_proyecto"),
        NombreProyecto = Texto(r, "nombre_proyecto"),
        Numero = Entero(r, "numero"),
        Nombre = Texto(r, "nombre"),
        Estado = Texto(r, "estado"),
        FechaInicio = Fecha(r, "fecha_inicio") ?? "",
        FechaFin = Fecha(r, "fecha_fin") ?? "",
        DiasTotal = Entero(r, "dias_total"),
        DiaActual = Entero(r, "dia_actual"),
        TareasTotal = Entero(r, "tareas_total"),
        TareasFinalizadas = Entero(r, "tareas_finalizadas"),
        TareasBloqueadas = Entero(r, "tareas_bloqueadas"),
        HorasEstimadas = Entero(r, "horas_estimadas"),
        HorasFinalizadas = Entero(r, "horas_finalizadas"),
        HorasRestantes = Decimal(r, "horas_restantes"),
        HorasReales = Decimal(r, "horas_reales"),
        PctAvance = Decimal(r, "pct_avance"),
        HistoriasTotal = Entero(r, "historias_total"),
        HistoriasTerminadas = Entero(r, "historias_terminadas"),
        PuntosTotal = Entero(r, "puntos_total"),
        PuntosTerminados = Entero(r, "puntos_terminados"),
        ImpedimentosVigentes = Entero(r, "impedimentos_vigentes"),
        ImpedimentosAlta = Entero(r, "impedimentos_alta"),
        ImpedimentosVencidos = Entero(r, "impedimentos_vencidos"),
        MisTareasAbiertas = Entero(r, "mis_tareas_abiertas"),
        MisImpedimentos = Entero(r, "mis_impedimentos")
    };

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

    private static bool EsNulo(SqlDataReader r, string columna) => r.IsDBNull(r.GetOrdinal(columna));

    private static int Entero(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? 0 : Convert.ToInt32(r.GetValue(r.GetOrdinal(columna)));

    private static int? EnteroONulo(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToInt32(r.GetValue(r.GetOrdinal(columna)));

    private static double Decimal(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? 0 : Convert.ToDouble(r.GetValue(r.GetOrdinal(columna)));

    private static double? DecimalONulo(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToDouble(r.GetValue(r.GetOrdinal(columna)));

    private static bool Booleano(SqlDataReader r, string columna)
        => !EsNulo(r, columna) && Convert.ToBoolean(r.GetValue(r.GetOrdinal(columna)));

    private static string Texto(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? "" : Convert.ToString(r.GetValue(r.GetOrdinal(columna))) ?? "";

    private static string? Fecha(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToDateTime(r.GetValue(r.GetOrdinal(columna))).ToString("yyyy-MM-dd");
}
