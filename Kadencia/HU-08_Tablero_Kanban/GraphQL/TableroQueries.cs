using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_08_Tablero_Kanban.Data;
using HU_08_Tablero_Kanban.Models;

namespace HU_08_Tablero_Kanban.GraphQL;

public class TableroQueries
{
    // Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-08 funcionando correctamente";

    [Authorize]
    public Task<List<SprintTablero>> ListarSprintsTablero(ClaimsPrincipal usuario, [Service] TableroRepository repo)
        => repo.ListarSprintsAsync(Usuario.Id(usuario), Usuario.EsGestion(usuario));

    // Todas las tarjetas del Sprint; el filtro "solo mis tareas" se hace en la pantalla
    [Authorize]
    public Task<List<TarjetaTablero>> TableroSprint(int idSprint, [Service] TableroRepository repo)
        => repo.ListarTableroAsync(idSprint);
}
