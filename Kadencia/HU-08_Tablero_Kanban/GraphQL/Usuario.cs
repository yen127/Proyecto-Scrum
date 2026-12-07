using System.Security.Claims;
using HotChocolate;

namespace HU_08_Tablero_Kanban.GraphQL;

// Datos del usuario que vienen DENTRO del token de la HU-01
public static class Usuario
{
    public static int Id(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? usuario.FindFirst("nameid")?.Value;
        if (int.TryParse(valor, out var id)) return id;
        throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
    }

    // Ven todos los Sprints: Scrum Master, Product Owner, Administrador y SuperUsuario
    public static bool EsGestion(ClaimsPrincipal usuario)
        => new[] { "Scrum Master", "Product Owner", "Administrador", "SuperUsuario" }.Any(usuario.IsInRole);

    // Mueven cualquier tarjeta (igual que en la HU-07): Scrum Master, Administrador y SuperUsuario
    public static bool EsGestor(ClaimsPrincipal usuario)
        => new[] { "Scrum Master", "Administrador", "SuperUsuario" }.Any(usuario.IsInRole);
}
