using HU_02_Gestion_usuarios_roles.Data;
using HU_02_Gestion_usuarios_roles.Models;
using HotChocolate;
using HotChocolate.Authorization;

namespace HU_02_Gestion_usuarios_roles.GraphQL
{
    public class UsuarioQueries
    {
        public string Ping() => "API HU-02 funcionando correctamente";

        //Consulta para listar todos los usuarios
        [Authorize(Roles = new[] { "Administrador", "SuperUsuario" })]
        public async Task<List<UsuarioDto>> ListarUsuarios([Service] UsuarioRepository repo)
        {
            return await repo.ListarUsuariosAsync();
        }

        //Usuarios para la pantalla de gestión: incluye ids de roles, bloqueo y último acceso
        [Authorize(Roles = new[] { "Administrador", "SuperUsuario" })]
        public Task<List<UsuarioGestion>> UsuariosGestion([Service] UsuarioRepository repo)
            => repo.ListarUsuariosGestionAsync();

        [Authorize]
        public async Task<List<RolDto>> ListarRoles([Service] UsuarioRepository repo)
        {
            return await repo.ListarRolesAsync();
        }
    }
}
