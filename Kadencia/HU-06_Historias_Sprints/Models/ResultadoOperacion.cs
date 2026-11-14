namespace HU_06_Historias_Sprints.Models;

// Lo que devuelven los SP que modifican datos: SELECT exito, mensaje
public class ResultadoOperacion
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
}
