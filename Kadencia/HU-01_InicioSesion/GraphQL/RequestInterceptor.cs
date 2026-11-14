using HotChocolate.AspNetCore;
using HotChocolate.Execution;
using Microsoft.AspNetCore.Http;

namespace HU_01_InicioSesion.GraphQL;

public class RequestInterceptor : DefaultHttpRequestInterceptor
{
    public override ValueTask OnCreateAsync(HttpContext context,
        IRequestExecutor requestExecutor, IQueryRequestBuilder requestBuilder,
        CancellationToken cancellationToken)
    {
        // El login llega a través del servidor del frontend (Program.cs), que manda la IP
        // real del usuario en X-Forwarded-For. Solo se acepta si la petición viene de la
        // misma máquina (el frontend); si no, se usa la IP de la conexión.
        var remota = context.Connection.RemoteIpAddress;
        var reenviada = context.Request.Headers["X-Forwarded-For"].ToString().Split(',')[0].Trim();
        var ip = remota is not null && System.Net.IPAddress.IsLoopback(remota) && reenviada.Length > 0
            ? reenviada
            : remota?.ToString();

        
        requestBuilder.SetProperty("IpAddress", ip);

        return base.OnCreateAsync(context, requestExecutor, requestBuilder, cancellationToken);
    }
}
