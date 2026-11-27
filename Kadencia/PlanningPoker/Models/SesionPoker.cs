namespace PlanningPoker.Models;

public class SesionPoker
{
    public int IdSesion { get; set; }
    public int IdProyecto { get; set; }
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";         //Abierta / Cerrada
    public int IdFacilitador { get; set; }
    public string Facilitador { get; set; } = "";
    public DateTime CreadaEn { get; set; }
    public DateTime? CerradaEn { get; set; }
    public int TotalHistorias { get; set; }
    public int Estimadas { get; set; }
}
