using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_03_Proyectos.Data;
using HU_03_Proyectos.Models;

namespace HU_03_Proyectos.GraphQL;

public class ProyectoQueries
{
    //Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-03 funcionando correctamente";

    private static readonly string[] RolesVenTodos = { "Administrador", "SuperUsuario", "Product Owner", "Scrum Master" };

    [Authorize]
    public Task<List<Proyecto>> ListarProyectos(ClaimsPrincipal usuario, [Service] ProyectoRepository repo, bool soloMios = false)
    {
        var puedeVerTodos = RolesVenTodos.Any(usuario.IsInRole);
        return repo.ListarProyectosAsync(soloMios || !puedeVerTodos ? IdUsuario(usuario) : null);
    }

    //Usuarios activos para el selector de miembros
    [Authorize]
    public Task<List<UsuarioAsignable>> ListarUsuariosAsignables([Service] ProyectoRepository repo)
        => repo.ListarUsuariosAsignablesAsync();

    //Roles que acepta la tabla ProyectoMiembro
    [Authorize]
    public Task<List<string>> ListarRolesProyecto([Service] ProyectoRepository repo)
        => repo.ListarRolesProyectoAsync();

    internal static int IdUsuario(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? usuario.FindFirst("nameid")?.Value;
        if (int.TryParse(valor, out var id)) return id;
        throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
    }
}
