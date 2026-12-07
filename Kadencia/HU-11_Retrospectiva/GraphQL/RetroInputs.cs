namespace HU_11_Retrospectiva.GraphQL;

// Aporte: categoria = "positivo" (qué salió bien), "mejora" (qué mejorar) o "accion" (idea de acción)
public record ItemRetroInput(int IdRetro, string Categoria, string Descripcion);

// Acción acordada: siempre con responsable y fecha límite (yyyy-MM-dd)
public record AccionRetroInput(int IdRetro, string Descripcion, int IdResponsable, string FechaLimite);
