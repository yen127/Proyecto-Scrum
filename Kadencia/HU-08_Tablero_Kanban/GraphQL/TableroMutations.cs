using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_08_Tablero_Kanban.Data;

namespace HU_08_Tablero_Kanban.GraphQL;

public class TableroMutations
{
    private static readonly string[] Columnas = { "Pendiente", "En progreso", "En revisión", "Finalizado" };

    // Mover una tarjeta a otra columna. El SP revisa que sea el responsable o el Scrum Master.
    [Authorize]
    public async Task<string> MoverTarea(int idTarea, string estado, ClaimsPrincipal usuario, [Service] TableroRepository repo)
    {
        if (!Columnas.Contains(estado))
            throw new GraphQLException("Columna inválida: usa Pendiente, En progreso, En revisión o Finalizado.");
        var r = await repo.MoverAsync(idTarea, estado, Usuario.Id(usuario), Usuario.EsGestor(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }
}
