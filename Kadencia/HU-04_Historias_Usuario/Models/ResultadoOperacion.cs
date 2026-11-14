namespace HU_04_Historias_Usuario.Models;

// Lo que devuelven los SP que modifican datos: SELECT exito, mensaje [, id_historia]
public class ResultadoOperacion
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
    public int? Id { get; set; }
}
