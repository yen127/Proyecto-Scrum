using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_09_Impedimentos.Data;
using HU_09_Impedimentos.Models;

namespace HU_09_Impedimentos.GraphQL;

public class ImpedimentoQueries
{
    // Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-09 funcionando correctamente";

    // Proyectos que el usuario puede ver (el equipo, los suyos; la gestión, todos)
    [Authorize]
    public Task<List<ProyectoImpedimento>> ListarProyectosImpedimentos(ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
        => repo.ListarProyectosAsync(Usuario.Id(usuario), Usuario.EsGestion(usuario));

    // Todos los impedimentos del proyecto; los filtros por estado se hacen en la pantalla
    [Authorize]
    public Task<List<Impedimento>> ListarImpedimentos(int idProyecto, ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
        => repo.ListarImpedimentosAsync(idProyecto, Usuario.Id(usuario), Usuario.EsGestion(usuario));

    // Bloqueos vigentes y reportados en las fechas del Sprint (los usa la Daily Scrum)
    [Authorize]
    public Task<List<Impedimento>> ImpedimentosSprint(int idSprint, ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
        => repo.ListarImpedimentosSprintAsync(idSprint, Usuario.Id(usuario), Usuario.EsGestion(usuario));

    // Opciones del formulario
    [Authorize]
    public Task<List<HistoriaImpedimento>> HistoriasImpedimento(int idProyecto, [Service] ImpedimentoRepository repo)
        => repo.ListarHistoriasAsync(idProyecto);

    [Authorize]
    public Task<List<TareaImpedimento>> TareasImpedimento(int idProyecto, [Service] ImpedimentoRepository repo)
        => repo.ListarTareasAsync(idProyecto);

    [Authorize]
    public Task<List<ResponsableImpedimento>> ResponsablesImpedimento(int idProyecto, [Service] ImpedimentoRepository repo)
        => repo.ListarResponsablesAsync(idProyecto);
}
