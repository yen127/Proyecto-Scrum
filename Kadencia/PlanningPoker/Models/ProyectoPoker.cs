namespace PlanningPoker.Models;

public class ProyectoPoker
{
    public int IdProyecto { get; set; }
    public string Codigo { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";
    public string MiRol { get; set; } = "";          //rol en el proyecto, o "Administrador"
    public bool PuedeFacilitar { get; set; }         //PO, SM del proyecto o Administrador
    public int Developers { get; set; }              //cuántos pueden votar
    public int SesionesAbiertas { get; set; }
}
