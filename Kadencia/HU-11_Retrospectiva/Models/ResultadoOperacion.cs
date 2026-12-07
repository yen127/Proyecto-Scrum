namespace HU_11_Retrospectiva.Models;

// Lo que devuelven los SP que modifican datos: SELECT exito, mensaje
public class ResultadoOperacion
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
}
