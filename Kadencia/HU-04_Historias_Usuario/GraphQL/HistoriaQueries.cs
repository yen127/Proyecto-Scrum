using HotChocolate;
using HotChocolate.Authorization;
using HU_04_Historias_Usuario.Data;
using HU_04_Historias_Usuario.Models;

namespace HU_04_Historias_Usuario.GraphQL;

public class HistoriaQueries
{
    // Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-04 funcionando correctamente";

    // Proyectos activos (para el selector del backlog)
    [Authorize]
    public Task<List<ProyectoBacklog>> ListarProyectos([Service] BacklogRepository repo)
        => repo.ListarProyectosAsync();

    // Product Backlog del proyecto en orden de prioridad, con sus criterios
    [Authorize]
    public Task<List<HistoriaBacklog>> ProductBacklog(int idProyecto, [Service] BacklogRepository repo)
        => repo.ListarBacklogAsync(idProyecto);
}
