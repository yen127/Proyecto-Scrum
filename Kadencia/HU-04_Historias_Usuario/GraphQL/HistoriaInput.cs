namespace HU_04_Historias_Usuario.GraphQL;

// Datos que llegan del formulario para crear o editar una historia
public class HistoriaInput
{
    public int IdProyecto { get; set; }              // solo se usa al crear
    public string ComoRol { get; set; } = "";
    public string Quiero { get; set; } = "";
    public string ParaBeneficio { get; set; } = "";
    public string? Descripcion { get; set; }
    public string Prioridad { get; set; } = "Media";
    public int? Estimacion { get; set; }
    public bool EsCritica { get; set; }
    public List<string> Criterios { get; set; } = new();
}
