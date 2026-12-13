using HotChocolate;

namespace HU_09_Impedimentos.GraphQL;

// Datos que llegan desde la pantalla. Las fechas viajan como texto yyyy-MM-dd.

public class ImpedimentoInput
{
    public int IdProyecto { get; set; }
    public string Descripcion { get; set; } = "";
    public string Prioridad { get; set; } = "";        // Alta | Media | Baja
    public int? IdHistoria { get; set; }
    public int? IdTarea { get; set; }
    public string? FechaLimite { get; set; }
    public int? IdResponsable { get; set; }            // solo lo respeta si quien registra es Scrum Master
}

public class EditarImpedimentoInput
{
    public string Descripcion { get; set; } = "";
    public string Prioridad { get; set; } = "";
    public int? IdHistoria { get; set; }
    public int? IdTarea { get; set; }
    public string? FechaLimite { get; set; }
}

public class ResolverImpedimentoInput
{
    public int IdImpedimento { get; set; }
    public string Solucion { get; set; } = "";
    public string FechaSolucion { get; set; } = "";
    public bool Aprobar { get; set; }                  // aprobar la solución al registrarla
}

public class ImpedimentoPayload
{
    public int IdImpedimento { get; set; }
    public string Mensaje { get; set; } = "";
}

public static class Fechas
{
    // Convierte "yyyy-MM-dd" en fecha. Si viene vacía devuelve null; si viene mal escrita, avisa.
    public static DateTime? Leer(string? texto, string campo)
    {
        if (string.IsNullOrWhiteSpace(texto)) return null;
        if (DateTime.TryParseExact(texto.Trim(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.None, out var fecha))
            return fecha.Date;
        throw new GraphQLException($"{campo} no es una fecha válida (use año-mes-día).");
    }
}
