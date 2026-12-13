using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_10_Dashboard.Data;
using HU_10_Dashboard.Models;

namespace HU_10_Dashboard.GraphQL;

public class DashboardQueries
{
    // Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-10 funcionando correctamente";

    // Sprints que el usuario puede consultar: el actual primero y también los anteriores
    [Authorize]
    public Task<List<SprintDashboard>> ListarSprintsDashboard(ClaimsPrincipal usuario, [Service] DashboardRepository repo)
        => repo.ListarSprintsAsync(Usuario.Id(usuario), Usuario.EsGestion(usuario));

    // Indicadores del Sprint. Devuelve null si no existe o el usuario no tiene acceso.
    [Authorize]
    public Task<DashboardSprint?> DashboardSprint(int idSprint, ClaimsPrincipal usuario, [Service] DashboardRepository repo)
        => repo.ObtenerDashboardAsync(idSprint, Usuario.Id(usuario), Usuario.EsGestion(usuario));
}
