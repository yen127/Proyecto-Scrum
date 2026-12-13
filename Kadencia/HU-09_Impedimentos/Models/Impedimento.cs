namespace HU_09_Impedimentos.Models;

// Un bloqueo del equipo (tabla Impedimento con los nombres ya resueltos)
public class Impedimento
{
    public int IdImpedimento { get; set; }
    public int IdProyecto { get; set; }
    public string CodigoProyecto { get; set; } = "";
    public int? IdHistoria { get; set; }
    public string CodigoHistoria { get; set; } = "";
    public string TituloHistoria { get; set; } = "";
    public int? IdTarea { get; set; }
    public string CodigoTarea { get; set; } = "";
    public string TituloTarea { get; set; } = "";
    public string Descripcion { get; set; } = "";
    public string Prioridad { get; set; } = "";          // Alta | Media | Baja
    public string Estado { get; set; } = "";             // Abierto | En atención | Resuelto
    public int? IdReportadoPor { get; set; }
    public string ReportadoPor { get; set; } = "";
    public int? IdResponsable { get; set; }
    public string Responsable { get; set; } = "";        // quien atiende
    public string FechaReporte { get; set; } = "";       // yyyy-MM-dd
    public string? FechaLimite { get; set; }
    public string? Solucion { get; set; }
    public string? FechaSolucion { get; set; }
    public bool SolucionAprobada { get; set; }           // false = el bloqueo sigue vigente
    public string AprobadoPor { get; set; } = "";
    public string? AprobadoEn { get; set; }
    public int DiasAbierto { get; set; }
    public bool Vencido { get; set; }                    // pasó la fecha límite y sigue vigente
    public int? IdDaily { get; set; }                    // si nació en una Daily Scrum (HU-13)
    public int? IdSprintDaily { get; set; }
    public string? FechaDaily { get; set; }
}
