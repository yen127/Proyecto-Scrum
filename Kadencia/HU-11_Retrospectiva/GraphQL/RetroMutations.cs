using System.Globalization;
using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_11_Retrospectiva.Data;
using HU_11_Retrospectiva.Models;

namespace HU_11_Retrospectiva.GraphQL;

public class RetroMutations
{
    // Facilita la retrospectiva: Scrum Master (SuperUsuario cuenta como Administrador)
    private const string SM = "Scrum Master", ADMIN = "Administrador", SUPER = "SuperUsuario";

    // ------------------------- Scrum Master -------------------------

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> AbrirRetrospectiva(int idSprint, ClaimsPrincipal usuario, [Service] RetroRepository repo)
        => Resultado(await repo.AbrirAsync(idSprint, Usuario.Id(usuario)));

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> CerrarRetrospectiva(int idRetro, ClaimsPrincipal usuario, [Service] RetroRepository repo)
        => Resultado(await repo.CerrarAsync(idRetro, Usuario.Id(usuario)));

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> AgregarAccionRetro(AccionRetroInput input, ClaimsPrincipal usuario, [Service] RetroRepository repo)
    {
        if ((input.Descripcion ?? "").Trim().Length > 1000) throw new GraphQLException("La acción puede tener como máximo 1000 caracteres.");
        if (!DateTime.TryParseExact((input.FechaLimite ?? "").Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var fecha))
            throw new GraphQLException("La fecha límite debe tener el formato yyyy-MM-dd.");
        return Resultado(await repo.AgregarAccionAsync(input.IdRetro, input.Descripcion ?? "", input.IdResponsable, fecha, Usuario.Id(usuario)));
    }

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> EliminarAccionRetro(int idAccion, ClaimsPrincipal usuario, [Service] RetroRepository repo)
        => Resultado(await repo.EliminarAccionAsync(idAccion, Usuario.Id(usuario)));

    // ------------------------- Equipo -------------------------

    // Cualquier integrante del proyecto (el SP lo revisa)
    [Authorize]
    public async Task<string> AgregarItemRetro(ItemRetroInput input, ClaimsPrincipal usuario, [Service] RetroRepository repo)
    {
        if ((input.Descripcion ?? "").Trim().Length > 1000) throw new GraphQLException("El aporte puede tener como máximo 1000 caracteres.");
        return Resultado(await repo.AgregarItemAsync(input.IdRetro, Usuario.Id(usuario), input.Categoria ?? "", input.Descripcion ?? "", Usuario.EsGestion(usuario)));
    }

    // Su autor o el Scrum Master
    [Authorize]
    public async Task<string> EliminarItemRetro(int idItem, ClaimsPrincipal usuario, [Service] RetroRepository repo)
        => Resultado(await repo.EliminarItemAsync(idItem, Usuario.Id(usuario), Usuario.EsGestor(usuario)));

    // Seguimiento de una acción: su responsable o el Scrum Master
    [Authorize]
    public async Task<string> ActualizarEstadoAccion(int idAccion, string estado, ClaimsPrincipal usuario, [Service] RetroRepository repo)
        => Resultado(await repo.ActualizarEstadoAccionAsync(idAccion, estado ?? "", Usuario.Id(usuario), Usuario.EsGestor(usuario)));

    private static string Resultado(ResultadoOperacion r)
    {
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }
}
