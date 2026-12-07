namespace HU_13_Daily_Scrum.Models;

// Lo que devuelven los SP que modifican datos: SELECT exito, mensaje
public class ResultadoOperacion
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
}
