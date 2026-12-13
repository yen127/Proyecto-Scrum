using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_09_Impedimentos.Data;

namespace HU_09_Impedimentos.GraphQL;

// Los SP validan quién puede hacer cada cosa; aquí solo se arma la llamada con los datos del token.
public class ImpedimentoMutations
{
    private static readonly string[] Prioridades = { "Alta", "Media", "Baja" };

    // Cualquier integrante del proyecto reporta un bloqueo (descripción y prioridad obligatorias)
    [Authorize]
    public async Task<ImpedimentoPayload> RegistrarImpedimento(ImpedimentoInput input, ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
    {
        if (!Prioridades.Contains(input.Prioridad))
            throw new GraphQLException("La prioridad es obligatoria: Alta, Media o Baja.");
        var r = await repo.RegistrarAsync(input.IdProyecto, input.Descripcion, input.Prioridad, input.IdHistoria, input.IdTarea,
            Fechas.Leer(input.FechaLimite, "La fecha límite"), input.IdResponsable, Usuario.Id(usuario), Usuario.EsGestor(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return new ImpedimentoPayload { IdImpedimento = r.Id, Mensaje = r.Mensaje };
    }

    [Authorize]
    public async Task<string> EditarImpedimento(int idImpedimento, EditarImpedimentoInput input, ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
    {
        if (!Prioridades.Contains(input.Prioridad))
            throw new GraphQLException("La prioridad es obligatoria: Alta, Media o Baja.");
        var r = await repo.EditarAsync(idImpedimento, input.Descripcion, input.Prioridad, input.IdHistoria, input.IdTarea,
            Fechas.Leer(input.FechaLimite, "La fecha límite"), Usuario.Id(usuario), Usuario.EsGestor(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    // Scrum Master: elige quién atiende (el impedimento pasa a "En atención")
    [Authorize]
    public async Task<string> AsignarResponsable(int idImpedimento, int idResponsable, ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
    {
        var r = await repo.AsignarResponsableAsync(idImpedimento, idResponsable, Usuario.Id(usuario), Usuario.EsGestor(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    // Solución y fecha obligatorias. El bloqueo termina cuando la solución se aprueba.
    [Authorize]
    public async Task<string> ResolverImpedimento(ResolverImpedimentoInput input, ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
    {
        var fecha = Fechas.Leer(input.FechaSolucion, "La fecha de solución");
        var r = await repo.ResolverAsync(input.IdImpedimento, input.Solucion, fecha, input.Aprobar,
            Usuario.Id(usuario), Usuario.EsGestor(usuario), Usuario.EsGestion(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    [Authorize]
    public async Task<string> AprobarSolucion(int idImpedimento, ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
    {
        var r = await repo.AprobarSolucionAsync(idImpedimento, Usuario.Id(usuario), Usuario.EsGestion(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    [Authorize]
    public async Task<string> ReabrirImpedimento(int idImpedimento, ClaimsPrincipal usuario, [Service] ImpedimentoRepository repo)
    {
        var r = await repo.ReabrirAsync(idImpedimento, Usuario.Id(usuario), Usuario.EsGestion(usuario));
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }
}
