using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_07_Tareas.Data;
using HU_07_Tareas.Models;

namespace HU_07_Tareas.GraphQL;

public class TareaQueries
{
    //Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-07 funcionando correctamente";

    [Authorize]
    public Task<List<SprintTarea>> ListarSprints([Service] TareaRepository repo)
        => repo.ListarSprintsAsync();

    [Authorize]
    public Task<List<Tarea>> ListarTareas(int idSprint, ClaimsPrincipal usuario, [Service] TareaRepository repo, bool soloMias = false)
        => repo.ListarTareasAsync(idSprint, soloMias ? TareaMutations.IdUsuario(usuario) : null);

    [Authorize]
    public Task<List<HistoriaTarea>> ListarHistoriasSprint(int idSprint, [Service] TareaRepository repo)
        => repo.ListarHistoriasAsync(idSprint);

    [Authorize]
    public Task<List<ResponsableTarea>> ListarResponsables(int idSprint, [Service] TareaRepository repo)
        => repo.ListarResponsablesAsync(idSprint);

    [Authorize]
    public Task<List<CambioTarea>> ListarHistorial(int idSprint, [Service] TareaRepository repo)
        => repo.ListarHistorialAsync(idSprint);
}
