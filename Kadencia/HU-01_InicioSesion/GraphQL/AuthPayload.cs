namespace HU_01_InicioSesion.GraphQL;

public class AuthPayload
{
    public string Token { get; set; } = "";
    public UserType User { get; set; } = new();
}
