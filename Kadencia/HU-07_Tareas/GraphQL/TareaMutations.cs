using System.Globalization;
using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_07_Tareas.Data;
using HU_07_Tareas.Models;

namespace HU_07_Tareas.GraphQL;

public class TareaMutations
{
    private const string SM = "Scrum Master", ADMIN = "Administrador", SUPER = "SuperUsuario";

    //Cualquier integrante con sesión

    [Authorize]
    public async Task<string> CrearTarea(TareaInput input, ClaimsPrincipal usuario, [Service] TareaRepository repo)
        => Resultado(await repo.CrearAsync(input.IdSprint, input.IdHistoria, Datos(input), input.Estado, IdUsuario(usuario), EsGestor(usuario)));

    [Authorize]
    public async Task<string> EditarTarea(int idTarea, TareaInput input, ClaimsPrincipal usuario, [Service] TareaRepository repo)
        => Resultado(await repo.EditarAsync(idTarea, Datos(input), IdUsuario(usuario), EsGestor(usuario)));

    //Estado, horas restantes, horas reales, evidencia y comentario
    [Authorize]
    public async Task<string> ActualizarAvanceTarea(int idTarea, AvanceInput input, ClaimsPrincipal usuario, [Service] TareaRepository repo)
    {
        var datos = new AvanceDatos(
            (input.Estado ?? "").Trim(), input.HorasRestantes, input.HorasReales,
            Limpiar(input.EvidenciaUrl, 300), Limpiar(input.Comentario, 300));
        return Resultado(await repo.ActualizarAvanceAsync(idTarea, datos, IdUsuario(usuario), EsGestor(usuario)));
    }

    //Solo Scrum Master / Administrador
    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> EliminarTarea(int idTarea, ClaimsPrincipal usuario, [Service] TareaRepository repo)
        => Resultado(await repo.EliminarAsync(idTarea, IdUsuario(usuario)));

    //Auxiliares

    private static TareaDatos Datos(TareaInput i)
    {
        var titulo = (i.Titulo ?? "").Trim();
        if (titulo.Length > 200)
            throw new GraphQLException("El título de la tarea no puede superar 200 caracteres.");
        return new TareaDatos(titulo, i.IdResponsable, i.EstimacionHoras, Entrega(i.FechaEntrega), i.PreavisoHoras);
    }

    private static DateTime? Entrega(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto)) return null;
        var formatos = new[] { "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd HH:mm" };
        if (DateTime.TryParseExact(texto.Trim(), formatos, CultureInfo.InvariantCulture, DateTimeStyles.None, out var f))
            return f;
        throw new GraphQLException("La fecha de entrega no tiene un formato válido.");
    }

    private static string? Limpiar(string? texto, int max)
    {
        var t = (texto ?? "").Trim();
        if (t.Length == 0) return null;
        if (t.Length > max) throw new GraphQLException($"El texto no puede superar {max} caracteres.");
        return t;
    }

    private static string Resultado(ResultadoOperacion r)
        => r.Exito ? r.Mensaje : throw new GraphQLException(r.Mensaje);

    //Scrum Master, Administrador o SuperUsuario
    internal static bool EsGestor(ClaimsPrincipal usuario)
        => usuario.IsInRole(SM) || usuario.IsInRole(ADMIN) || usuario.IsInRole(SUPER);

    internal static int IdUsuario(ClaimsPrincipal usuario)
    {
        var valor = usuario.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? usuario.FindFirst("nameid")?.Value;
        if (int.TryParse(valor, out var id)) return id;
        throw new GraphQLException("No se pudo identificar al usuario de la sesión. Inicia sesión de nuevo.");
    }
}
