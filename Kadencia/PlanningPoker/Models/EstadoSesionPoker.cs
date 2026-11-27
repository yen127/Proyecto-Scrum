namespace PlanningPoker.Models;

public class EstadoSesionPoker
{
    //La baraja es la misma que acepta Historia.estimacion_puntos
    public static readonly int[] BarajaValida = { 1, 2, 3, 5, 8, 13 };

    public int IdSesion { get; set; }
    public int IdProyecto { get; set; }
    public string NombreProyecto { get; set; } = "";
    public string Nombre { get; set; } = "";
    public string Estado { get; set; } = "";      
    public int IdFacilitador { get; set; }
    public string Facilitador { get; set; } = "";
    public DateTime CreadaEn { get; set; }
    public DateTime? CerradaEn { get; set; }
    public bool EsFacilitador { get; set; }         
    public bool PuedoVotar { get; set; }             //Developer del proyecto
    public List<int> Baraja { get; set; } = new(BarajaValida);
    public RondaActual? Ronda { get; set; }          //null si no hay historia en votación
    public List<ColaPoker> Cola { get; set; } = new();
    public List<RondaPrevia> RondasPrevias { get; set; } = new();   
}

public class RondaActual
{
    public int IdRonda { get; set; }
    public int Numero { get; set; }
    public string Estado { get; set; } = "";         //Votando/Revelada
    public int IdHistoria { get; set; }
    public string Codigo { get; set; } = "";
    public string Descripcion { get; set; } = "";
    public string? Prioridad { get; set; }
    public int? EstimacionActual { get; set; }
    public List<string> Criterios { get; set; } = new();
    public int? MiVoto { get; set; }                 //el voto propio se ve siempre
    public int VotosEmitidos { get; set; }
    public int TotalVotantes { get; set; }
    public List<ParticipantePoker> Participantes { get; set; } = new();
    public ResumenVotos? Resumen { get; set; }       //solo con la ronda revelada
}

public class ParticipantePoker
{
    public int IdUsuario { get; set; }
    public string Nombre { get; set; } = "";
    public bool SoyYo { get; set; }
    public bool YaVoto { get; set; }
    public int? Valor { get; set; }                  
}

public class ResumenVotos
{
    public int Cantidad { get; set; }
    public double Promedio { get; set; }
    public int Moda { get; set; }                   
    public int Minimo { get; set; }
    public int Maximo { get; set; }
    public bool HayConsenso { get; set; }            //todos votaron lo mismo
    public int Sugerida { get; set; }                //carta de la baraja más cercana al promedio
}

public class ColaPoker
{
    public int IdHistoria { get; set; }
    public string Codigo { get; set; } = "";
    public string Descripcion { get; set; } = "";
    public int Orden { get; set; }
    public string Estado { get; set; } = "";         
    public int? EstimacionFinal { get; set; }
    public int? EstimacionActual { get; set; }
    public int Rondas { get; set; }
}

public class RondaPrevia
{
    public int IdRonda { get; set; }
    public int Numero { get; set; }
    public List<VotoPrevio> Votos { get; set; } = new();
    public double Promedio { get; set; }
}

public class VotoPrevio
{
    public string Usuario { get; set; } = "";
    public int Valor { get; set; }
}
