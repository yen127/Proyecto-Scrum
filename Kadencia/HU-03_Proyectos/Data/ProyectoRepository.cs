using System.Data;
using System.Globalization;
using Microsoft.Data.SqlClient;
using HU_03_Proyectos.Models;

namespace HU_03_Proyectos.Data;

public class ProyectoRepository
{
    private readonly string _connectionString;

    public ProyectoRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    //Consultas

    //Proyectos con sus miembros
    public async Task<List<Proyecto>> ListarProyectosAsync(int? idUsuarioMiembro)
    {
        var proyectos = new List<Proyecto>();
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();

        using (var cmd = Sp(conn, "sp_ListarProyectos", ("@id_usuario_miembro", idUsuarioMiembro)))
        using (var r = await cmd.ExecuteReaderAsync())
        {
            while (await r.ReadAsync())
            {
                proyectos.Add(new Proyecto
                {
                    IdProyecto = Entero(r, "id_proyecto"),
                    Codigo = Texto(r, "codigo"),
                    Nombre = Texto(r, "nombre"),
                    Descripcion = TextoONull(r, "descripcion"),
                    FechaInicio = Fecha(r, "fecha_inicio"),
                    FechaFin = Fecha(r, "fecha_fin"),
                    Estado = Texto(r, "estado"),
                    ProductOwner = TextoONull(r, "product_owner"),
                    ScrumMaster = TextoONull(r, "scrum_master"),
                    CantidadMiembros = Entero(r, "cantidad_miembros"),
                    Historias = Entero(r, "historias"),
                    HistoriasTerminadas = Entero(r, "historias_terminadas"),
                    SprintActivo = TextoONull(r, "sprint_activo"),
                    MiRol = TextoONull(r, "mi_rol")
                });
            }
        }

        var porId = proyectos.ToDictionary(p => p.IdProyecto);
        foreach (var m in await LeerMiembrosAsync(conn, null, null))
            if (porId.TryGetValue(m.IdProyecto, out var p)) p.Miembros.Add(m);

        return proyectos;
    }

