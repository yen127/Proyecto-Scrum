namespace HU_04_Historias_Usuario.Models;

// Proyecto para el selector del backlog (tabla Proyecto)
public class ProyectoBacklog
{
    public int IdProyecto { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";
}
