using System.Globalization;
using System.Security.Claims;
using HotChocolate;
using HotChocolate.Authorization;
using HU_13_Daily_Scrum.Data;
using HU_13_Daily_Scrum.Models;

namespace HU_13_Daily_Scrum.GraphQL;

public class DailyMutations
{
    // Configura y conduce la Daily: Scrum Master (SuperUsuario cuenta como Administrador).
    private const string SM = "Scrum Master", ADMIN = "Administrador", SUPER = "SuperUsuario";

    // ------------------------- Scrum Master -------------------------

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> ProgramarDailies(ProgramarDailiesInput input, ClaimsPrincipal usuario, [Service] DailyRepository repo)
    {
        var dias = (input.Dias ?? new List<int>()).Where(d => d >= 1 && d <= 7).Distinct().OrderBy(d => d).ToList();
        if (dias.Count == 0) throw new GraphQLException("Elige al menos un día de la semana.");

        return Resultado(await repo.ProgramarAsync(input.IdSprint, Hora(input.Hora), input.DuracionMin,
            Plan(input.Plan), string.Join(",", dias), Usuario.Id(usuario)));
    }

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> EditarDaily(int idDaily, EditarDailyInput input, ClaimsPrincipal usuario, [Service] DailyRepository repo)
        => Resultado(await repo.EditarAsync(idDaily, Hora(input.Hora), input.DuracionMin, Plan(input.Plan), Usuario.Id(usuario)));

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> CancelarDaily(int idDaily, string motivo, ClaimsPrincipal usuario, [Service] DailyRepository repo)
    {
        if ((motivo ?? "").Trim().Length > 500) throw new GraphQLException("El motivo no puede superar 500 caracteres.");
        return Resultado(await repo.CancelarAsync(idDaily, motivo ?? "", Usuario.Id(usuario)));
    }

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> IniciarDaily(int idDaily, ClaimsPrincipal usuario, [Service] DailyRepository repo)
        => Resultado(await repo.IniciarAsync(idDaily, Usuario.Id(usuario)));

    [Authorize(Roles = new[] { SM, ADMIN, SUPER })]
    public async Task<string> FinalizarDaily(FinalizarDailyInput input, ClaimsPrincipal usuario, [Service] DailyRepository repo)
        => Resultado(await repo.FinalizarAsync(input.IdDaily, (input.Asistentes ?? new List<int>()).Distinct().ToList(),
            input.Minuta ?? "", Usuario.Id(usuario)));

    // ------------------------- Equipo -------------------------

    // Cualquier integrante del proyecto (el SP revisa que lo sea)
    [Authorize]
    public async Task<string> EnviarActualizacion(ActualizacionInput input, ClaimsPrincipal usuario, [Service] DailyRepository repo)
    {
        if ((input.QueTermine ?? "").Length > 2000 || (input.QueHareHoy ?? "").Length > 2000 || (input.Impedimento ?? "").Length > 2000)
            throw new GraphQLException("Cada respuesta puede tener como máximo 2000 caracteres.");
        return Resultado(await repo.EnviarActualizacionAsync(input.IdDaily, Usuario.Id(usuario),
            input.QueTermine ?? "", input.QueHareHoy ?? "", input.Impedimento));
    }

    // Aviso de que no podrá asistir (el SP revisa que sea integrante y que la Daily no haya empezado)
    [Authorize]
    public async Task<string> AvisarAusencia(int idDaily, string motivo, ClaimsPrincipal usuario, [Service] DailyRepository repo)
    {
        if ((motivo ?? "").Trim().Length > 300) throw new GraphQLException("El motivo puede tener como máximo 300 caracteres.");
        return Resultado(await repo.AvisarAusenciaAsync(idDaily, Usuario.Id(usuario), motivo ?? ""));
    }

    [Authorize]
    public async Task<string> RetirarAusencia(int idDaily, ClaimsPrincipal usuario, [Service] DailyRepository repo)
        => Resultado(await repo.RetirarAusenciaAsync(idDaily, Usuario.Id(usuario)));

    // ------------------------- Auxiliares -------------------------

    private static string Resultado(ResultadoOperacion r)
    {
        if (!r.Exito) throw new GraphQLException(r.Mensaje);
        return r.Mensaje;
    }

    // "08:30" -> 08:30:00
    private static TimeSpan Hora(string? texto)
    {
        if (TimeSpan.TryParseExact((texto ?? "").Trim(), new[] { @"hh\:mm", @"h\:mm", @"hh\:mm\:ss" }, CultureInfo.InvariantCulture, out var hora)
            && hora >= TimeSpan.Zero && hora < TimeSpan.FromDays(1))
            return hora;
        throw new GraphQLException("La hora debe tener el formato HH:mm, por ejemplo 08:30.");
    }

    private static string Plan(string? plan)
    {
        var p = (plan ?? "").Trim().ToUpperInvariant();
        if (p is "A" or "B" or "C") return p;
        throw new GraphQLException("El plan debe ser A (presencial), B (virtual) o C (asincrónica).");
    }
}
