namespace HU_03_Proyectos.Models;

//Usuario activo que se puede agregar a un proyecto
public class UsuarioAsignable
{
    public int IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public string Correo { get; set; } = "";
    public string? Roles { get; set; }                //roles del sistema (HU-02)
}
