namespace HU_09_Impedimentos.Models;

// Lo que devuelven los SP que modifican datos: SELECT exito, mensaje, id
public class ResultadoOperacion
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
    public int Id { get; set; }          // impedimento afectado
}
