using System.Globalization;
using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_05_Sprints.Data;
using HU_05_Sprints.Models;

namespace HU_05_Sprints.GraphQL;

[Authorize(Roles = new[] { "Scrum Master", "Administrador", "SuperUsuario" })]
public class SprintMutations
{
    public async Task<string> CrearSprint(SprintInput input, ClaimsPrincipal usuario, [Service] SprintRepository repo)
        => Resultado(await repo.CrearAsync(input.IdProyecto, Datos(input), IdUsuario(usuario)));

    public async Task<string> EditarSprint(int idSprint, SprintInput input, ClaimsPrincipal usuario, [Service] SprintRepository repo)
        => Resultado(await repo.EditarAsync(idSprint, Datos(input), IdUsuario(usuario)));

    //Planificado -> En curso
    public async Task<string> IniciarSprint(int idSprint, ClaimsPrincipal usuario, [Service] SprintRepository repo)
        => Resultado(await repo.IniciarAsync(idSprint, IdUsuario(usuario)));

    //En curso -> Cerrado
    public async Task<string> CerrarSprint(int idSprint, ClaimsPrincipal usuario, [Service] SprintRepository repo)
        => Resultado(await repo.CerrarAsync(idSprint, IdUsuario(usuario)));

    //Auxiliares
    private static SprintDatos Datos(SprintInput i)
    {
        if (!TryFecha(i.FechaInicio, out var inicio) || !TryFecha(i.FechaFin, out var fin))
            throw new GraphQLException("La fecha de inicio y la fecha de fin son obligatorias (formato aaaa-mm-dd).");
        return new SprintDatos((i.Nombre ?? "").Trim(), (i.Objetivo ?? "").Trim(), inicio, fin, i.Capacidad);
    }

    private static bool TryFecha(string? texto, out DateTime fecha)
        => DateTime.TryParseExact(texto, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out fecha);

    private static string Resultado(ResultadoOperacion r)
        => r.Exito ? r.Mensaje : throw new GraphQLException(r.Mensaje);
    private static int IdUsuario(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? usuario.FindFirst("nameid")?.Value;
        if (int.TryParse(valor, out var id)) return id;
        throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
    }
}
