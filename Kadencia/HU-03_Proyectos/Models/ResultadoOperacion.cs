namespace HU_03_Proyectos.Models;

//Lo que devuelven los SP que modifican datos
public class ResultadoOperacion
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
    public int? Id { get; set; }
}
