namespace HU_08_Tablero_Kanban.Models;

// Sprint para el selector del tablero (sp_ListarSprintsTablero)
public class SprintTablero
{
    public int IdSprint { get; set; }
    public int IdProyecto { get; set; }
    public string NombreProyecto { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";       // Planificado, En curso, Cerrado
    public string FechaInicio { get; set; } = "";  // yyyy-MM-dd
    public string FechaFin { get; set; } = "";
}
