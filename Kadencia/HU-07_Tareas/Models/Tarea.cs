namespace HU_07_Tareas.Models;

public class Tarea
{
    public int IdTarea { get; set; }
    public string Codigo { get; set; } = "";           
    public string Titulo { get; set; } = "";
    public int IdHistoria { get; set; }
    public string CodigoHistoria { get; set; } = "";
    public string DescripcionHistoria { get; set; } = "";  
    public int? IdResponsable { get; set; }
    public string Responsable { get; set; } = "";
    public string Estado { get; set; } = "";         
    public int EstimacionHoras { get; set; }            
    public decimal HorasReales { get; set; }            
    public decimal HorasRestantes { get; set; }
    public string? FechaEntrega { get; set; }          
    public string? FechaEntregaReal { get; set; }
    public int PreavisoHoras { get; set; }
    public string SituacionEntrega { get; set; } = "";  
    public bool Bloqueada { get; set; }                 
}
