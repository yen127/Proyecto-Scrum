namespace HU_11_Retrospectiva.Models;

// Acción acordada (tabla AccionMejora)
public class AccionRetro
{
    public int IdAccion { get; set; }
    public int IdRetro { get; set; }
    public string Descripcion { get; set; } = "";
    public int? IdResponsable { get; set; }
    public string Responsable { get; set; } = "";
    public string FechaLimite { get; set; } = "";      // yyyy-MM-dd
    public string Estado { get; set; } = "";           // Pendiente, En curso, Cumplida (ck_am_estado)
    public bool Vencida { get; set; }
    public string NombreSprint { get; set; } = "";
}
