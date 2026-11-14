using HU_01_InicioSesion.Data;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using HotChocolate;
using HU_01_InicioSesion.Models;

namespace HU_01_InicioSesion.GraphQL;

public class AuthMutations
{
    public async Task<AuthPayload> Login(
        LoginInput input,
        [Service] AuthRepository repo,
        [Service] IConfiguration config,
        [GlobalState("IpAddress")] string? ip)
    {
        // 1. Bloqueo: si ya venció se limpia solo; si sigue vigente, no se deja entrar
        //    (5 intentos fallidos = 30 minutos, ver HU01_BloqueoCuenta.sql)
        var minutosBloqueo = await repo.RevisarBloqueoAsync(input.Email);
        if (minutosBloqueo > 0)
        {
            await repo.RegistrarIntentoFallidoAsync(input.Email, ip ?? "");   // se registra, pero no alarga el bloqueo
            throw new GraphQLException(
                $"La cuenta está bloqueada por varios intentos fallidos. Intenta de nuevo en {minutosBloqueo} minuto{(minutosBloqueo == 1 ? "" : "s")}.");
        }

        var usuario = await repo.ObtenerUsuarioPorCorreoAsync(input.Email);

        if (usuario == null)
        {
            await repo.RegistrarIntentoFallidoAsync(input.Email, ip ?? "");
            throw new GraphQLException("Credenciales incorrectas");
        }

        // Si la contraseña se guardó a mano (texto plano u otro formato), BCrypt lanza
        // una excepción y GraphQL solo mostraba "Unexpected Execution Error".
        bool passwordCorrecta;
        try
        {
            passwordCorrecta = !string.IsNullOrEmpty(usuario.PasswordHash)
                && BCrypt.Net.BCrypt.Verify(input.Password, usuario.PasswordHash);
        }
        catch (BCrypt.Net.SaltParseException)
        {
            throw new GraphQLException(
                "La contraseña de este usuario no está guardada con BCrypt. " +
                "Créalo desde la gestión de usuarios (HU-02) o actualiza su password_hash con un hash BCrypt.");
        }

        if (!passwordCorrecta)
        {
            await repo.RegistrarIntentoFallidoAsync(input.Email, ip ?? "");
            throw new GraphQLException("Credenciales incorrectas");
        }

        var resultado = await repo.LoginExitosoAsync(input.Email, ip ?? "");

        if (!resultado.Exito)
        {
            throw new GraphQLException(resultado.Mensaje);
        }

        // 2. Login correcto: el contador de intentos fallidos vuelve a cero
        await repo.ReiniciarIntentosAsync(input.Email);

        // Sin rol no se puede controlar el acceso: se rechaza con un mensaje claro.
        // (Antes "resultado.Rol!" dejaba pasar el null y GraphQL fallaba con
        //  "Cannot return null for non-nullable field")
        if (string.IsNullOrWhiteSpace(resultado.Rol))
        {
            throw new GraphQLException("Tu usuario no tiene un rol asignado. Pídele al administrador que te asigne uno.");
        }

        var secret = config["Jwt:Secret"]!; // la misma clave que valida Program.cs
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new Claim(ClaimTypes.NameIdentifier, resultado.IdUsuario.ToString()),
            new Claim(ClaimTypes.Email, input.Email)
        };

        // Si el usuario tiene varios roles ("Product Owner, Administrador"),
        // se agrega un claim por rol para que [Authorize(Roles = ...)] los reconozca.
        foreach (var rol in resultado.Rol.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            claims.Add(new Claim(ClaimTypes.Role, rol));
        }

        var token = new JwtSecurityToken(
            claims: claims,
            expires: DateTime.UtcNow.AddHours(2),
            signingCredentials: creds
        );

        return new AuthPayload
        {
            Token = new JwtSecurityTokenHandler().WriteToken(token),
            User = new UserType
            {
                Id = resultado.IdUsuario.ToString(),
                Nombre = resultado.Nombre ?? usuario.Nombre,
                Email = input.Email,
                Rol = resultado.Rol
            }
        };
    }
}
