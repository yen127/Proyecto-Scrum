namespace HU_05_Sprints.GraphQL;


public class SprintInput
{
    public int IdProyecto { get; set; }             
    public string Nombre { get; set; } = "";         
    public string Objetivo { get; set; } = "";
    public string FechaInicio { get; set; } = "";    
    public string FechaFin { get; set; } = "";       
    public int Capacidad { get; set; }              
}
