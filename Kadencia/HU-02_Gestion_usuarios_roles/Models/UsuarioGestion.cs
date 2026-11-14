namespace HU_02_Gestion_usuarios_roles.Models;

//Usuario para la pantalla de gestión sin contraseña, con sus roles
public class UsuarioGestion
{
    public int IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public string Correo { get; set; } = "";
    public bool Activo { get; set; }
    public bool Bloqueado { get; set; }               
    public DateTime? UltimoAcceso { get; set; }
    public string Roles { get; set; } = "";           
    public List<int> IdsRoles { get; set; } = new();  
}

public class ResultadoOperacion
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
}
