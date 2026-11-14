# Kadencia · APIs (una por historia de usuario)

| API | Endpoint |
|---|---|
| HU-01 Inicio de sesión | https://localhost:7068/graphql |
| HU-02 Gestión de usuarios y roles ✅ | https://localhost:7206/graphql |
| HU-03 Proyectos ✅ | https://localhost:7251/graphql |
| HU-04 Product Backlog ✅ | https://localhost:7181/graphql |
| HU-05 Sprints | https://localhost:7036/graphql |
| HU-06 Sprint Backlog ✅ | https://localhost:7000/graphql |
| HU-07 Tareas | https://localhost:7081/graphql |

Para levantarlas todas juntas en Visual Studio: elegir el perfil de inicio **"Todas las APIs"**
(junto al botón ▶). Si no aparece: clic derecho en la solución → *Configurar proyectos de inicio* →
*Varios proyectos de inicio* → marcar todos en *Iniciar*.

## Estructura de cada API

```
HU-0X_Nombre/
├── Program.cs           ← JWT, CORS y GraphQL (igual en todas)
├── appsettings.json     ← connection string y Jwt:Secret (IGUALES en las 7)
├── Models/              ← clases con los datos: lo que viene de la BD o lo que se devuelve
├── Data/                ← repositorio: llama a los stored procedures y llena los Models
└── GraphQL/             ← Queries, Mutations e Inputs (lo que ve el frontend)
```

¿Va en Models o en GraphQL?
- **Models**: representa un registro (Usuario, Rol, Sprint, Tarea…). Lo usa el repositorio.
- **GraphQL**: lo que solo existe para la API: `XxxInput` (datos que llegan en una mutation),
  `XxxPayload` (respuesta especial de una mutation), las clases `XxxQueries` y `XxxMutations`.

## Cómo llenar una HU (ejemplo: HU-05 Sprints)

**1. Models/Sprint.cs**
```csharp
namespace HU_05_Sprints.Models;

public class Sprint
{
    public int Id { get; set; }
    public string Nombre { get; set; } = "";
    public DateTime FechaInicio { get; set; }
    public DateTime FechaFin { get; set; }
    public string Estado { get; set; } = "";
}
```

**2. Data/SprintRepository.cs**
```csharp
using System.Data;
using Microsoft.Data.SqlClient;
using HU_05_Sprints.Models;

namespace HU_05_Sprints.Data;

public class SprintRepository
{
    private readonly string _connectionString;

    public SprintRepository(IConfiguration config)
    {
        _connectionString = config.GetConnectionString("KadenciaDB")!;
    }

    public async Task<List<Sprint>> ListarSprintsAsync(int idProyecto)
    {
        var lista = new List<Sprint>();
        using var conn = new SqlConnection(_connectionString);
        using var cmd = new SqlCommand("sp_ListarSprints", conn) { CommandType = CommandType.StoredProcedure };
        cmd.Parameters.AddWithValue("@id_proyecto", idProyecto);

        await conn.OpenAsync();
        using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            lista.Add(new Sprint
            {
                Id = reader.GetInt32("id_sprint"),
                Nombre = reader.GetString("nombre"),
                FechaInicio = reader.GetDateTime("fecha_inicio"),
                FechaFin = reader.GetDateTime("fecha_fin"),
                Estado = reader.GetString("estado")
            });
        }
        return lista;
    }
}
```

**3. GraphQL/SprintQueries.cs** (ya existe con `Ping`, se agrega el método)
```csharp
[Authorize] // cualquier usuario con sesión iniciada
public async Task<List<Sprint>> ListarSprints(int idProyecto, [Service] SprintRepository repo)
    => await repo.ListarSprintsAsync(idProyecto);
```
(agregar arriba `using HU_05_Sprints.Data;` y `using HU_05_Sprints.Models;`)

**4. Program.cs**: registrar el repositorio
```csharp
builder.Services.AddScoped<SprintRepository>();
```

Listo: `{ listarSprints(idProyecto: 1) { id nombre estado } }` en https://localhost:7036/graphql

## Reglas para que todo funcione junto
- `Jwt:Secret` tiene que ser **el mismo** en las 7 APIs; si no, el token de la HU-01 no sirve en las demás.
- No cambiar la versión de HotChocolate en una sola API: las 7 usan 13.9.14.
- Si cambian un puerto en `launchSettings.json`, cambiarlo también en `js/api.js` del frontend.

