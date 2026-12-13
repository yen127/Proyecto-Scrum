namespace HU_09_Impedimentos.Models;

// Proyecto que el usuario puede ver, con su rol y cuántos bloqueos vigentes tiene
public class ProyectoImpedimento
{
    public int IdProyecto { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";
    public string MiRol { get; set; } = "";
    public int Vigentes { get; set; }
}
