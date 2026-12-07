namespace HU_13_Daily_Scrum.GraphQL;

// Programar la Daily para todo el Sprint (misma hora todos los días)
public record ProgramarDailiesInput(
    int IdSprint,
    string Hora,          // "08:30"
    int DuracionMin,      // 5 a 15
    string Plan,          // "A", "B" o "C"
    List<int> Dias);      // 1 = lunes ... 7 = domingo

// Cambiar la hora, la duración o el plan de una Daily que todavía no empieza
public record EditarDailyInput(string Hora, int DuracionMin, string Plan);

// Las tres preguntas de la Daily
public record ActualizacionInput(
    int IdDaily,
    string QueTermine,
    string QueHareHoy,
    string? Impedimento); // vacío o "Ninguno" = sin impedimento

// Cerrar la reunión: quiénes asistieron y la minuta
public record FinalizarDailyInput(int IdDaily, List<int> Asistentes, string Minuta);
