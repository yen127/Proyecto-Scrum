using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_13_Daily_Scrum.Data;
using HU_13_Daily_Scrum.Models;

namespace HU_13_Daily_Scrum.GraphQL;

public class DailyQueries
{
    // Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-13 funcionando correctamente";

    // Sprints para el selector. El equipo solo ve los de sus proyectos;
    // Scrum Master, Product Owner y Administrador ven todos.
    [Authorize]
    public Task<List<SprintDaily>> ListarSprintsDaily(ClaimsPrincipal usuario, [Service] DailyRepository repo)
        => repo.ListarSprintsAsync(Usuario.Id(usuario), Usuario.EsGestion(usuario));

    // Dailies del Sprint con asistencia, duración real e impedimentos del día
    [Authorize]
    public Task<List<Daily>> ListarDailies(int idSprint, [Service] DailyRepository repo)
        => repo.ListarDailiesAsync(idSprint);

    // Respuestas del equipo a las tres preguntas
    [Authorize]
    public Task<List<ActualizacionDaily>> ListarActualizaciones(int idDaily, [Service] DailyRepository repo)
        => repo.ListarActualizacionesAsync(idDaily);

    // Integrantes del proyecto: si respondieron, si avisaron ausencia y si asistieron
    [Authorize]
    public Task<List<IntegranteDaily>> ListarEquipoDaily(int idDaily, [Service] DailyRepository repo)
        => repo.ListarEquipoAsync(idDaily);
}