## HU-06 · Sprint Backlog (ya implementada)

Trabaja sobre las tablas que ya existen en `tiusr31pl_Kadencia` (schema `Kadencia_123`):
`Sprint`, `Historia`, `CriterioAceptacion`, `HistoriaSprint`, `Proyecto` y `HistorialCambio`.
No crea tablas nuevas.

1. Ejecutar `HU-06_Historias_Sprints/BaseDatos/HU06_ProcedimientosAlmacenados.sql`.
2. Probar con `HU06_Pruebas.sql` (SQL) y con `HU-06_Historias_Sprints.http` (API).

| Operación GraphQL | Procedimiento | Quién |
|---|---|---|
| `listarSprints(idProyecto)` | `sp_ListarSprints` | Cualquiera con sesión |
| `obtenerSprint(idSprint)` | `sp_ObtenerSprint` | Cualquiera con sesión |
| `listarHistoriasSprint(idSprint)` | `sp_ListarHistoriasSprint` | Cualquiera con sesión |
| `listarHistoriasDisponibles(idSprint)` | `sp_ListarHistoriasDisponiblesSprint` | Cualquiera con sesión |
| `agregarHistoriaSprint(idSprint, idHistoria)` | `sp_AgregarHistoriaSprint` | Scrum Master, Product Owner, Administrador |
| `quitarHistoriaSprint(idSprint, idHistoria)` | `sp_QuitarHistoriaSprint` | Scrum Master, Product Owner, Administrador |
| `confirmarCompromisoSprint(idSprint)` | `sp_ConfirmarCompromisoSprint` | Scrum Master, Product Owner, Administrador |

Reglas que validan los procedimientos:
- Solo entran historias activas, **aprobadas por el PO**, priorizadas, estimadas y con todos sus criterios aprobados.
- La suma de `puntos_comprometidos` no puede superar `Sprint.capacidad_puntos`.
- Una historia solo puede estar en **un Sprint activo** (no `Cerrado`).
- Solo se modifica un Sprint que no esté `En curso` ni `Cerrado` y cuyo compromiso no se haya confirmado.
- Cada cambio queda en `HistorialCambio` con usuario y fecha (se ve en `vw_Auditoria`).
  El usuario se toma del token, no del frontend.

## HU-04 · Product Backlog (ya implementada)

Trabaja sobre las tablas existentes: `Historia`, `CriterioAceptacion`, `Proyecto`, `Usuario`
y `HistorialCambio`. No crea tablas.

1. Ejecutar `HU-04_Historias_Usuario/BaseDatos/HU04_ProcedimientosAlmacenados.sql`.
2. Probar con `HU-04_Historias_Usuario.http` (token de `ana.solano@kadencia.cr`, Product Owner).

| Operación GraphQL | Procedimiento | Quién |
|---|---|---|
| `listarProyectos` | `sp_ListarProyectosBacklog` | Cualquiera con sesión |
| `productBacklog(idProyecto)` | `sp_ListarHistoriasBacklog` + `sp_ListarCriteriosBacklog` | Cualquiera con sesión |
| `crearHistoria(input)` | `sp_CrearHistoria` + `sp_AgregarCriterioHistoria` (en una transacción) | PO, Administrador, SuperUsuario |
| `editarHistoria(idHistoria, input)` | `sp_EditarHistoria` + `sp_AgregarCriterioHistoria` | PO, Administrador, SuperUsuario |
| `desactivarHistoria(idHistoria)` | `sp_DesactivarHistoria` | PO, Administrador, SuperUsuario |
| `moverHistoria(idHistoria, direccion)` | `sp_MoverHistoriaBacklog` | PO, Administrador, SuperUsuario |
| `aprobarHistoria(idHistoria)` | `sp_AprobarHistoria` | PO, Administrador, SuperUsuario |
| `solicitarAjustes(idHistoria, observaciones)` | `sp_SolicitarAjustesHistoria` | PO, Administrador, SuperUsuario |
| `marcarCriterioCumplido(idCriterio, evidenciaUrl)` | `sp_MarcarCriterioCumplido` | Cualquiera con sesión (el miembro) |
| `validarCriterio(idCriterio, aceptado, comentario)` | `sp_ValidarCriterio` | PO, Administrador, SuperUsuario |
| `aceptarHistoria(idHistoria)` | `sp_AceptarHistoria` | PO, Administrador, SuperUsuario |

