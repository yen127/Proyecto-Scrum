using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

// =====================================================================
//  Kadencia_Frontend · sirve las páginas y guarda la sesión en el SERVIDOR
//
//  El token (JWT) que genera la HU-01 NUNCA llega al navegador:
//   1. /auth/login   -> llama a la HU-01, guarda el token en la sesión del
//                       servidor y al navegador solo le da una cookie HttpOnly
//                       (JavaScript no la puede leer).
//   2. /api/{hu}/graphql -> las pantallas llaman aquí; el servidor reenvía la
//                       consulta a la API de esa HU agregando el token.
//   3. /auth/logout  -> borra la sesión.
//  Las direcciones de las 7 APIs están en appsettings.json ("Apis").
// =====================================================================

var builder = WebApplication.CreateBuilder(args);

// Sesión en memoria del servidor
builder.Services.AddDistributedMemoryCache();
builder.Services.AddSession(o =>
{
    o.IdleTimeout = TimeSpan.FromMinutes(30);            // se cierra tras 30 min sin actividad
    o.Cookie.Name = "Kadencia.Sesion";
    o.Cookie.HttpOnly = true;                             // JavaScript no puede leer la cookie
    o.Cookie.IsEssential = true;
    o.Cookie.SameSite = SameSiteMode.Strict;              // otro sitio no puede usar la sesión
    o.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
});
builder.Services.AddHttpClient("apis", c => c.Timeout = TimeSpan.FromSeconds(30));

var app = builder.Build();

var apis = builder.Configuration.GetSection("Apis").Get<Dictionary<string, string>>()
           ?? throw new InvalidOperationException("Falta la sección 'Apis' en appsettings.json");

app.UseSession();

// --------------------------- Protección de rutas ---------------------------
// El SERVIDOR decide si entrega cada página .html, antes de mandar el archivo:
//  - Sin sesión válida (token en la sesión y sin vencer) -> login.html
//  - Stakeholder / Cliente -> solo sprint-review.html
//  - seguridad.html -> solo Scrum Master, Product Owner, Administrador o SuperUsuario
// Escribir la dirección de una página o editar el localStorage ya no basta para verla.
// (Además, cada API revisa el rol con [Authorize] antes de devolver datos.)
app.Use(async (ctx, next) =>
{
    var ruta = ctx.Request.Path.Value?.ToLowerInvariant() ?? "/";
    var esPagina = ruta == "/" || ruta.EndsWith(".html");
    if (!esPagina || ruta == "/login.html") { await next(); return; }

    var usuario = ctx.Session.GetString("usuario");
    if (usuario is null || ctx.Session.GetString("token") is null || SesionVencida(ctx))
    {
        // Si traía la cookie de sesión, la sesión venció; si no, nunca inició sesión
        var vencida = ctx.Request.Cookies.ContainsKey("Kadencia.Sesion") && ruta is not ("/" or "/index.html");
        ctx.Session.Clear();
        ctx.Response.Headers["Cache-Control"] = "no-store";
        ctx.Response.Redirect(vencida ? "login.html?expirada=1" : "login.html?sesion=0");
        return;
    }

    var rol = "";
    try { rol = JsonNode.Parse(usuario)?["rol"]?.ToString() ?? ""; } catch { /* rol vacío */ }
    var esCliente = Regex.IsMatch(rol, "stakeholder|cliente", RegexOptions.IgnoreCase);
    var esGestion = !esCliente && Regex.IsMatch(rol, @"scrum|admin|superusuario|product owner|\bpo\b", RegexOptions.IgnoreCase);

    string? destino = null;
    if (ruta is "/" or "/index.html") destino = esCliente ? "sprint-review.html" : "dashboard.html";
    else if (esCliente && ruta != "/sprint-review.html") destino = "sprint-review.html";
    else if (ruta == "/seguridad.html" && !esGestion) destino = "dashboard.html";

    if (destino is not null) { ctx.Response.Redirect(destino); return; }

    ctx.Response.OnStarting(() => { ctx.Response.Headers["Cache-Control"] = "no-store"; return Task.CompletedTask; });
    await next();
});

// Archivos estáticos (HTML, CSS, JS, imágenes)
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    // El navegador siempre pregunta si el archivo cambió antes de usar su copia guardada.
    // Las páginas protegidas ya llevan "no-store" (no se guardan: el botón Atrás no las muestra tras cerrar sesión).
    OnPrepareResponse = ctx =>
    {
        if (!ctx.Context.Response.Headers.ContainsKey("Cache-Control"))
            ctx.Context.Response.Headers["Cache-Control"] = "no-cache";
    }
});

