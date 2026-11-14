namespace HU_07_Tareas.GraphQL;

public class TareaInput
{
    public int IdSprint { get; set; }                
    public int IdHistoria { get; set; }             
    public string Titulo { get; set; } = "";
    public int IdResponsable { get; set; }
    public int EstimacionHoras { get; set; }         
    public string Estado { get; set; } = "Pendiente"; 
    public string? FechaEntrega { get; set; }        
    public int PreavisoHoras { get; set; } = 24;
}


public class AvanceInput
{
    public string Estado { get; set; } = "";       
    public decimal HorasRestantes { get; set; }
    public decimal HorasReales { get; set; }        
    public string? EvidenciaUrl { get; set; }        
    public string? Comentario { get; set; }
}
