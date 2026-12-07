using System.Security.Claims;
using HotChocolate;

namespace HU_13_Daily_Scrum.GraphQL;

// Datos del usuario que vienen DENTRO del token de la HU-01.
// Así el cambio queda registrado con el usuario real y no con uno que mande el frontend.
public static class Usuario
{
    public static int Id(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value
                 ?? usuario.FindFirst("nameid")?.Value;
        if (int.TryParse(valor, out var id)) return id;
        throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
    }

    // Scrum Master, Product Owner, Administrador y SuperUsuario ven todos los Sprints
    public static bool EsGestion(ClaimsPrincipal usuario)
        => new[] { "Scrum Master", "Product Owner", "Administrador", "SuperUsuario" }.Any(usuario.IsInRole);
}
