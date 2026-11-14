using System.Globalization;
using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_03_Proyectos.Data;
using HU_03_Proyectos.Models;

namespace HU_03_Proyectos.GraphQL;

//Crean y administran proyectos: Product Owner y Administrador (SuperUsuario cuenta como Administrador)
[Authorize(Roles = new[] { "Product Owner", "Administrador", "SuperUsuario" })]
public class ProyectoMutations
{
    public async Task<string> CrearProyecto(ProyectoInput input, ClaimsPrincipal usuario, [Service] ProyectoRepository repo)
    {
        var (datos, miembros) = Validar(input);
        return Resultado(await repo.CrearProyectoAsync(datos, miembros, ProyectoQueries.IdUsuario(usuario)));
    }

    public async Task<string> EditarProyecto(int idProyecto, ProyectoInput input, ClaimsPrincipal usuario, [Service] ProyectoRepository repo)
    {
        var (datos, miembros) = Validar(input);
        return Resultado(await repo.EditarProyectoAsync(idProyecto, datos, miembros, ProyectoQueries.IdUsuario(usuario)));
    }

    public async Task<string> CambiarEstadoProyecto(int idProyecto, string estado, ClaimsPrincipal usuario, [Service] ProyectoRepository repo)
        => Resultado(await repo.CambiarEstadoAsync(idProyecto, estado, ProyectoQueries.IdUsuario(usuario)));

    private static (ProyectoDatos, List<(int, string)>) Validar(ProyectoInput i)
    {
        if (!DateTime.TryParseExact(i.FechaInicio, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var ini))
            throw new GraphQLException("La fecha de inicio no es válida (formato yyyy-MM-dd).");
        if (!DateTime.TryParseExact(i.FechaFin, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var fin))
            throw new GraphQLException("La fecha de fin no es válida (formato yyyy-MM-dd).");

        var miembros = (i.Miembros ?? new()).Where(m => m.IdUsuario > 0 && !string.IsNullOrWhiteSpace(m.Rol))
                                            .Select(m => (m.IdUsuario, m.Rol.Trim())).ToList();
        if (miembros.GroupBy(m => m.IdUsuario).Any(g => g.Count() > 1))
            throw new GraphQLException("Una persona solo puede tener un rol dentro del proyecto.");
        if (!miembros.Any(m => m.Item2 == "Product Owner"))
            throw new GraphQLException("El proyecto debe tener al menos un Product Owner.");
        if (!miembros.Any(m => m.Item2 == "Scrum Master"))
            throw new GraphQLException("El proyecto debe tener al menos un Scrum Master.");

        return (new ProyectoDatos(i.Nombre, i.Descripcion, ini, fin, string.IsNullOrWhiteSpace(i.Estado) ? "Activo" : i.Estado), miembros);
    }

    private static string Resultado(ResultadoOperacion r)
        => r.Exito ? r.Mensaje : throw new GraphQLException(r.Mensaje);
}
