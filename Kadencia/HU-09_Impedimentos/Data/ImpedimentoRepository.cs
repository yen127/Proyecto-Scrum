using System.Data;
using Microsoft.Data.SqlClient;
using HU_09_Impedimentos.Models;

namespace HU_09_Impedimentos.Data;

// Los impedimentos se leen y se modifican con procedimientos almacenados.
// Las reglas (quién puede hacer qué, estados, solución obligatoria) están en los SP.
public class ImpedimentoRepository
{
    private readonly string _connectionString;

    public ImpedimentoRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    // ----------------------------- Consultas -----------------------------

    public Task<List<ProyectoImpedimento>> ListarProyectosAsync(int idUsuario, bool esGestion)
        => LeerListaAsync("sp_ListarProyectosImpedimentos", r => new ProyectoImpedimento
        {
            IdProyecto = Entero(r, "id_proyecto"),
            Codigo = Texto(r, "codigo"),
            Nombre = Texto(r, "nombre"),
            Estado = Texto(r, "estado"),
            MiRol = Texto(r, "mi_rol"),
            Vigentes = Entero(r, "vigentes")
        }, ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    public Task<List<Impedimento>> ListarImpedimentosAsync(int idProyecto, int idUsuario, bool esGestion)
        => LeerListaAsync("sp_ListarImpedimentos", LeerImpedimento,
            ("@id_proyecto", idProyecto), ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    public Task<List<Impedimento>> ListarImpedimentosSprintAsync(int idSprint, int idUsuario, bool esGestion)
        => LeerListaAsync("sp_ListarImpedimentosSprint", LeerImpedimento,
            ("@id_sprint", idSprint), ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    public Task<List<HistoriaImpedimento>> ListarHistoriasAsync(int idProyecto)
        => LeerListaAsync("sp_ListarHistoriasImpedimento", r => new HistoriaImpedimento
        {
            IdHistoria = Entero(r, "id_historia"),
            Codigo = Texto(r, "codigo"),
            Titulo = Texto(r, "titulo"),
            Estado = Texto(r, "estado")
        }, ("@id_proyecto", idProyecto));

    public Task<List<TareaImpedimento>> ListarTareasAsync(int idProyecto)
        => LeerListaAsync("sp_ListarTareasImpedimento", r => new TareaImpedimento
        {
            IdTarea = Entero(r, "id_tarea"),
            Codigo = Texto(r, "codigo"),
            Titulo = Texto(r, "titulo"),
            IdHistoria = Entero(r, "id_historia"),
            Estado = Texto(r, "estado")
        }, ("@id_proyecto", idProyecto));

    public Task<List<ResponsableImpedimento>> ListarResponsablesAsync(int idProyecto)
        => LeerListaAsync("sp_ListarResponsablesImpedimento", r => new ResponsableImpedimento
        {
            IdUsuario = Entero(r, "id_usuario"),
            Nombre = Texto(r, "nombre"),
            RolProyecto = Texto(r, "rol_proyecto")
        }, ("@id_proyecto", idProyecto));

    // ------------------------------ Cambios ------------------------------

    public Task<ResultadoOperacion> RegistrarAsync(int idProyecto, string descripcion, string prioridad, int? idHistoria,
        int? idTarea, DateTime? fechaLimite, int? idResponsable, int idUsuario, bool esGestor)
        => EjecutarAsync("sp_RegistrarImpedimento",
            ("@id_proyecto", idProyecto), ("@descripcion", descripcion), ("@prioridad", prioridad),
            ("@id_historia", idHistoria), ("@id_tarea", idTarea), ("@fecha_limite", fechaLimite),
            ("@id_responsable", idResponsable), ("@id_usuario", idUsuario), ("@es_gestor", esGestor));

    public Task<ResultadoOperacion> EditarAsync(int idImpedimento, string descripcion, string prioridad, int? idHistoria,
        int? idTarea, DateTime? fechaLimite, int idUsuario, bool esGestor)
        => EjecutarAsync("sp_EditarImpedimento",
            ("@id_impedimento", idImpedimento), ("@descripcion", descripcion), ("@prioridad", prioridad),
            ("@id_historia", idHistoria), ("@id_tarea", idTarea), ("@fecha_limite", fechaLimite),
            ("@id_usuario", idUsuario), ("@es_gestor", esGestor));

    public Task<ResultadoOperacion> AsignarResponsableAsync(int idImpedimento, int idResponsable, int idUsuario, bool esGestor)
        => EjecutarAsync("sp_AsignarResponsableImpedimento",
            ("@id_impedimento", idImpedimento), ("@id_responsable", idResponsable),
            ("@id_usuario", idUsuario), ("@es_gestor", esGestor));

    public Task<ResultadoOperacion> ResolverAsync(int idImpedimento, string solucion, DateTime? fechaSolucion, bool aprobar,
        int idUsuario, bool esGestor, bool esGestion)
        => EjecutarAsync("sp_ResolverImpedimento",
            ("@id_impedimento", idImpedimento), ("@solucion", solucion), ("@fecha_solucion", fechaSolucion),
            ("@aprobar", aprobar), ("@id_usuario", idUsuario), ("@es_gestor", esGestor), ("@es_gestion", esGestion));

    public Task<ResultadoOperacion> AprobarSolucionAsync(int idImpedimento, int idUsuario, bool esGestion)
        => EjecutarAsync("sp_AprobarSolucionImpedimento",
            ("@id_impedimento", idImpedimento), ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    public Task<ResultadoOperacion> ReabrirAsync(int idImpedimento, int idUsuario, bool esGestion)
        => EjecutarAsync("sp_ReabrirImpedimento",
            ("@id_impedimento", idImpedimento), ("@id_usuario", idUsuario), ("@es_gestion", esGestion));

    // ----------------------------- Auxiliares ----------------------------

    private static Impedimento LeerImpedimento(SqlDataReader r) => new()
    {
        IdImpedimento = Entero(r, "id_impedimento"),
        IdProyecto = Entero(r, "id_proyecto"),
        CodigoProyecto = Texto(r, "codigo_proyecto"),
        IdHistoria = EnteroONulo(r, "id_historia"),
        CodigoHistoria = Texto(r, "codigo_historia"),
        TituloHistoria = Texto(r, "titulo_historia"),
        IdTarea = EnteroONulo(r, "id_tarea"),
        CodigoTarea = Texto(r, "codigo_tarea"),
        TituloTarea = Texto(r, "titulo_tarea"),
        Descripcion = Texto(r, "descripcion"),
        Prioridad = Texto(r, "prioridad"),
        Estado = Texto(r, "estado"),
        IdReportadoPor = EnteroONulo(r, "id_reportado_por"),
        ReportadoPor = Texto(r, "reportado_por"),
        IdResponsable = EnteroONulo(r, "id_responsable"),
        Responsable = Texto(r, "responsable"),
        FechaReporte = Fecha(r, "fecha_reporte") ?? "",
        FechaLimite = Fecha(r, "fecha_limite"),
        Solucion = TextoONulo(r, "solucion"),
        FechaSolucion = Fecha(r, "fecha_solucion"),
        SolucionAprobada = Booleano(r, "solucion_aprobada"),
        AprobadoPor = Texto(r, "aprobado_por"),
        AprobadoEn = Fecha(r, "aprobado_en"),
        DiasAbierto = Entero(r, "dias_abierto"),
        Vencido = Booleano(r, "vencido"),
        IdDaily = EnteroONulo(r, "id_daily"),
        IdSprintDaily = EnteroONulo(r, "id_sprint_daily"),
        FechaDaily = Fecha(r, "fecha_daily")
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

    private async Task<ResultadoOperacion> EjecutarAsync(string sp, params (string Nombre, object? Valor)[] parametros)
    {
        var filas = await LeerListaAsync(sp, r => new ResultadoOperacion
        {
            Exito = Entero(r, "exito") == 1,
            Mensaje = Texto(r, "mensaje"),
            Id = Entero(r, "id")
        }, parametros);
        return filas.FirstOrDefault() ?? new ResultadoOperacion { Exito = false, Mensaje = "Error desconocido" };
    }

    private static bool EsNulo(SqlDataReader r, string columna) => r.IsDBNull(r.GetOrdinal(columna));

    private static int Entero(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? 0 : Convert.ToInt32(r.GetValue(r.GetOrdinal(columna)));

    private static int? EnteroONulo(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToInt32(r.GetValue(r.GetOrdinal(columna)));

    private static bool Booleano(SqlDataReader r, string columna)
        => !EsNulo(r, columna) && Convert.ToBoolean(r.GetValue(r.GetOrdinal(columna)));

    private static string Texto(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? "" : Convert.ToString(r.GetValue(r.GetOrdinal(columna))) ?? "";

    private static string? TextoONulo(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToString(r.GetValue(r.GetOrdinal(columna)));

    // Las fechas viajan como texto yyyy-MM-dd (la pantalla las muestra con fd())
    private static string? Fecha(SqlDataReader r, string columna)
        => EsNulo(r, columna) ? null : Convert.ToDateTime(r.GetValue(r.GetOrdinal(columna))).ToString("yyyy-MM-dd");
}
