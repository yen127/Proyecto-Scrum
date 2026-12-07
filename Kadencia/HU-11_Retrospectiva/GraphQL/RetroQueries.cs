using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_11_Retrospectiva.Data;
using HU_11_Retrospectiva.Models;

namespace HU_11_Retrospectiva.GraphQL;

public class RetroQueries
{
    // Consulta de prueba para verificar que la API levanta
    public string Ping() => "API HU-11 funcionando correctamente";

    // Sprints en curso o cerrados con su retrospectiva: selector e historial
    [Authorize]
    public Task<List<RetroSprint>> ListarRetrospectivas(ClaimsPrincipal usuario, [Service] RetroRepository repo)
        => repo.ListarAsync(Usuario.Id(usuario), Usuario.EsGestion(usuario));

    [Authorize]
    public Task<List<ItemRetro>> ItemsRetro(int idRetro, [Service] RetroRepository repo) => repo.ListarItemsAsync(idRetro);

    [Authorize]
    public Task<List<AccionRetro>> AccionesRetro(int idRetro, [Service] RetroRepository repo) => repo.ListarAccionesAsync(idRetro);

    // Acciones sin cumplir de retrospectivas anteriores del mismo proyecto (seguimiento)
    [Authorize]
    public Task<List<AccionRetro>> AccionesAnteriores(int idRetro, [Service] RetroRepository repo) => repo.ListarAccionesAnterioresAsync(idRetro);

    // Resumen automático: horas planificadas vs reales por integrante
    [Authorize]
    public Task<List<ResumenIntegrante>> ResumenRetro(int idRetro, [Service] RetroRepository repo) => repo.ResumenAsync(idRetro);
}
