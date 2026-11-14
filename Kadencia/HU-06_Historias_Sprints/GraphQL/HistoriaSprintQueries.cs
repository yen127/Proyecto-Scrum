using HotChocolate;
using HotChocolate.Authorization;
using HU_06_Historias_Sprints.Data;
using HU_06_Historias_Sprints.Models;

namespace HU_06_Historias_Sprints.GraphQL;

public class HistoriaSprintQueries
{
    // Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-06 funcionando correctamente";

    // Sprints para el selector (si no se manda idProyecto, trae todos)
    [Authorize]
    public Task<List<Sprint>> ListarSprints(int? idProyecto, [Service] SprintBacklogRepository repo)
        => repo.ListarSprintsAsync(idProyecto);

    [Authorize]
    public Task<Sprint?> ObtenerSprint(int idSprint, [Service] SprintBacklogRepository repo)
        => repo.ObtenerSprintAsync(idSprint);

    // Sprint Backlog: historias comprometidas en el Sprint
    [Authorize]
    public Task<List<HistoriaSprint>> ListarHistoriasSprint(int idSprint, [Service] SprintBacklogRepository repo)
        => repo.ListarHistoriasSprintAsync(idSprint);

    // Product Backlog del proyecto que todavía puede entrar al Sprint
    [Authorize]
    public Task<List<HistoriaSprint>> ListarHistoriasDisponibles(int idSprint, [Service] SprintBacklogRepository repo)
        => repo.ListarHistoriasDisponiblesAsync(idSprint);
}
