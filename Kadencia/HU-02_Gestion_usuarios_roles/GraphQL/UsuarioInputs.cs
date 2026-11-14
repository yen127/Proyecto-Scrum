namespace HU_02_Gestion_usuarios_roles.GraphQL
{
    //Input para crear un nuevo usuario
    public class CrearUsuarioInput
    {
        public string Nombre { get; set; } = "";
        public string Correo { get; set; } = "";
        public string Password { get; set; } = "";     
        public int IdRol { get; set; }                  
        public List<int>? IdsRoles { get; set; }         
    }

    //Input para editar un usuario existente
    public class EditarUsuarioInput
    {
        public string Nombre { get; set; } = "";
        public string Correo { get; set; } = "";
        public List<int> IdsRoles { get; set; } = new();
    }
}
