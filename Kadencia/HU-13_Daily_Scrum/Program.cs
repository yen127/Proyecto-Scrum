using HU_13_Daily_Scrum.Data;
using HU_13_Daily_Scrum.GraphQL;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;

// =====================================================================
//  HU-13 · Daily Scrum: planificación de la reunión diaria con planes
//          alternativos (A, B, C), las tres preguntas, asistencia y minuta
//  Endpoint: https://localhost:7113/graphql
//  Estructura:  Models/  -> clases con los datos (lo que viene de la BD)
//               Data/    -> repositorio que llama a los stored procedures
//               GraphQL/ -> Queries, Mutations e Inputs
// =====================================================================

var builder = WebApplication.CreateBuilder(args);

// 1. Repositorios (inyección de dependencias)
builder.Services.AddScoped<DailyRepository>();

// 2. Autenticación JWT: valida el token que genera la HU-01.
//    Jwt:Secret tiene que ser IGUAL en el appsettings.json de todas las APIs.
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
    .AddQueryType<DailyQueries>()
    .AddMutationType<DailyMutations>()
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