// ----------------------------- Inicio de sesión -----------------------------
app.MapPost("/auth/login", async (HttpContext ctx, IHttpClientFactory http) =>
{
    if (!PeticionPropia(ctx)) return Results.StatusCode(StatusCodes.Status403Forbidden);

    var datos = await ctx.Request.ReadFromJsonAsync<LoginRequest>();
    if (datos is null || string.IsNullOrWhiteSpace(datos.Email) || string.IsNullOrEmpty(datos.Password))
        return Results.Json(new { message = "Escribe tu correo y tu contraseña." }, statusCode: 400);

    var consulta = new
    {
        query = "mutation Login($email: String!, $password: String!) { login(input: { email: $email, password: $password }) { token user { id nombre email rol } } }",
        variables = new { email = datos.Email.Trim(), password = datos.Password }
    };

    using var req = new HttpRequestMessage(HttpMethod.Post, apis["hu01"]) { Content = JsonContent.Create(consulta) };
    // La HU-01 registra la IP del usuario en la bitácora de intentos
    req.Headers.TryAddWithoutValidation("X-Forwarded-For", ctx.Connection.RemoteIpAddress?.ToString());

    JsonNode? json;
    try
    {
        using var resp = await http.CreateClient("apis").SendAsync(req);
        json = JsonNode.Parse(await resp.Content.ReadAsStringAsync());
    }
    catch (Exception)
    {
        return Results.Json(new { message = "No se pudo conectar con la API de inicio de sesión (HU-01). Verifica que esté corriendo." }, statusCode: 502);
    }

    var error = json?["errors"]?[0]?["message"]?.GetValue<string>();
    if (error is not null)
        return Results.Json(new { message = error }, statusCode: 401);

    var login = json?["data"]?["login"];
    var token = login?["token"]?.GetValue<string>();
    if (token is null || login?["user"] is not JsonObject usuario)
        return Results.Json(new { message = "La API de inicio de sesión devolvió una respuesta inválida." }, statusCode: 502);

    // Guardar en el servidor. Al navegador solo van los datos para mostrar (nombre, rol...)
    var exp = LeerVencimiento(token);
    var datosUsuario = (JsonObject)usuario.DeepClone();
    datosUsuario["exp"] = exp;

    ctx.Session.Clear();
    ctx.Session.SetString("token", token);
    ctx.Session.SetString("exp", exp.ToString());
    ctx.Session.SetString("usuario", datosUsuario.ToJsonString());

    return Results.Json(new { user = datosUsuario });
});

// ------------------------------ Cerrar sesión ------------------------------
app.MapPost("/auth/logout", (HttpContext ctx) =>
{
    ctx.Session.Clear();
    ctx.Response.Cookies.Delete("Kadencia.Sesion");
    return Results.Ok(new { ok = true });
});

// ------------------- ¿Hay sesión activa? (datos para mostrar) -------------------
app.MapGet("/auth/sesion", (HttpContext ctx) =>
{
    var usuario = ctx.Session.GetString("usuario");
    if (usuario is null || SesionVencida(ctx)) return Results.Json(new { message = "Sin sesión" }, statusCode: 401);
    return Results.Content($"{{\"user\":{usuario}}}", "application/json", Encoding.UTF8);
});

// ------------- Puente hacia las APIs: agrega el token de la sesión -------------
app.MapPost("/api/{hu}/graphql", async (string hu, HttpContext ctx, IHttpClientFactory http) =>
{
    if (!PeticionPropia(ctx)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    if (!apis.TryGetValue(hu, out var url))                 // solo las APIs configuradas
        return Results.Json(new { errors = new[] { new { message = $"No existe la API '{hu}'." } } }, statusCode: 404);

    var token = ctx.Session.GetString("token");
    if (token is null || SesionVencida(ctx))
    {
        ctx.Session.Clear();
        return Results.Json(new
        {
            errors = new[] { new { message = "Tu sesión expiró. Inicia sesión de nuevo.", extensions = new { code = "AUTH_NOT_AUTHENTICATED" } } }
        }, statusCode: 401);
    }

    using var req = new HttpRequestMessage(HttpMethod.Post, url) { Content = new StreamContent(ctx.Request.Body) };
    req.Content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
    req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

    try
    {
        using var resp = await http.CreateClient("apis").SendAsync(req);
        var cuerpo = await resp.Content.ReadAsStringAsync();
        return Results.Content(cuerpo, "application/json", Encoding.UTF8, (int)resp.StatusCode);
    }
    catch (Exception)
    {
        return Results.Json(new
        {
            errors = new[] { new { message = $"No se pudo conectar con la API {hu.ToUpper().Replace("HU", "HU-")} ({url}). Verifica que esté corriendo.", extensions = new { code = "API_NO_DISPONIBLE" } } }
        }, statusCode: 502);
    }
});

app.Run();

// ------------------------------- Auxiliares -------------------------------

// Defensa contra CSRF: solo las pantallas de Kadencia mandan este encabezado.
// Un sitio externo no puede agregarlo sin permiso de CORS (y este servidor no lo da).
static bool PeticionPropia(HttpContext ctx) => ctx.Request.Headers["X-Kadencia"] == "1";

// El token vence a las 2 horas (campo "exp" del JWT)
static bool SesionVencida(HttpContext ctx)
    => long.TryParse(ctx.Session.GetString("exp"), out var exp) && exp > 0
       && DateTimeOffset.FromUnixTimeSeconds(exp) < DateTimeOffset.UtcNow;

static long LeerVencimiento(string jwt)
{
    try
    {
        var partes = jwt.Split('.');
        var payload = partes[1].Replace('-', '+').Replace('_', '/');
        payload = payload.PadRight(payload.Length + (4 - payload.Length % 4) % 4, '=');
        using var doc = JsonDocument.Parse(Convert.FromBase64String(payload));
        return doc.RootElement.TryGetProperty("exp", out var e) ? e.GetInt64() : 0;
    }
    catch { return 0; }
}

record LoginRequest(string Email, string Password);