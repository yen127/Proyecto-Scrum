namespace HU_11_Retrospectiva.Models;

// Resumen automático del Sprint por integrante (sp_ResumenRetro)
public class ResumenIntegrante
{
    public int IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public string RolProyecto { get; set; } = "";
    public decimal HorasPlanificadas { get; set; }
    public decimal HorasReales { get; set; }
    public int Tareas { get; set; }
    public int TareasFinalizadas { get; set; }
    public int Impedimentos { get; set; }
}