Flujo: **registrar** (Nueva / Pendiente) → **aprobar** o pedir ajustes → entra al Sprint (HU-06)
→ el miembro **marca criterios cumplidos** con evidencia → el PO o el Admin los **valida**
→ el PO o el Admin **acepta** la historia (Terminada). Cada paso queda en `HistorialCambio`.

## HU-03 · Gestión de proyectos (ya implementada)

La carpeta se renombró de `HU-03_Productos` a **`HU-03_Proyectos`** (así se llama en el documento del curso).
Trabaja sobre `Proyecto`, `ProyectoMiembro`, `Usuario`, `Historia`, `Sprint` y `HistorialCambio`.

1. Ejecutar `HU-03_Proyectos/BaseDatos/HU03_ProcedimientosAlmacenados.sql`.
2. Probar con `HU-03_Proyectos.http` (token de `ana.solano@kadencia.cr`).

| Operación GraphQL | Procedimiento | Quién |
|---|---|---|
| `listarProyectos(soloMios)` | `sp_ListarProyectos` + `sp_ListarMiembrosProyecto` | Cualquiera con sesión |
| `listarUsuariosAsignables` | `sp_ListarUsuariosAsignables` | Cualquiera con sesión |
| `listarRolesProyecto` | `sp_ListarRolesProyecto` (lee los valores de `ck_pm_rol`) | Cualquiera con sesión |
| `crearProyecto(input)` | `sp_CrearProyecto` + `sp_GuardarMiembroProyecto` + `sp_ValidarEquipoProyecto` (una transacción) | PO, Administrador, SuperUsuario |
| `editarProyecto(idProyecto, input)` | `sp_EditarProyecto` + `sp_QuitarMiembroProyecto` / `sp_GuardarMiembroProyecto` + `sp_ValidarEquipoProyecto` | PO, Administrador, SuperUsuario |
| `cambiarEstadoProyecto(idProyecto, estado)` | `sp_CambiarEstadoProyecto` (Cerrar / Reabrir) | PO, Administrador, SuperUsuario |

Reglas: nombre, fechas y estado obligatorios; fin ≥ inicio; **al menos un Product Owner y un Scrum Master**;
un proyecto **Cerrado** queda en solo lectura (no se edita ni se le agregan historias) y se puede reabrir;
no se cierra con un Sprint en curso.

## HU-02 · Usuarios y roles (completa)

Los procedimientos originales (`sp_ListarUsuarios`, `sp_ListarRoles`, `sp_CrearUsuario`,
`sp_CambiarEstadoUsuario`) no se modificaron. Se agregaron los que faltaban:

1. Ejecutar `HU-02_Gestion_usuarios_roles/BaseDatos/HU02_ProcedimientosAdicionales.sql`.
2. Probar con `HU-02_Gestion_usuarios_roles.http` (token de `sofia.rojas@kadencia.cr`, Administrador).

| Operación GraphQL | Procedimientos | Quién |
|---|---|---|
| `usuariosGestion` | `sp_ListarUsuariosGestion` | Administrador, SuperUsuario |
| `listarRoles` | `sp_ListarRoles` | Cualquiera |
| `crearUsuario(input)` (uno o varios roles en `idsRoles`) | `sp_CrearUsuario` + `sp_ObtenerIdUsuarioPorCorreo` + `sp_QuitarRolesUsuario` / `sp_AgregarRolUsuario` | Administrador, SuperUsuario |
| `editarUsuario(idUsuario, input)` | `sp_EditarUsuario` + `sp_QuitarRolesUsuario` / `sp_AgregarRolUsuario` (una transacción) | Administrador, SuperUsuario |
| `cambiarEstadoUsuario(idUsuario, activo)` | `sp_CambiarEstadoUsuario` | Administrador, SuperUsuario |

Reglas: correo con formato válido y único; contraseña temporal de 8+ caracteres con número y mayúscula
(se guarda con BCrypt); al menos un rol; el administrador no puede desactivarse ni quitarse a sí mismo
el rol de Administrador. Cada cambio queda en `HistorialCambio` (`sp_RegistrarCambioUsuario`).
