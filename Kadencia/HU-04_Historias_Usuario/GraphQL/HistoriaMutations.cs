using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_04_Historias_Usuario.Data;
using HU_04_Historias_Usuario.Models;

namespace HU_04_Historias_Usuario.GraphQL;

public class HistoriaMutations
{
    // Quienes mantienen el Product Backlog y aprueban
    private const string PO = "Product Owner", ADMIN = "Administrador", SUPER = "SuperUsuario";

    // ---------------------- Registrar y priorizar (PO / Admin) ----------------------

    [Authorize(Roles = new[] { PO, ADMIN, SUPER })]
    public async Task<string> CrearHistoria(HistoriaInput input, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
    {
        var criterios = Limpiar(input.Criterios);
        if (criterios.Count == 0)
            throw new GraphQLException("La historia necesita al menos un criterio de aceptación.");

        return Resultado(await repo.CrearHistoriaAsync(Datos(input), criterios, IdUsuario(usuario)));
    }

    [Authorize(Roles = new[] { PO, ADMIN, SUPER })]
    public async Task<string> EditarHistoria(int idHistoria, HistoriaInput input, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
    {
        var criterios = Limpiar(input.Criterios);
        if (criterios.Count == 0)
            throw new GraphQLException("La historia necesita al menos un criterio de aceptación.");

        return Resultado(await repo.EditarHistoriaAsync(idHistoria, Datos(input), criterios, IdUsuario(usuario)));
    }

    [Authorize(Roles = new[] { PO, ADMIN, SUPER })]
    public async Task<string> DesactivarHistoria(int idHistoria, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
        => Resultado(await repo.DesactivarAsync(idHistoria, IdUsuario(usuario)));

    // direccion: -1 = subir una posición, 1 = bajar una posición
    [Authorize(Roles = new[] { PO, ADMIN, SUPER })]
    public async Task<string> MoverHistoria(int idHistoria, int direccion, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
        => Resultado(await repo.MoverAsync(idHistoria, direccion, IdUsuario(usuario)));

    // ----------------------- Aprobación de la historia -----------------------

    [Authorize(Roles = new[] { PO, ADMIN, SUPER })]
    public async Task<string> AprobarHistoria(int idHistoria, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
        => Resultado(await repo.AprobarAsync(idHistoria, IdUsuario(usuario)));

    [Authorize(Roles = new[] { PO, ADMIN, SUPER })]
    public async Task<string> SolicitarAjustes(int idHistoria, string observaciones, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
        => Resultado(await repo.SolicitarAjustesAsync(idHistoria, observaciones, IdUsuario(usuario)));

    // ------------------- Cierre: criterios cumplidos y aceptación -------------------

    // Cualquier integrante con sesión: indica que terminó el criterio y deja la evidencia
    [Authorize]
    public async Task<string> MarcarCriterioCumplido(int idCriterio, string evidenciaUrl, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
        => Resultado(await repo.MarcarCriterioCumplidoAsync(idCriterio, evidenciaUrl, IdUsuario(usuario)));

    [Authorize(Roles = new[] { PO, ADMIN, SUPER })]
    public async Task<string> ValidarCriterio(int idCriterio, bool aceptado, string? comentario, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
        => Resultado(await repo.ValidarCriterioAsync(idCriterio, aceptado, comentario, IdUsuario(usuario)));

    [Authorize(Roles = new[] { PO, ADMIN, SUPER })]
    public async Task<string> AceptarHistoria(int idHistoria, ClaimsPrincipal usuario, [Service] BacklogRepository repo)
        => Resultado(await repo.AceptarHistoriaAsync(idHistoria, IdUsuario(usuario)));

    // ------------------------------ Auxiliares ------------------------------

    private static HistoriaDatos Datos(HistoriaInput i) => new(
        i.IdProyecto, i.ComoRol, i.Quiero, i.ParaBeneficio, i.Descripcion, i.Prioridad, i.Estimacion, i.EsCritica);

    private static List<string> Limpiar(IEnumerable<string>? criterios)
        => (criterios ?? Enumerable.Empty<string>())
           .Select(c => c?.Trim() ?? "").Where(c => c.Length > 0).Distinct().ToList();

    private static string Resultado(ResultadoOperacion r)
        => r.Exito ? r.Mensaje : throw new GraphQLException(r.Mensaje);

    // El id del usuario viene del token de la HU-01; así el cambio queda con el usuario real
    private static int IdUsuario(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? usuario.FindFirst("nameid")?.Value;
        if (int.TryParse(valor, out var id)) return id;
        throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
    }
}
