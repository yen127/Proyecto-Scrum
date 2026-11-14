using HU_01_InicioSesion.Data;
using HU_01_InicioSesion.GraphQL;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;

// =====================================================================
//  HU-01 · Inicio de sesión
//  Endpoint: https://localhost:7068/graphql
//  Estructura:  Models/  -> clases con los datos (lo que viene de la BD)
//               Data/    -> repositorio que llama a los stored procedures
//               GraphQL/ -> Queries, Mutations e Inputs
// =====================================================================

var builder = WebApplication.CreateBuilder(args);

// 1. Repositorios (inyección de dependencias)
builder.Services.AddScoped<AuthRepository>();

// 2. Autenticación JWT: valida el token que genera la HU-01.
//    Jwt:Secret tiene que ser IGUAL en el appsettings.json de las 7 APIs.
var jwtSecret = builder.Configuration["Jwt:Secret"]
    ?? throw new InvalidOperationException("Falta 'Jwt:Secret' en appsettings.json");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = false,
            ValidateAudience = false,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret))
        };
        // Si un token es rechazado, la consola dice por qué (vencido, firma inválida, etc.)
        options.Events = new JwtBearerEvents
        {
            OnAuthenticationFailed = ctx =>
            {
                Console.WriteLine($"[JWT] Token rechazado: {ctx.Exception.Message}");
                return Task.CompletedTask;
            }
        };
    });
builder.Services.AddAuthorization();

// 3. GraphQL (HotChocolate)
builder.Services
    .AddGraphQLServer()
    .AddQueryType<AuthQueries>()
    .AddMutationType<AuthMutations>()
    .AddHttpRequestInterceptor<RequestInterceptor>() // guarda la IP para la bitácora
    .AddAuthorization()
    // En desarrollo: mostrar el error real en vez de "Unexpected Execution Error"
    .ModifyRequestOptions(o => o.IncludeExceptionDetails = builder.Environment.IsDevelopment())
    // Escribir en la consola cualquier excepción de un resolver
    .AddErrorFilter(error =>
    {
        if (error.Exception is not null)
            Console.WriteLine($"[GraphQL] Error en '{error.Path}': {error.Exception}");
        return error;
    });

// 4. CORS para que el Frontend pueda consumir esta API
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

var app = builder.Build();

app.UseCors("AllowAll");
app.UseAuthentication();
app.UseAuthorization();

app.MapGraphQL(); // -> /graphql

app.Run();
