namespace HU_13_Daily_Scrum.Models;

// Integrante del proyecto en una Daily: si respondió y si asistió (sp_ListarEquipoDaily)
public class IntegranteDaily
{
    public int IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public string RolProyecto { get; set; } = "";
    public bool EnvioActualizacion { get; set; }
    public bool? Asistio { get; set; }              // null = todavía no se registra
    public bool AvisoAusencia { get; set; }         // avisó con tiempo que no podrá asistir
    public string? MotivoAusencia { get; set; }
}
