using System.Data;
using Microsoft.Data.SqlClient;
using HU_02_Gestion_usuarios_roles.Models;
namespace HU_02_Gestion_usuarios_roles.Data;

public class UsuarioRepository
{
    private readonly string _connectionString;

    public UsuarioRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    public async Task<List<UsuarioDto>> ListarUsuariosAsync()
    {
        var lista = new List<UsuarioDto>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ListarUsuarios", conn) { CommandType = CommandType.StoredProcedure };

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            lista.Add(new UsuarioDto
            {
                Id = reader.GetInt32("id_usuario").ToString(),
                Nombre = reader.GetString("nombre"),
                Correo = reader.GetString("correo"),
                Activo = reader.GetBoolean("activo"),
                Roles = reader.IsDBNull("roles") ? "Sin rol" : reader.GetString("roles")
            });
        }
        return lista;
    }

    public async Task<List<RolDto>> ListarRolesAsync()
    {
        var lista = new List<RolDto>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ListarRoles", conn) { CommandType = CommandType.StoredProcedure };

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            lista.Add(new RolDto
            {
                Id = reader.GetInt32("id_rol"),
                Nombre = reader.GetString("nombre")
            });
        }
        return lista;
    }

    public async Task<(bool Exito, string Mensaje)> CrearUsuarioAsync(string nombre, string correo, string password, int idRol)
    {
        //Generar el hash de la contraseña usando BCrypt
        string hash = BCrypt.Net.BCrypt.HashPassword(password);

        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_CrearUsuario", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@nombre", nombre);
        cmd.Parameters.AddWithValue("@correo", correo);
        cmd.Parameters.AddWithValue("@password_hash", hash);
        cmd.Parameters.AddWithValue("@id_rol", idRol);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        if (await reader.ReadAsync())
        {
            return (Convert.ToInt32(reader.GetValue(reader.GetOrdinal("exito"))) == 1, reader.IsDBNull("mensaje") ? "" : reader.GetString("mensaje"));
        }
        return (false, "Error desconocido");
    }

    public async Task<bool> CambiarEstadoAsync(int idUsuario, bool activo)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_CambiarEstadoUsuario", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@id_usuario", idUsuario);
        cmd.Parameters.AddWithValue("@activo", activo);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        return await reader.ReadAsync() && Convert.ToInt32(reader.GetValue(reader.GetOrdinal("exito"))) == 1;
    }


    public async Task<List<UsuarioGestion>> ListarUsuariosGestionAsync()
    {
        var lista = new List<UsuarioGestion>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ListarUsuariosGestion", conn) { CommandType = CommandType.StoredProcedure };
        await conn.OpenAsync();
        using var r = await cmd.ExecuteReaderAsync();
        while (await r.ReadAsync())
        {
            var ids = r.IsDBNull("ids_roles") ? "" : r.GetString("ids_roles");
            lista.Add(new UsuarioGestion
            {
                IdUsuario = Convert.ToInt32(r.GetValue(r.GetOrdinal("id_usuario"))),
                Nombre = r.IsDBNull("nombre") ? "" : r.GetString("nombre"),
                Correo = r.IsDBNull("correo") ? "" : r.GetString("correo"),
                Activo = !r.IsDBNull("activo") && r.GetBoolean("activo"),
                Bloqueado = !r.IsDBNull("bloqueado") && r.GetBoolean("bloqueado"),
                UltimoAcceso = r.IsDBNull("ultimo_acceso") ? null : r.GetDateTime("ultimo_acceso"),
                Roles = r.IsDBNull("roles") ? "" : r.GetString("roles"),
                IdsRoles = ids.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(int.Parse).ToList()
            });
        }
        return lista;
    }

    public async Task<int?> ObtenerIdPorCorreoAsync(string correo)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ObtenerIdUsuarioPorCorreo", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@correo", correo);
        await conn.OpenAsync();
        var valor = await cmd.ExecuteScalarAsync();
        return valor is null or DBNull ? null : Convert.ToInt32(valor);
    }

    public async Task<ResultadoOperacion> EditarUsuarioAsync(int idUsuario, string nombre, string correo, List<int> idsRoles)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        using var tx = conn.BeginTransaction();
        try
        {
            var r = await EjecutarAsync(conn, tx, "sp_EditarUsuario", ("@id_usuario", idUsuario), ("@nombre", nombre), ("@correo", correo));
            if (!r.Exito) { tx.Rollback(); return r; }

            var roles = await AsignarRolesAsync(conn, tx, idUsuario, idsRoles);
            if (roles is not null) { tx.Rollback(); return roles; }

            tx.Commit();
            return r;
        }
        catch { tx.Rollback(); throw; }
    }

    //Reemplaza los roles de un usuario por los indicados
    public async Task<ResultadoOperacion> AsignarRolesAsync(int idUsuario, List<int> idsRoles)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        using var tx = conn.BeginTransaction();
        try
        {
            var error = await AsignarRolesAsync(conn, tx, idUsuario, idsRoles);
            if (error is not null) { tx.Rollback(); return error; }
            tx.Commit();
            return new ResultadoOperacion { Exito = true, Mensaje = "Roles asignados." };
        }
        catch { tx.Rollback(); throw; }
    }

    private static async Task<ResultadoOperacion?> AsignarRolesAsync(SqlConnection conn, SqlTransaction tx, int idUsuario, List<int> idsRoles)
    {
        await EjecutarAsync(conn, tx, "sp_QuitarRolesUsuario", ("@id_usuario", idUsuario));
        foreach (var idRol in idsRoles.Distinct())
        {
            var r = await EjecutarAsync(conn, tx, "sp_AgregarRolUsuario", ("@id_usuario", idUsuario), ("@id_rol", idRol));
            if (!r.Exito) return r;
        }
        return null;
    }

    //Auditoría
    public async Task RegistrarCambioAsync(int idAdmin, int idUsuario, string accion, string detalle)
    {
        using var conn = new SqlConnection(_connectionString);
        await conn.OpenAsync();
        await EjecutarAsync(conn, null, "sp_RegistrarCambioUsuario",
            ("@id_usuario_admin", idAdmin), ("@id_usuario", idUsuario), ("@accion", accion), ("@detalle", detalle));
    }

    private static async Task<ResultadoOperacion> EjecutarAsync(SqlConnection conn, SqlTransaction? tx, string sp, params (string Nombre, object? Valor)[] parametros)
    {
        using var cmd = new SqlCommand(sp, conn, tx) { CommandType = CommandType.StoredProcedure };
        foreach (var (n, v) in parametros) cmd.Parameters.AddWithValue(n, v ?? DBNull.Value);
        using var r = await cmd.ExecuteReaderAsync();
        if (!await r.ReadAsync()) return new ResultadoOperacion { Exito = false, Mensaje = "Error desconocido" };
        return new ResultadoOperacion
        {
            Exito = Convert.ToInt32(r.GetValue(r.GetOrdinal("exito"))) == 1,
            Mensaje = r.IsDBNull("mensaje") ? "" : r.GetString("mensaje")
        };
    }
}
