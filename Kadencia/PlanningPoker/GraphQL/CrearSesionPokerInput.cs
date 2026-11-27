namespace PlanningPoker.GraphQL;

//Datos para iniciar una sesión de Planning Poker
public class CrearSesionPokerInput
{
    public int IdProyecto { get; set; }
    public string? Nombre { get; set; }                       
    public List<int> IdsHistorias { get; set; } = new();     
}

public class PokerPayload
{
    public int IdSesion { get; set; }
    public string Mensaje { get; set; } = "";
}
