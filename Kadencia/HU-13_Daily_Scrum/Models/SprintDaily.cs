namespace HU_13_Daily_Scrum.Models;

// Sprint para el selector de la pantalla (sp_ListarSprintsDaily)
public class SprintDaily
{
    public int IdSprint { get; set; }
    public int IdProyecto { get; set; }
    public string NombreProyecto { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";       // Planificado, En curso, Cerrado
    public string FechaInicio { get; set; } = "";  // yyyy-MM-dd
    public string FechaFin { get; set; } = "";
}
