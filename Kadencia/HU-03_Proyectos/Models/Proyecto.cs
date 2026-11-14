namespace HU_03_Proyectos.Models;

//Proyecto con su resumen y sus miembros
public class Proyecto
{
    public int IdProyecto { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string? Descripcion { get; set; }
    public string FechaInicio { get; set; } = "";     //"yyyy-MM-dd"
    public string FechaFin { get; set; } = "";
    public string Estado { get; set; } = "";          //Activo | En pausa | Cerrado
    public string? ProductOwner { get; set; }
    public string? ScrumMaster { get; set; }
    public int CantidadMiembros { get; set; }
    public int Historias { get; set; }
    public int HistoriasTerminadas { get; set; }
    public string? SprintActivo { get; set; }
    public string? MiRol { get; set; }                //rol del usuario que consulta
    public List<MiembroProyecto> Miembros { get; set; } = new();
}
