namespace HU_02_Gestion_usuarios_roles.Models;

//DTO para listar los usuarios
public class UsuarioDto
{
    public string Id { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Correo { get; set; } = "";
    public bool Activo { get; set; }
    public string Roles { get; set; } = ""; 
}

//DTO para el combo/lista de roles disponibles
public class RolDto
{
    public int Id { get; set; }
    public string Nombre { get; set; } = "";
}