    public async Task<List<UsuarioAsignable>> ListarUsuariosAsignablesAsync()
    {
        var lista = new List<UsuarioAsignable>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = Sp(conn, "sp_ListarUsuariosAsignables");
        await conn.OpenAsync();
        using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync())
        {
            lista.Add(new UsuarioAsignable
            {
                IdUsuario = Entero(r, "id_usuario"),
                Nombre = Texto(r, "nombre"),
                Correo = Texto(r, "correo"),
                Roles = TextoONull(r, "roles")
            });
        }
        return lista;
    }

    public async Task<List<string>> ListarRolesProyectoAsync()
    {
        var lista = new List<string>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = Sp(conn, "sp_ListarRolesProyecto");
        await conn.OpenAsync();
        using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync())
            lista.Add(Texto(r, "rol"));
        return lista;
    }

    //Crear / editar

    public async Task<ResultadoOperacion> CrearProyectoAsync(ProyectoDatos d, List<(int IdUsuario, string Rol)> miembros, int idUsuario)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        using var tx = conn.BeginTransaction();
        try
        {
            var res = await LeerResultadoAsync(Sp(conn, "sp_CrearProyecto",
                ("@nombre", d.Nombre), ("@descripcion", d.Descripcion), ("@fecha_inicio", d.FechaInicio),
                ("@fecha_fin", d.FechaFin), ("@estado", d.Estado), ("@id_usuario", idUsuario)), tx);
            if (!res.Exito || res.Id is null) { tx.Rollback(); return res; }

            var error = await GuardarEquipoAsync(conn, tx, res.Id.Value, miembros);
            if (error is not null) { tx.Rollback(); return error; }

            tx.Commit();
            return res;
        }
        catch { tx.Rollback(); throw; }
    }

    public async Task<ResultadoOperacion> EditarProyectoAsync(int idProyecto, ProyectoDatos d, List<(int IdUsuario, string Rol)> miembros, int idUsuario)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        using var tx = conn.BeginTransaction();
        try
        {
            var res = await LeerResultadoAsync(Sp(conn, "sp_EditarProyecto",
                ("@id_proyecto", idProyecto), ("@nombre", d.Nombre), ("@descripcion", d.Descripcion),
                ("@fecha_inicio", d.FechaInicio), ("@fecha_fin", d.FechaFin), ("@estado", d.Estado),
                ("@id_usuario", idUsuario)), tx);
            if (!res.Exito) { tx.Rollback(); return res; }

            //Quitar a quienes ya no están en la lista
            var actuales = await LeerMiembrosAsync(conn, tx, idProyecto);
            foreach (var m in actuales.Where(a => !miembros.Any(n => n.IdUsuario == a.IdUsuario)))
                await LeerResultadoAsync(Sp(conn, "sp_QuitarMiembroProyecto",
                    ("@id_proyecto", idProyecto), ("@id_usuario", m.IdUsuario)), tx);

            var error = await GuardarEquipoAsync(conn, tx, idProyecto, miembros);
            if (error is not null) { tx.Rollback(); return error; }

            tx.Commit();
            return res;
        }
        catch { tx.Rollback(); throw; }
    }

    private async Task<ResultadoOperacion?> GuardarEquipoAsync(SqlConnection conn, SqlTransaction tx, int idProyecto, List<(int IdUsuario, string Rol)> miembros)
    {
        foreach (var (idU, rol) in miembros)
        {
            var r = await LeerResultadoAsync(Sp(conn, "sp_GuardarMiembroProyecto",
                ("@id_proyecto", idProyecto), ("@id_usuario", idU), ("@rol_proyecto", rol)), tx);
            if (!r.Exito) return r;
        }
        var v = await LeerResultadoAsync(Sp(conn, "sp_ValidarEquipoProyecto", ("@id_proyecto", idProyecto)), tx);
        return v.Exito ? null : v;
    }

    public async Task<ResultadoOperacion> CambiarEstadoAsync(int idProyecto, string estado, int idUsuario)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        return await LeerResultadoAsync(Sp(conn, "sp_CambiarEstadoProyecto",
            ("@id_proyecto", idProyecto), ("@estado", estado), ("@id_usuario", idUsuario)), null);
    }


    private static async Task<List<MiembroProyecto>> LeerMiembrosAsync(SqlConnection conn, SqlTransaction? tx, int? idProyecto)
    {
        var lista = new List<MiembroProyecto>();
        using var cmd = Sp(conn, "sp_ListarMiembrosProyecto", ("@id_proyecto", idProyecto));
        cmd.Transaction = tx;
        using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync())
        {
            lista.Add(new MiembroProyecto
            {
                IdProyecto = Entero(r, "id_proyecto"),
                IdUsuario = Entero(r, "id_usuario"),
                Nombre = Texto(r, "nombre"),
                Correo = Texto(r, "correo"),
                Rol = Texto(r, "rol_proyecto"),
                EsAprobador = !r.IsDBNull("es_aprobador") && Convert.ToBoolean(r.GetValue(r.GetOrdinal("es_aprobador")))
            });
        }
        return lista;
    }

    private static SqlCommand Sp(SqlConnection conn, string nombre, params (string Nombre, object? Valor)[] parametros)
    {
        var cmd = new SqlCommand(nombre, conn) { CommandType = CommandType.StoredProcedure };
        foreach (var (n, v) in parametros)
            cmd.Parameters.AddWithValue(n, v ?? DBNull.Value);
        return cmd;
    }

    private static async Task<ResultadoOperacion> LeerResultadoAsync(SqlCommand cmd, SqlTransaction? tx)
    {
        using (cmd)
        {
            cmd.Transaction = tx;
            using var r = await cmd.ExecuteReaderAsync();
            if (!await r.ReadAsync())
                return new ResultadoOperacion { Exito = false, Mensaje = "Error desconocido" };

            var tieneId = Enumerable.Range(0, r.FieldCount).Any(i => r.GetName(i) == "id_proyecto");
            return new ResultadoOperacion
            {
                Exito = Entero(r, "exito") == 1,
                Mensaje = Texto(r, "mensaje"),
                Id = tieneId && !r.IsDBNull("id_proyecto") ? Entero(r, "id_proyecto") : null
            };
        }
    }

    private static int Entero(SqlDataReader r, string col)
        => r.IsDBNull(col) ? 0 : Convert.ToInt32(r.GetValue(r.GetOrdinal(col)));

    private static string Texto(SqlDataReader r, string col)
        => r.IsDBNull(col) ? "" : r.GetString(col);

    private static string? TextoONull(SqlDataReader r, string col)
        => r.IsDBNull(col) ? null : r.GetString(col);

    private static string Fecha(SqlDataReader r, string col)
        => r.IsDBNull(col) ? "" : r.GetDateTime(col).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
}

public record ProyectoDatos(string Nombre, string? Descripcion, DateTime FechaInicio, DateTime FechaFin, string Estado);
