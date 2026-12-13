namespace HU_09_Impedimentos.Models;

// Historias, tareas y responsables que se ofrecen en el formulario

public class HistoriaImpedimento
{
    public int IdHistoria { get; set; }
    public string Codigo { get; set; } = "";
    public string Titulo { get; set; } = "";
    public string Estado { get; set; } = "";
}

public class TareaImpedimento
{
    public int IdTarea { get; set; }
    public string Codigo { get; set; } = "";
    public string Titulo { get; set; } = "";
    public int IdHistoria { get; set; }
    public string Estado { get; set; } = "";
}

public class ResponsableImpedimento
{
    public int IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public string RolProyecto { get; set; } = "";
}
