namespace HU_13_Daily_Scrum.Models;

// Respuesta de un integrante a las tres preguntas (tabla DailyActualizacion)
public class ActualizacionDaily
{
    public int IdAct { get; set; }
    public int IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public string QueTermine { get; set; } = "";
    public string QueHareHoy { get; set; } = "";
    public string? Impedimento { get; set; }        // NULL = sin impedimento
    public DateTime EnviadoEn { get; set; }
}
