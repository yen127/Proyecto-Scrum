namespace HU_01_InicioSesion.Models;

public class LoginResult
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
    public int IdUsuario { get; set; }
    public string? Nombre { get; set; }
    public string? Rol { get; set; }
}
