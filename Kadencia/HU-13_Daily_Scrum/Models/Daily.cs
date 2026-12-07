namespace HU_13_Daily_Scrum.Models;

// Una Daily del Sprint con su resumen (sp_ListarDailiesSprint)
public class Daily
{
    public int IdDaily { get; set; }
    public int IdSprint { get; set; }
    public string Fecha { get; set; } = "";         // yyyy-MM-dd
    public string Hora { get; set; } = "";          // HH:mm
    public int DuracionMin { get; set; }            // máximo programado (5 a 15, ck_daily_dur)
    public string Plan { get; set; } = "";          // A presencial · B virtual · C asincrónica (ck_daily_plan)
    public int? IdFacilitador { get; set; }
    public string Facilitador { get; set; } = "";
    public string Estado { get; set; } = "";        // Programada, En curso, Realizada, Cancelada (ck_daily_estado)
    public string? Minuta { get; set; }
    public int Actualizaciones { get; set; }        // cuántos respondieron las tres preguntas
    public int Asistentes { get; set; }
    public int TotalEquipo { get; set; }
    public int? DuracionReal { get; set; }          // minutos entre "Iniciar" y "Finalizar"
    public int? SegundosEnCurso { get; set; }       // para el cronómetro mientras está "En curso"
    public int ImpedimentosNuevos { get; set; }     // impedimentos del proyecto reportados ese día
    public int Ausencias { get; set; }              // integrantes que avisaron que no podrán asistir
}
