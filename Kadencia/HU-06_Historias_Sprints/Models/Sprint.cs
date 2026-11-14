namespace HU_06_Historias_Sprints.Models;

// Un Sprint con el resumen de su compromiso (sp_ListarSprints / sp_ObtenerSprint)
public class Sprint
{
    public int IdSprint { get; set; }
    public int IdProyecto { get; set; }
    public string NombreProyecto { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Objetivo { get; set; } = "";       // la tabla Sprint no tiene objetivo por ahora
    public DateTime FechaInicio { get; set; }
    public DateTime FechaFin { get; set; }
    public int Capacidad { get; set; }              // en puntos de historia
    public string Estado { get; set; } = "";        // valores de ck_sprint_estado (En curso, Cerrado, ...)
    public bool CompromisoConfirmado { get; set; }
    public DateTime? FechaCompromiso { get; set; }
    public int PuntosComprometidos { get; set; }    // suma de las estimaciones seleccionadas
    public int CantidadHistorias { get; set; }
}
