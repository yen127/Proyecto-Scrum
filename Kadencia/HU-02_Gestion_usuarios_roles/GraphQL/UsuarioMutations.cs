using System.Security.Claims;
using System.Text.RegularExpressions;
using HU_02_Gestion_usuarios_roles.Data;
using HU_02_Gestion_usuarios_roles.Models;
using HotChocolate;
using HotChocolate.Authorization;

namespace HU_02_Gestion_usuarios_roles.GraphQL
{
    //Solo el Administrador o SuperUsuario gestiona usuarios y roles
    [Authorize(Roles = new[] { "Administrador", "SuperUsuario" })]
    public class UsuarioMutations
    {
        private static readonly string[] RolesAdmin = { "Administrador", "SuperUsuario" };

        //Crea el usuario con uno o varios roles.
        public async Task<string> CrearUsuario(
            CrearUsuarioInput input,
            ClaimsPrincipal usuario,
            [Service] UsuarioRepository repo)
        {
            var nombre = (input.Nombre ?? "").Trim();
            var correo = (input.Correo ?? "").Trim().ToLowerInvariant();
            var roles = (input.IdsRoles is { Count: > 0 } ? input.IdsRoles : new List<int> { input.IdRol })
                        .Where(id => id > 0).Distinct().ToList();

            ValidarDatos(nombre, correo, roles);
            ValidarPassword(input.Password);

            //Crear con el procedimiento original
            var (exito, mensaje) = await repo.CrearUsuarioAsync(nombre, correo, input.Password, roles[0]);
            if (!exito)
                throw new GraphQLException(mensaje);

            //Si eligieron más de un rol, se asignan todos
            var idNuevo = await repo.ObtenerIdPorCorreoAsync(correo);
            if (idNuevo is int id)
            {
                if (roles.Count > 1)
                {
                    var r = await repo.AsignarRolesAsync(id, roles);
                    if (!r.Exito)
                        throw new GraphQLException($"El usuario se creó, pero no se pudieron asignar todos sus roles: {r.Mensaje}");
                }
                await repo.RegistrarCambioAsync(IdUsuario(usuario), id, "Crear usuario", $"{nombre} ({correo})");
            }
            return mensaje;
        }

        //Edita nombre, correo y roles
        public async Task<string> EditarUsuario(
            int idUsuario,
            EditarUsuarioInput input,
            ClaimsPrincipal usuario,
            [Service] UsuarioRepository repo)
        {
            var nombre = (input.Nombre ?? "").Trim();
            var correo = (input.Correo ?? "").Trim().ToLowerInvariant();
            var roles = (input.IdsRoles ?? new()).Where(id => id > 0).Distinct().ToList();
            ValidarDatos(nombre, correo, roles);

            //Protección:
            if (idUsuario == IdUsuario(usuario))
            {
                var todos = await repo.ListarRolesAsync();
                var nombres = todos.Where(r => roles.Contains(r.Id)).Select(r => r.Nombre);
                if (!nombres.Any(n => RolesAdmin.Contains(n, StringComparer.OrdinalIgnoreCase)))
                    throw new GraphQLException("No puedes quitarte a ti mismo el rol de Administrador: te quedarías sin acceso a esta pantalla.");
            }

            var res = await repo.EditarUsuarioAsync(idUsuario, nombre, correo, roles);
            if (!res.Exito)
                throw new GraphQLException(res.Mensaje);

            await repo.RegistrarCambioAsync(IdUsuario(usuario), idUsuario, "Editar usuario", $"{nombre} ({correo})");
            return res.Mensaje;
        }

        //Activar / desactivar
        public async Task<bool> CambiarEstadoUsuario(
            int idUsuario,
            bool activo,
            ClaimsPrincipal usuario,
            [Service] UsuarioRepository repo)
        {
            if (!activo && idUsuario == IdUsuario(usuario))
                throw new GraphQLException("No puedes desactivar tu propio usuario.");

            var ok = await repo.CambiarEstadoAsync(idUsuario, activo);
            if (!ok)
                throw new GraphQLException("No se pudo cambiar el estado del usuario.");

            await repo.RegistrarCambioAsync(IdUsuario(usuario), idUsuario, activo ? "Activar usuario" : "Desactivar usuario", "");
            return true;
        }


        private static void ValidarDatos(string nombre, string correo, List<int> roles)
        {
            if (nombre.Length == 0)
                throw new GraphQLException("El nombre es obligatorio.");
            if (!Regex.IsMatch(correo, @"^[^@\s]+@[^@\s]+\.[a-z]{2,}$", RegexOptions.IgnoreCase))
                throw new GraphQLException("Escribe un correo válido, por ejemplo nombre@kadencia.cr.");
            if (roles.Count == 0)
                throw new GraphQLException("Asigna al menos un rol al usuario.");
        }

        private static void ValidarPassword(string? password)
        {
            if (string.IsNullOrEmpty(password) || password.Length < 8 || !password.Any(char.IsDigit) || !password.Any(char.IsUpper))
                throw new GraphQLException("La contraseña debe tener al menos 8 caracteres, con un número y una mayúscula.");
        }

        private static int IdUsuario(ClaimsPrincipal usuario)
        {
            var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? usuario.FindFirst("nameid")?.Value;
            if (int.TryParse(valor, out var id)) return id;
            throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
        }
    }
}
