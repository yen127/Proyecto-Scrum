namespace HU_03_Proyectos.Models;

public class MiembroProyecto
{
    public int IdProyecto { get; set; }
    public int IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public string Correo { get; set; } = "";
    public string Rol { get; set; } = "";             
    public bool EsAprobador { get; set; }
}
