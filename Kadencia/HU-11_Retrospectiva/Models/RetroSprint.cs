namespace HU_11_Retrospectiva.Models;

// Sprint con su retrospectiva (si tiene). Es el selector y el historial (sp_ListarRetrospectivas)
public class RetroSprint
{
    public int IdSprint { get; set; }
    public int IdProyecto { get; set; }
    public string NombreProyecto { get; set; } = "";
    public string NombreSprint { get; set; } = "";
    public string EstadoSprint { get; set; } = "";     // En curso, Cerrado
    public string FechaInicio { get; set; } = "";      // yyyy-MM-dd
    public string FechaFin { get; set; } = "";
    public int? IdRetro { get; set; }                  // null = todavía no tiene retrospectiva
    public string? EstadoRetro { get; set; }           // Abierta, Cerrada (ck_retro_estado)
    public DateTime? AbiertaEn { get; set; }
    public DateTime? CerradaEn { get; set; }
    public int Positivos { get; set; }
    public int Mejoras { get; set; }
    public int Ideas { get; set; }
    public int Acciones { get; set; }
    public int AccionesCumplidas { get; set; }
}
