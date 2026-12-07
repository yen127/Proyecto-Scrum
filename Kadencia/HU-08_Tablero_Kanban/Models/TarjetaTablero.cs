namespace HU_08_Tablero_Kanban.Models;

// Una tarjeta del tablero = una tarea del Sprint (sp_ListarTableroSprint)
public class TarjetaTablero
{
    public int IdTarea { get; set; }
    public string Codigo { get; set; } = "";
    public string Titulo { get; set; } = "";
    public int IdHistoria { get; set; }
    public string CodigoHistoria { get; set; } = "";
    public string TituloHistoria { get; set; } = "";
    public int OrdenBacklog { get; set; }
    public int? IdResponsable { get; set; }
    public string Responsable { get; set; } = "";
    public string Estado { get; set; } = "";              // columna: Pendiente, En progreso, En revisión, Finalizado
    public decimal EstimacionHoras { get; set; }
    public decimal HorasReales { get; set; }
    public decimal HorasRestantes { get; set; }
    public string? FechaEntrega { get; set; }             // yyyy-MM-dd HH:mm
    public string SituacionEntrega { get; set; } = "";    // A tiempo, Por vencer, Vencida, Sin fecha, Entregada
    public bool Bloqueada { get; set; }                   // tiene un impedimento sin resolver
}
