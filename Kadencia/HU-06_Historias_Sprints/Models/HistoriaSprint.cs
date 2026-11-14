namespace HU_06_Historias_Sprints.Models;

// Historia de usuario tal como se ve en la planificación del Sprint
public class HistoriaSprint
{
    public int IdHistoria { get; set; }
    public string Codigo { get; set; } = "";
    public string Descripcion { get; set; } = "";   // "Como [rol], quiero [...], para [...]"
    public string? Prioridad { get; set; }          // Alta | Media | Baja
    public int? Estimacion { get; set; }            // puntos; null = sin estimar
    public string Estado { get; set; } = "";
    public int CantidadCriterios { get; set; }

    // Solo para las disponibles: si cumple la definición de "Lista" y, si no, por qué
    public bool Seleccionable { get; set; }
    public string? Motivo { get; set; }
}
