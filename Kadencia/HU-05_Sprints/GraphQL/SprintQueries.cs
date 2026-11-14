using HotChocolate;
using HotChocolate.Authorization;
using HU_05_Sprints.Data;
using HU_05_Sprints.Models;

namespace HU_05_Sprints.GraphQL;

public class SprintQueries
{
    //Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-05 funcionando correctamente";

    //Proyectos para el selector de la pantalla
    [Authorize] 
    public Task<List<ProyectoSprint>> ListarProyectos([Service] SprintRepository repo)
        => repo.ListarProyectosAsync();

    
    [Authorize]
    public Task<List<Sprint>> ListarSprints(int? idProyecto, [Service] SprintRepository repo)
        => repo.ListarSprintsAsync(idProyecto);
}
