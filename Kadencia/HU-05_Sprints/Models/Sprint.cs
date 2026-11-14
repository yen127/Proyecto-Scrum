namespace HU_05_Sprints.Models;

public class Sprint
{
    public int IdSprint { get; set; }
    public int IdProyecto { get; set; }
    public string NombreProyecto { get; set; } = "";
    public int Numero { get; set; }
    public string Nombre { get; set; } = "";
    public string Objetivo { get; set; } = "";
    public string FechaInicio { get; set; } = "";      
    public string FechaFin { get; set; } = "";         
    public int Capacidad { get; set; }                 
    public string Estado { get; set; } = "";           
    public bool CompromisoConfirmado { get; set; }     
    public int PuntosComprometidos { get; set; }       
    public int CantidadHistorias { get; set; }
    public int HistoriasTerminadas { get; set; }
    public int CantidadTareas { get; set; }
    public int HorasEstimadas { get; set; }
    public int DiasTotales { get; set; }               
    public int DiasTranscurridos { get; set; }       
}
