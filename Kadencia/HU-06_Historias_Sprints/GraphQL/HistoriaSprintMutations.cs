using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_06_Historias_Sprints.Data;

namespace HU_06_Historias_Sprints.GraphQL;

// Planifican el Sprint: Scrum Master, Product Owner y Administrador (SuperUsuario cuenta como Administrador).
// Los miembros del equipo consultan el compromiso (queries) pero no lo modifican.
[Authorize(Roles = new[] { "Scrum Master", "Product Owner", "Administrador", "SuperUsuario" })]
public class HistoriaSprintMutations
{
    public async Task<string> AgregarHistoriaSprint(
        int idSprint, int idHistoria, ClaimsPrincipal usuario, [Service] SprintBacklogRepository repo)
    {
        var r = await repo.AgregarHistoriaAsync(idSprint, idHistoria, IdUsuario(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    public async Task<string> QuitarHistoriaSprint(
        int idSprint, int idHistoria, ClaimsPrincipal usuario, [Service] SprintBacklogRepository repo)
    {
        var r = await repo.QuitarHistoriaAsync(idSprint, idHistoria, IdUsuario(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    public async Task<string> ConfirmarCompromisoSprint(
        int idSprint, ClaimsPrincipal usuario, [Service] SprintBacklogRepository repo)
    {
        var r = await repo.ConfirmarCompromisoAsync(idSprint, IdUsuario(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    // El id del usuario viene dentro del token que generó la HU-01 (claim NameIdentifier).
    // Así el cambio queda registrado con el usuario real y no con uno que mande el frontend.
    private static int IdUsuario(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value
                 ?? usuario.FindFirst("nameid")?.Value;
        if (int.TryParse(valor, out var id)) return id;
        throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
    }
}
