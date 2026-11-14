namespace HU_03_Proyectos.GraphQL;

public class ProyectoInput
{
    public string Nombre { get; set; } = "";
    public string? Descripcion { get; set; }
    public string FechaInicio { get; set; } = "";     //"yyyy-MM-dd"
    public string FechaFin { get; set; } = "";        //"yyyy-MM-dd"
    public string Estado { get; set; } = "Activo";    //Activo O En pausa
    public List<MiembroInput> Miembros { get; set; } = new();
}

public class MiembroInput
{
    public int IdUsuario { get; set; }
    public string Rol { get; set; } = "";
}
