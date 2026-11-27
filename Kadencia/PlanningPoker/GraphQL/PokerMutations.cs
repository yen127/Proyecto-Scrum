using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using PlanningPoker.Data;

namespace PlanningPoker.GraphQL;

[Authorize]
public class PokerMutations
{
    public async Task<PokerPayload> CrearSesionPoker(
        CrearSesionPokerInput input, ClaimsPrincipal usuario, [Service] PokerRepository repo)
    {
        var ids = string.Join(",", (input.IdsHistorias ?? new List<int>()).Distinct());
        var r = await repo.CrearSesionAsync(input.IdProyecto, input.Nombre, ids, UsuarioToken.Id(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return new PokerPayload { IdSesion = r.Id, Mensaje = r.Mensaje };
    }

    public async Task<string> VotarPoker(int idRonda, int valor, ClaimsPrincipal usuario, [Service] PokerRepository repo)
    {
        var r = await repo.VotarAsync(idRonda, valor, UsuarioToken.Id(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    public async Task<string> RevelarVotos(int idRonda, ClaimsPrincipal usuario, [Service] PokerRepository repo)
    {
        var r = await repo.RevelarAsync(idRonda, UsuarioToken.Id(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    public async Task<string> NuevaRondaPoker(int idRonda, ClaimsPrincipal usuario, [Service] PokerRepository repo)
    {
        var r = await repo.NuevaRondaAsync(idRonda, UsuarioToken.Id(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    public async Task<string> ConfirmarEstimacion(int idRonda, int valor, ClaimsPrincipal usuario, [Service] PokerRepository repo)
    {
        var r = await repo.ConfirmarEstimacionAsync(idRonda, valor, UsuarioToken.Id(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    public async Task<string> SiguienteHistoriaPoker(int idSesion, ClaimsPrincipal usuario, [Service] PokerRepository repo)
    {
        var r = await repo.SiguienteHistoriaAsync(idSesion, UsuarioToken.Id(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    public async Task<string> OmitirHistoriaPoker(int idSesion, ClaimsPrincipal usuario, [Service] PokerRepository repo)
    {
        var r = await repo.OmitirHistoriaAsync(idSesion, UsuarioToken.Id(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    public async Task<string> CerrarSesionPoker(int idSesion, ClaimsPrincipal usuario, [Service] PokerRepository repo)
    {
        var r = await repo.CerrarSesionAsync(idSesion, UsuarioToken.Id(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }
}
