using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using PlanningPoker.Data;
using PlanningPoker.Models;

namespace PlanningPoker.GraphQL;

public class PokerQueries
{
    //Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-16 (Planning Poker) funcionando correctamente";

    //Proyectos que el usuario puede ver, con su rol y si puede facilitar
    [Authorize]
    public Task<List<ProyectoPoker>> ListarProyectosPoker(ClaimsPrincipal usuario, [Service] PokerRepository repo)
        => repo.ListarProyectosAsync(UsuarioToken.Id(usuario));

    //Historias que se pueden elegir para una sesión (activas, sin aprobar, fuera de un Sprint)
    [Authorize]
    public Task<List<HistoriaPoker>> HistoriasEstimables(int idProyecto, [Service] PokerRepository repo)
        => repo.ListarHistoriasEstimablesAsync(idProyecto);

    [Authorize]
    public Task<List<SesionPoker>> ListarSesionesPoker(int idProyecto, ClaimsPrincipal usuario, [Service] PokerRepository repo)
        => repo.ListarSesionesAsync(idProyecto, UsuarioToken.Id(usuario));

    //Estado completo de una sesión. La pantalla lo consulta cada 2-3 segundos (polling).
    //Los votos de los demás solo vienen cuando la ronda está revelada.
    [Authorize]
    public Task<EstadoSesionPoker?> ObtenerSesionPoker(int idSesion, ClaimsPrincipal usuario, [Service] PokerRepository repo)
        => repo.ObtenerSesionAsync(idSesion, UsuarioToken.Id(usuario));
}
