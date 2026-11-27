namespace PlanningPoker.Models;

public class ResultadoOperacion
{
    public bool Exito { get; set; }
    public string Mensaje { get; set; } = "";
    public int Id { get; set; }          //sesión, ronda o historia afectada (según el SP)
}
