using System.Data;
using Microsoft.Data.SqlClient;
using HU_04_Historias_Usuario.Models;

namespace HU_04_Historias_Usuario.Data;

public class BacklogRepository
{
    private readonly string _connectionString;

    public BacklogRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    // ----------------------------- Consultas -----------------------------

    public async Task<List<ProyectoBacklog>> ListarProyectosAsync()
    {
        var lista = new List<ProyectoBacklog>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = Sp(conn, "sp_ListarProyectosBacklog");
        await conn.OpenAsync();
        using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync())
        {
            lista.Add(new ProyectoBacklog
            {
                IdProyecto = Entero(r, "id_proyecto"),
                Codigo = Texto(r, "codigo"),
                Nombre = Texto(r, "nombre"),
                Estado = Texto(r, "estado")
            });
        }
        return lista;
    }

    // Historias del proyecto con sus criterios (dos SP, se unen aquí)
    public async Task<List<HistoriaBacklog>> ListarBacklogAsync(int idProyecto)
    {
        var historias = new List<HistoriaBacklog>();
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();

        using (var cmd = Sp(conn, "sp_ListarHistoriasBacklog", ("@id_proyecto", idProyecto)))
        using (var r = await cmd.ExecuteReaderAsync())
        {
            while (await r.ReadAsync())
            {
                historias.Add(new HistoriaBacklog
                {
                    IdHistoria = Entero(r, "id_historia"),
                    Codigo = Texto(r, "codigo"),
                    ComoRol = Texto(r, "como_rol"),
                    Quiero = Texto(r, "quiero"),
                    ParaBeneficio = Texto(r, "para_beneficio"),
                    Descripcion = TextoONull(r, "descripcion"),
                    Prioridad = Texto(r, "prioridad"),
                    Estimacion = r.IsDBNull("estimacion_puntos") ? null : Entero(r, "estimacion_puntos"),
                    Estado = Texto(r, "estado"),
                    OrdenBacklog = Entero(r, "orden_backlog"),
                    EsCritica = !r.IsDBNull("es_critica") && r.GetBoolean("es_critica"),
                    Aprobacion = Texto(r, "aprobacion"),
                    ObservacionesAjuste = TextoONull(r, "observaciones_ajuste"),
                    AprobadoPor = TextoONull(r, "aprobado_por_nombre"),
                    AprobadoEn = r.IsDBNull("aprobado_en") ? null : r.GetDateTime("aprobado_en"),
                    NombreSprint = TextoONull(r, "nombre_sprint")
                });
            }
        }

        var porId = historias.ToDictionary(h => h.IdHistoria);
        using (var cmd = Sp(conn, "sp_ListarCriteriosBacklog", ("@id_proyecto", idProyecto)))
        using (var r = await cmd.ExecuteReaderAsync())
        {
            while (await r.ReadAsync())
            {
                var c = new CriterioBacklog
                {
                    IdCriterio = Entero(r, "id_criterio"),
                    IdHistoria = Entero(r, "id_historia"),
                    Descripcion = Texto(r, "descripcion"),
                    Aprobado = !r.IsDBNull("aprobado") && r.GetBoolean("aprobado"),
                    Cumplido = !r.IsDBNull("cumplido") && r.GetBoolean("cumplido"),
                    EvidenciaUrl = TextoONull(r, "evidencia_url"),
                    ValidadoPor = TextoONull(r, "validado_por_nombre"),
                    ValidadoEn = r.IsDBNull("validado_en") ? null : r.GetDateTime("validado_en")
                };
                if (porId.TryGetValue(c.IdHistoria, out var h)) h.Criterios.Add(c);
            }
        }
        return historias;
    }

    // ------------------- Crear / editar (con sus criterios) -------------------
    // Historia + criterios van en UNA transacción: si un criterio falla,
    // no queda una historia a medias.

    public async Task<ResultadoOperacion> CrearHistoriaAsync(HistoriaDatos d, IEnumerable<string> criterios, int idUsuario)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        using var tx = conn.BeginTransaction();
        try
        {
            var res = await LeerResultadoAsync(Sp(conn, "sp_CrearHistoria",
                ("@id_proyecto", d.IdProyecto), ("@como_rol", d.ComoRol), ("@quiero", d.Quiero),
                ("@para_beneficio", d.ParaBeneficio), ("@descripcion", d.Descripcion), ("@prioridad", d.Prioridad),
                ("@estimacion", d.Estimacion), ("@es_critica", d.EsCritica), ("@id_usuario", idUsuario)), tx);
            if (!res.Exito || res.Id is null) { tx.Rollback(); return res; }

            var error = await AgregarCriteriosAsync(conn, tx, res.Id.Value, criterios);
            if (error is not null) { tx.Rollback(); return error; }

            tx.Commit();
            return res;
        }
        catch { tx.Rollback(); throw; }
    }

    public async Task<ResultadoOperacion> EditarHistoriaAsync(int idHistoria, HistoriaDatos d, IEnumerable<string> criterios, int idUsuario)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        using var tx = conn.BeginTransaction();
        try
        {
            var res = await LeerResultadoAsync(Sp(conn, "sp_EditarHistoria",
                ("@id_historia", idHistoria), ("@como_rol", d.ComoRol), ("@quiero", d.Quiero),
                ("@para_beneficio", d.ParaBeneficio), ("@descripcion", d.Descripcion), ("@prioridad", d.Prioridad),
                ("@estimacion", d.Estimacion), ("@es_critica", d.EsCritica), ("@id_usuario", idUsuario)), tx);
            if (!res.Exito) { tx.Rollback(); return res; }

            var error = await AgregarCriteriosAsync(conn, tx, idHistoria, criterios);
            if (error is not null) { tx.Rollback(); return error; }

            tx.Commit();
            return res;
        }
        catch { tx.Rollback(); throw; }
    }

    private async Task<ResultadoOperacion?> AgregarCriteriosAsync(SqlConnection conn, SqlTransaction tx, int idHistoria, IEnumerable<string> criterios)
    {
        foreach (var texto in criterios)
        {
            var r = await LeerResultadoAsync(Sp(conn, "sp_AgregarCriterioHistoria",
                ("@id_historia", idHistoria), ("@descripcion", texto)), tx);
            if (!r.Exito) return r;
        }
        return null;
    }

    // --------------------------- Demás cambios ---------------------------

    public Task<ResultadoOperacion> DesactivarAsync(int idHistoria, int idUsuario)
        => EjecutarAsync("sp_DesactivarHistoria", ("@id_historia", idHistoria), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> MoverAsync(int idHistoria, int direccion, int idUsuario)
        => EjecutarAsync("sp_MoverHistoriaBacklog", ("@id_historia", idHistoria), ("@direccion", direccion), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> AprobarAsync(int idHistoria, int idUsuario)
        => EjecutarAsync("sp_AprobarHistoria", ("@id_historia", idHistoria), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> SolicitarAjustesAsync(int idHistoria, string observaciones, int idUsuario)
        => EjecutarAsync("sp_SolicitarAjustesHistoria", ("@id_historia", idHistoria), ("@observaciones", observaciones), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> MarcarCriterioCumplidoAsync(int idCriterio, string evidenciaUrl, int idUsuario)
        => EjecutarAsync("sp_MarcarCriterioCumplido", ("@id_criterio", idCriterio), ("@evidencia_url", evidenciaUrl), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> ValidarCriterioAsync(int idCriterio, bool aceptado, string? comentario, int idUsuario)
        => EjecutarAsync("sp_ValidarCriterio", ("@id_criterio", idCriterio), ("@aceptado", aceptado), ("@comentario", comentario), ("@id_usuario", idUsuario));

    public Task<ResultadoOperacion> AceptarHistoriaAsync(int idHistoria, int idUsuario)
        => EjecutarAsync("sp_AceptarHistoria", ("@id_historia", idHistoria), ("@id_usuario", idUsuario));

    // ----------------------------- Auxiliares ----------------------------

    private static SqlCommand Sp(SqlConnection conn, string nombre, params (string Nombre, object? Valor)[] parametros)
    {
        var cmd = new SqlCommand(nombre, conn) { CommandType = CommandType.StoredProcedure };
        foreach (var (n, v) in parametros)
            cmd.Parameters.AddWithValue(n, v ?? DBNull.Value);
        return cmd;
    }

    private async Task<ResultadoOperacion> EjecutarAsync(string sp, params (string Nombre, object? Valor)[] parametros)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        return await LeerResultadoAsync(Sp(conn, sp, parametros), null);
    }

    private static async Task<ResultadoOperacion> LeerResultadoAsync(SqlCommand cmd, SqlTransaction? tx)
    {
        using (cmd)
        {
            cmd.Transaction = tx;
            using var r = await cmd.ExecuteReaderAsync();
            if (!await r.ReadAsync())
                return new ResultadoOperacion { Exito = false, Mensaje = "Error desconocido" };

            var tieneId = Enumerable.Range(0, r.FieldCount).Any(i => r.GetName(i) == "id_historia");
            return new ResultadoOperacion
            {
                Exito = Entero(r, "exito") == 1,
                Mensaje = Texto(r, "mensaje"),
                Id = tieneId && !r.IsDBNull("id_historia") ? Entero(r, "id_historia") : null
            };
        }
    }

    private static int Entero(SqlDataReader r, string col)
        => r.IsDBNull(col) ? 0 : Convert.ToInt32(r.GetValue(r.GetOrdinal(col)));

    private static string Texto(SqlDataReader r, string col)
        => r.IsDBNull(col) ? "" : r.GetString(col);

    private static string? TextoONull(SqlDataReader r, string col)
        => r.IsDBNull(col) ? null : r.GetString(col);
}

// Campos de la historia que reciben sp_CrearHistoria y sp_EditarHistoria
public record HistoriaDatos(
    int IdProyecto, string ComoRol, string Quiero, string ParaBeneficio,
    string? Descripcion, string Prioridad, int? Estimacion, bool EsCritica);
