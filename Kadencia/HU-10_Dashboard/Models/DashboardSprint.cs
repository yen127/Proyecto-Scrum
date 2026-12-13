namespace HU_10_Dashboard.Models;

// Sprint para el selector del dashboard (el actual y los anteriores)
public class SprintDashboard
{
    public int IdSprint { get; set; }
    public int IdProyecto { get; set; }
    public string CodigoProyecto { get; set; } = "";
    public string NombreProyecto { get; set; } = "";
    public int Numero { get; set; }
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";             // Planificado | En curso | Cerrado
    public string FechaInicio { get; set; } = "";        // yyyy-MM-dd
    public string FechaFin { get; set; } = "";
}

// Todo lo que muestra el dashboard de un Sprint. Todo se calcula con datos registrados.
public class DashboardSprint
{
    public int IdSprint { get; set; }
    public int IdProyecto { get; set; }
    public string CodigoProyecto { get; set; } = "";
    public string NombreProyecto { get; set; } = "";
    public int Numero { get; set; }
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";
    public string FechaInicio { get; set; } = "";
    public string FechaFin { get; set; } = "";
    public int DiasTotal { get; set; }
    public int DiaActual { get; set; }                   // 0 si el Sprint todavía no empieza

    public int TareasTotal { get; set; }
    public int TareasFinalizadas { get; set; }
    public int TareasBloqueadas { get; set; }
    public int HorasEstimadas { get; set; }
    public int HorasFinalizadas { get; set; }
    public double HorasRestantes { get; set; }
    public double HorasReales { get; set; }
    public double PctAvance { get; set; }                // horas finalizadas / horas estimadas

    public int HistoriasTotal { get; set; }
    public int HistoriasTerminadas { get; set; }
    public int PuntosTotal { get; set; }
    public int PuntosTerminados { get; set; }

    public int ImpedimentosVigentes { get; set; }        // bloqueos sin solución aprobada (del proyecto)
    public int ImpedimentosAlta { get; set; }
    public int ImpedimentosVencidos { get; set; }

    public int MisTareasAbiertas { get; set; }
    public int MisImpedimentos { get; set; }             // los que reportó el usuario

    public List<TareasPorEstado> TareasPorEstado { get; set; } = new();
    public List<PuntoBurndown> Burndown { get; set; } = new();
    public List<CargaIntegrante> Carga { get; set; } = new();
    public List<AvanceHistoria> Historias { get; set; } = new();
    public ResumenProyecto Proyecto { get; set; } = new();
    public List<MiTarea> MisTareas { get; set; } = new();
}

public class TareasPorEstado
{
    public string Estado { get; set; } = "";
    public int Cantidad { get; set; }
    public int Horas { get; set; }
}

public class PuntoBurndown
{
    public string Fecha { get; set; } = "";              // yyyy-MM-dd
    public int Dia { get; set; }                         // 1..N
    public double RestanteIdeal { get; set; }
    public double? RestanteReal { get; set; }            // null en los días que todavía no llegan
}

public class CargaIntegrante
{
    public int? IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public int Tareas { get; set; }
    public int TareasFinalizadas { get; set; }
    public int HorasAsignadas { get; set; }
    public int HorasFinalizadas { get; set; }
}

public class AvanceHistoria
{
    public int IdHistoria { get; set; }
    public string Codigo { get; set; } = "";
    public string Titulo { get; set; } = "";
    public string Estado { get; set; } = "";
    public int Puntos { get; set; }
    public int Tareas { get; set; }
    public int TareasFinalizadas { get; set; }
    public int Horas { get; set; }
    public int HorasFinalizadas { get; set; }
}

public class ResumenProyecto
{
    public int HistoriasTotal { get; set; }
    public int HistoriasTerminadas { get; set; }
    public int PuntosTotal { get; set; }
    public int PuntosTerminados { get; set; }
    public int SprintsTotal { get; set; }
    public int SprintsCerrados { get; set; }
    public double Velocidad { get; set; }                // puntos terminados por Sprint cerrado, en promedio
}

public class MiTarea
{
    public int IdTarea { get; set; }
    public string Codigo { get; set; } = "";
    public string Titulo { get; set; } = "";
    public string CodigoHistoria { get; set; } = "";
    public string Estado { get; set; } = "";
    public int EstimacionHoras { get; set; }
    public double? HorasRestantes { get; set; }
    public string? FechaEntrega { get; set; }
    public bool Bloqueada { get; set; }
}
