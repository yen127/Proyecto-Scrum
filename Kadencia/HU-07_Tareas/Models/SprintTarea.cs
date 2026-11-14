namespace HU_07_Tareas.Models;

public class SprintTarea
{
    public int IdSprint { get; set; }
    public int IdProyecto { get; set; }
    public string NombreProyecto { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";            
    public string FechaInicio { get; set; } = "";    
    public string FechaFin { get; set; } = "";
}
