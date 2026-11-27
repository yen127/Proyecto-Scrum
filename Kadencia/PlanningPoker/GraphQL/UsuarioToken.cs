using System.Security.Claims;
using HotChocolate;

namespace PlanningPoker.GraphQL;

public static class UsuarioToken
{
    //El id del usuario viene dentro del token que generó la HU-01 (claim NameIdentifier).
    //Así el voto y cada cambio quedan con el usuario real y no con uno que mande el frontend.
    public static int Id(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value
                 ?? usuario.FindFirst("nameid")?.Value;
        if (int.TryParse(valor, out var id)) return id;
        throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
    }
}
