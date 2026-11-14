namespace HU_04_Historias_Usuario.Models;

// Criterio de aceptación (tabla CriterioAceptacion)
public class CriterioBacklog
{
    public int IdCriterio { get; set; }
    public int IdHistoria { get; set; }
    public string Descripcion { get; set; } = "";
    public bool Aprobado { get; set; }           // aprobado junto con la historia
    public bool Cumplido { get; set; }           // el miembro del equipo lo terminó
    public string? EvidenciaUrl { get; set; }
    public string? ValidadoPor { get; set; }     // nombre del PO/Admin que lo validó
    public DateTime? ValidadoEn { get; set; }
}
