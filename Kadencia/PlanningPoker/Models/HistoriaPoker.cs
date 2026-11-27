namespace PlanningPoker.Models;


public class HistoriaPoker
{
    public int IdHistoria { get; set; }
    public string Codigo { get; set; } = "";
    public string Descripcion { get; set; } = "";    
    public string? Prioridad { get; set; }          
    public int? Estimacion { get; set; }             
    public string Estado { get; set; } = "";
    public int CantidadCriterios { get; set; }
}
