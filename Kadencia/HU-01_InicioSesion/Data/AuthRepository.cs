using System.Data;
using Microsoft.Data.SqlClient;
using HU_01_InicioSesion.Models;

namespace HU_01_InicioSesion.Data;

public class AuthRepository
{
    private readonly string _connectionString;

    public AuthRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    public async Task<UsuarioDb?> ObtenerUsuarioPorCorreoAsync(string correo)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ObtenerUsuarioPorCorreo", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@correo", correo);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();

        if (await reader.ReadAsync())
        {
            return new UsuarioDb
            {
                // IsDBNull: si la BD trae NULL en alguna columna no se cae el login
                IdUsuario = reader.GetInt32("id_usuario"),
                Nombre = reader.IsDBNull("nombre") ? "" : reader.GetString("nombre"),
                Correo = reader.IsDBNull("correo") ? "" : reader.GetString("correo"),
                PasswordHash = reader.IsDBNull("password_hash") ? "" : reader.GetString("password_hash"),
                Activo = !reader.IsDBNull("activo") && reader.GetBoolean("activo"),
                IntentosFallidos = reader.IsDBNull("intentos_fallidos") ? 0 : Convert.ToInt32(reader.GetValue(reader.GetOrdinal("intentos_fallidos"))),
                BloqueadoHasta = reader.IsDBNull("bloqueado_hasta") ? null : reader.GetDateTime("bloqueado_hasta")
            };
        }
        return null;
    }

    public async Task<LoginResult> LoginExitosoAsync(string correo, string ip)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_Login", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@correo", correo);
        cmd.Parameters.AddWithValue("@password_hash", "");
        cmd.Parameters.AddWithValue("@ip", (object?)ip ?? DBNull.Value);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();

        if (await reader.ReadAsync())
        {
            return new LoginResult
            {
                Exito = !reader.IsDBNull("exito") && Convert.ToInt32(reader.GetValue(reader.GetOrdinal("exito"))) == 1,
                Mensaje = reader.IsDBNull("mensaje") ? "" : reader.GetString("mensaje"),
                IdUsuario = reader.IsDBNull("id_usuario") ? 0 : reader.GetInt32("id_usuario"),
                Nombre = reader.IsDBNull("nombre") ? null : reader.GetString("nombre"),
                Rol = reader.IsDBNull("rol") ? null : reader.GetString("rol")
            };
        }
        return new LoginResult { Exito = false, Mensaje = "Error desconocido" };
    }

    public async Task RegistrarIntentoFallidoAsync(string correo, string ip)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_RegistrarIntentoFallido", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@correo", correo);
        cmd.Parameters.AddWithValue("@ip", (object?)ip ?? DBNull.Value);

        await conn.OpenAsync();
        await cmd.ExecuteNonQueryAsync();
    }

    // Limpia un bloqueo vencido y devuelve los minutos que le quedan (0 = no bloqueada)
    public async Task<int> RevisarBloqueoAsync(string correo)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_RevisarBloqueo", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@correo", correo);
        await conn.OpenAsync();
        var valor = await cmd.ExecuteScalarAsync();
        return valor is null or DBNull ? 0 : Convert.ToInt32(valor);
    }

    // Tras un inicio de sesión correcto, el contador de intentos vuelve a cero
    public async Task ReiniciarIntentosAsync(string correo)
    {
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ReiniciarIntentos", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@correo", correo);
        await conn.OpenAsync();
        await cmd.ExecuteNonQueryAsync();
    }
}
