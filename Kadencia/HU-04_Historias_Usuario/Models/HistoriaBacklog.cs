namespace HU_04_Historias_Usuario.Models;

// Historia de usuario del Product Backlog (tabla Historia)
public class HistoriaBacklog
{
    public int IdHistoria { get; set; }
    public string Codigo { get; set; } = "";
    public string ComoRol { get; set; } = "";        // Como [rol]
    public string Quiero { get; set; } = "";         // quiero [funcionalidad]
    public string ParaBeneficio { get; set; } = "";  // para [beneficio]
    public string? Descripcion { get; set; }
    public string Prioridad { get; set; } = "";      // Alta | Media | Baja
    public int? Estimacion { get; set; }             // puntos (Fibonacci)
    public string Estado { get; set; } = "";
    public int OrdenBacklog { get; set; }
    public bool EsCritica { get; set; }
    public string Aprobacion { get; set; } = "";     // Pendiente | En revisión | Requiere ajustes | Aprobada
    public string? ObservacionesAjuste { get; set; }
    public string? AprobadoPor { get; set; }         // nombre de quien aprobó
    public DateTime? AprobadoEn { get; set; }
    public string? NombreSprint { get; set; }        // Sprint activo en el que está, si está en uno
    public List<CriterioBacklog> Criterios { get; set; } = new();
}
