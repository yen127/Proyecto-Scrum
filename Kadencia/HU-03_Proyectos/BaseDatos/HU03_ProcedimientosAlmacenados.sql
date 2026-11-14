/* =====================================================================
   HU-03 · Gestión de proyectos · Procedimientos almacenados
   "Como Product Owner, quiero crear proyectos para organizar el trabajo
    de cada iniciativa."

   Base: tiusr31pl_Kadencia · schema Kadencia_123
   Usa tablas existentes: Proyecto, ProyectoMiembro, Usuario, Historia,
   Sprint y HistorialCambio (auditoría).

   Reglas:
     - Nombre, fechas y estado obligatorios; fin >= inicio (ck_proyecto_fechas).
     - Estado: Activo | En pausa | Cerrado (ck_proyecto_estado).
     - El proyecto debe tener al menos un Product Owner y un Scrum Master.
     - Un proyecto Cerrado queda en solo lectura (se puede reabrir).
     - No se cierra un proyecto con un Sprint "En curso".

   Nota: sp_CrearProyecto, sp_EditarProyecto, sp_GuardarMiembroProyecto,
   sp_QuitarMiembroProyecto y sp_ValidarEquipoProyecto no abren
   transacción propia: la API los ejecuta juntos dentro de UNA
   transacción (proyecto + miembros se guardan todo o nada).

   Ejecutar completo. Se puede volver a ejecutar (CREATE OR ALTER).
   ===================================================================== */
USE tiusr31pl_Kadencia;
GO

/* =============================== CONSULTAS ============================ */

-- Proyectos con su resumen. Con @id_usuario_miembro solo los de esa persona.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarProyectos
    @id_usuario_miembro INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT  p.id_proyecto,
            p.codigo,
            p.nombre,
            p.descripcion,
            p.fecha_inicio,
            p.fecha_fin,
            p.estado,
            p.creado_en,
            (SELECT TOP 1 u.nombre FROM ProyectoMiembro pm JOIN Usuario u ON u.id_usuario = pm.id_usuario
              WHERE pm.id_proyecto = p.id_proyecto AND pm.rol_proyecto = N'Product Owner') AS product_owner,
            (SELECT TOP 1 u.nombre FROM ProyectoMiembro pm JOIN Usuario u ON u.id_usuario = pm.id_usuario
              WHERE pm.id_proyecto = p.id_proyecto AND pm.rol_proyecto = N'Scrum Master')  AS scrum_master,
            (SELECT COUNT(*) FROM ProyectoMiembro pm WHERE pm.id_proyecto = p.id_proyecto) AS cantidad_miembros,
            (SELECT COUNT(*) FROM Historia h WHERE h.id_proyecto = p.id_proyecto AND h.activo = 1) AS historias,
            (SELECT COUNT(*) FROM Historia h WHERE h.id_proyecto = p.id_proyecto AND h.activo = 1 AND h.estado = N'Terminada') AS historias_terminadas,
            (SELECT TOP 1 ISNULL(s.nombre, CONCAT(N'Sprint ', s.numero)) FROM Sprint s
              WHERE s.id_proyecto = p.id_proyecto AND s.estado = N'En curso') AS sprint_activo,
            (SELECT TOP 1 pm.rol_proyecto FROM ProyectoMiembro pm
              WHERE pm.id_proyecto = p.id_proyecto AND pm.id_usuario = @id_usuario_miembro) AS mi_rol
    FROM Proyecto p
    WHERE p.activo = 1
      AND (@id_usuario_miembro IS NULL
           OR EXISTS (SELECT 1 FROM ProyectoMiembro pm WHERE pm.id_proyecto = p.id_proyecto AND pm.id_usuario = @id_usuario_miembro))
    ORDER BY CASE p.estado WHEN N'Activo' THEN 1 WHEN N'En pausa' THEN 2 ELSE 3 END, p.fecha_inicio DESC;
END
GO

-- Miembros de todos los proyectos (o de uno)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarMiembrosProyecto
    @id_proyecto INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SELECT  pm.id_proyecto,
            pm.id_usuario,
            u.nombre,
            u.correo,
            pm.rol_proyecto,
            pm.es_aprobador,
            pm.asignado_en
    FROM ProyectoMiembro pm
    JOIN Usuario u ON u.id_usuario = pm.id_usuario
    JOIN Proyecto p ON p.id_proyecto = pm.id_proyecto AND p.activo = 1
    WHERE @id_proyecto IS NULL OR pm.id_proyecto = @id_proyecto
    ORDER BY pm.id_proyecto,
             CASE pm.rol_proyecto WHEN N'Product Owner' THEN 1 WHEN N'Scrum Master' THEN 2 WHEN N'Stakeholder' THEN 4 ELSE 3 END,
             u.nombre;
END
GO

-- Usuarios activos que se pueden asignar a un proyecto
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarUsuariosAsignables
AS
BEGIN
    SET NOCOUNT ON;
    SELECT id_usuario, nombre, correo, roles
    FROM vw_UsuariosConRoles
    WHERE activo = 1
    ORDER BY nombre;
END
GO

-- Roles permitidos dentro de un proyecto: se leen de la regla ck_pm_rol,
-- así la pantalla ofrece exactamente los valores que acepta la tabla.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarRolesProyecto
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @def NVARCHAR(MAX) = (SELECT TOP 1 definition FROM sys.check_constraints WHERE name = N'ck_pm_rol');
    DECLARE @roles TABLE (orden INT, rol NVARCHAR(50));
    DECLARE @i INT = 1, @a INT, @b INT, @n INT = 0;

    WHILE @def IS NOT NULL
    BEGIN
        SET @a = CHARINDEX(N'''', @def, @i);
        IF @a = 0 BREAK;
        SET @b = CHARINDEX(N'''', @def, @a + 1);
        IF @b = 0 BREAK;
        SET @n += 1;
        INSERT INTO @roles VALUES (@n, SUBSTRING(@def, @a + 1, @b - @a - 1));
        SET @i = @b + 1;
    END

    IF NOT EXISTS (SELECT 1 FROM @roles)
        INSERT INTO @roles VALUES (1, N'Product Owner'), (2, N'Scrum Master'), (3, N'Developer'), (4, N'Stakeholder');

    SELECT DISTINCT rol,
           CASE rol WHEN N'Product Owner' THEN 1 WHEN N'Scrum Master' THEN 2 WHEN N'Stakeholder' THEN 4 ELSE 3 END AS orden
    FROM @roles
    ORDER BY orden, rol;
END
GO

/* ======================= CREAR / EDITAR PROYECTO ====================== */

CREATE OR ALTER PROCEDURE Kadencia_123.sp_CrearProyecto
    @nombre       NVARCHAR(150),
    @descripcion  NVARCHAR(MAX) = NULL,
    @fecha_inicio DATE,
    @fecha_fin    DATE,
    @estado       NVARCHAR(20) = N'Activo',
    @id_usuario   INT
AS
BEGIN
    SET NOCOUNT ON;
    SET @nombre = LTRIM(RTRIM(ISNULL(@nombre, N'')));

    IF @nombre = N''
        BEGIN SELECT 0 AS exito, N'El nombre del proyecto es obligatorio.' AS mensaje, CAST(NULL AS INT) AS id_proyecto; RETURN; END
    IF @fecha_inicio IS NULL OR @fecha_fin IS NULL
        BEGIN SELECT 0 AS exito, N'Las fechas de inicio y fin son obligatorias.' AS mensaje, CAST(NULL AS INT) AS id_proyecto; RETURN; END
    IF @fecha_fin < @fecha_inicio
        BEGIN SELECT 0 AS exito, N'La fecha de fin no puede ser anterior a la de inicio.' AS mensaje, CAST(NULL AS INT) AS id_proyecto; RETURN; END
    IF @estado NOT IN (N'Activo', N'En pausa')
        BEGIN SELECT 0 AS exito, N'Un proyecto nuevo solo puede crearse Activo o En pausa.' AS mensaje, CAST(NULL AS INT) AS id_proyecto; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto WHERE activo = 1 AND nombre = @nombre)
        BEGIN SELECT 0 AS exito, N'Ya existe un proyecto con ese nombre.' AS mensaje, CAST(NULL AS INT) AS id_proyecto; RETURN; END

    -- Código siguiente: PRJ-001, PRJ-002, ...
    DECLARE @n INT = ISNULL((SELECT MAX(TRY_CAST(SUBSTRING(codigo, 5, 10) AS INT))
                             FROM Proyecto WITH (UPDLOCK, HOLDLOCK) WHERE codigo LIKE N'PRJ-%'), 0) + 1;
    DECLARE @codigo NVARCHAR(20) = N'PRJ-' + RIGHT(N'000' + CAST(@n AS NVARCHAR(10)), CASE WHEN @n < 1000 THEN 3 ELSE LEN(@n) END);
    WHILE EXISTS (SELECT 1 FROM Proyecto WHERE codigo = @codigo)
    BEGIN
        SET @n += 1;
        SET @codigo = N'PRJ-' + RIGHT(N'000' + CAST(@n AS NVARCHAR(10)), CASE WHEN @n < 1000 THEN 3 ELSE LEN(@n) END);
    END

    INSERT INTO Proyecto (codigo, nombre, descripcion, fecha_inicio, fecha_fin, estado, activo, creado_en)
    VALUES (@codigo, @nombre, NULLIF(LTRIM(RTRIM(@descripcion)), N''), @fecha_inicio, @fecha_fin, @estado, 1, SYSDATETIME());

    DECLARE @id INT = SCOPE_IDENTITY();

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Proyecto', @id, N'Crear', CONCAT(@codigo, N': ', @nombre), SYSDATETIME());

    SELECT 1 AS exito, CONCAT(N'Proyecto ', @codigo, N' "', @nombre, N'" creado.') AS mensaje, @id AS id_proyecto;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_EditarProyecto
    @id_proyecto  INT,
    @nombre       NVARCHAR(150),
    @descripcion  NVARCHAR(MAX) = NULL,
    @fecha_inicio DATE,
    @fecha_fin    DATE,
    @estado       NVARCHAR(20),
    @id_usuario   INT
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @codigo NVARCHAR(20), @estado_actual NVARCHAR(20);
    SELECT @codigo = codigo, @estado_actual = estado
    FROM Proyecto WITH (UPDLOCK, HOLDLOCK) WHERE id_proyecto = @id_proyecto AND activo = 1;
    SET @nombre = LTRIM(RTRIM(ISNULL(@nombre, N'')));

    IF @codigo IS NULL
        BEGIN SELECT 0 AS exito, N'El proyecto no existe.' AS mensaje; RETURN; END
    IF @estado_actual = N'Cerrado'
        BEGIN SELECT 0 AS exito, @codigo + N' está cerrado y queda en solo lectura. Reábrelo para editarlo.' AS mensaje; RETURN; END
    IF @nombre = N''
        BEGIN SELECT 0 AS exito, N'El nombre del proyecto es obligatorio.' AS mensaje; RETURN; END
    IF @fecha_inicio IS NULL OR @fecha_fin IS NULL
        BEGIN SELECT 0 AS exito, N'Las fechas de inicio y fin son obligatorias.' AS mensaje; RETURN; END
    IF @fecha_fin < @fecha_inicio
        BEGIN SELECT 0 AS exito, N'La fecha de fin no puede ser anterior a la de inicio.' AS mensaje; RETURN; END
    IF @estado NOT IN (N'Activo', N'En pausa')
        BEGIN SELECT 0 AS exito, N'Para cerrar el proyecto usa la opción "Cerrar".' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto WHERE activo = 1 AND nombre = @nombre AND id_proyecto <> @id_proyecto)
        BEGIN SELECT 0 AS exito, N'Ya existe otro proyecto con ese nombre.' AS mensaje; RETURN; END

    UPDATE Proyecto
    SET nombre = @nombre, descripcion = NULLIF(LTRIM(RTRIM(@descripcion)), N''),
        fecha_inicio = @fecha_inicio, fecha_fin = @fecha_fin, estado = @estado
    WHERE id_proyecto = @id_proyecto;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Proyecto', @id_proyecto, N'Editar', CONCAT(@codigo, N': ', @nombre, N' (', @estado, N')'), SYSDATETIME());

    SELECT 1 AS exito, CONCAT(N'Proyecto ', @codigo, N' actualizado.') AS mensaje;
END
GO

/* =============================== MIEMBROS ============================= */

-- Agrega un miembro o le cambia el rol si ya estaba
CREATE OR ALTER PROCEDURE Kadencia_123.sp_GuardarMiembroProyecto
    @id_proyecto  INT,
    @id_usuario   INT,
    @rol_proyecto NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @nombre NVARCHAR(150) = (SELECT nombre FROM Usuario WHERE id_usuario = @id_usuario AND activo = 1);

    IF NOT EXISTS (SELECT 1 FROM Proyecto WHERE id_proyecto = @id_proyecto AND activo = 1)
        BEGIN SELECT 0 AS exito, N'El proyecto no existe.' AS mensaje; RETURN; END
    IF @nombre IS NULL
        BEGIN SELECT 0 AS exito, N'El usuario no existe o está inactivo.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_pm_rol')
       AND NOT EXISTS (SELECT 1 FROM sys.check_constraints
                       WHERE name = N'ck_pm_rol' AND definition LIKE N'%''' + @rol_proyecto + N'''%')
        BEGIN SELECT 0 AS exito, N'El rol "' + ISNULL(@rol_proyecto, N'') + N'" no es válido para un proyecto.' AS mensaje; RETURN; END

    IF EXISTS (SELECT 1 FROM ProyectoMiembro WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario)
        UPDATE ProyectoMiembro
        SET rol_proyecto = @rol_proyecto,
            es_aprobador = CASE WHEN @rol_proyecto = N'Product Owner' THEN 1 ELSE 0 END
        WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario AND rol_proyecto <> @rol_proyecto;
    ELSE
        INSERT INTO ProyectoMiembro (id_proyecto, id_usuario, rol_proyecto, es_aprobador, asignado_en)
        VALUES (@id_proyecto, @id_usuario, @rol_proyecto,
                CASE WHEN @rol_proyecto = N'Product Owner' THEN 1 ELSE 0 END, SYSDATETIME());

    SELECT 1 AS exito, @nombre + N' asignado como ' + @rol_proyecto + N'.' AS mensaje;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_QuitarMiembroProyecto
    @id_proyecto INT,
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    DELETE FROM ProyectoMiembro WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario;
    SELECT 1 AS exito, N'Miembro quitado del proyecto.' AS mensaje;
END
GO

-- Regla de negocio: al menos un Product Owner y un Scrum Master
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ValidarEquipoProyecto
    @id_proyecto INT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM ProyectoMiembro WHERE id_proyecto = @id_proyecto AND rol_proyecto = N'Product Owner')
        BEGIN SELECT 0 AS exito, N'El proyecto debe tener al menos un Product Owner.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM ProyectoMiembro WHERE id_proyecto = @id_proyecto AND rol_proyecto = N'Scrum Master')
        BEGIN SELECT 0 AS exito, N'El proyecto debe tener al menos un Scrum Master.' AS mensaje; RETURN; END
    SELECT 1 AS exito, N'Equipo válido.' AS mensaje;
END
GO

/* ============================ CERRAR / REABRIR ======================== */

-- @estado: 'Cerrado' (cerrar), 'Activo' (reabrir o reactivar) o 'En pausa'
CREATE OR ALTER PROCEDURE Kadencia_123.sp_CambiarEstadoProyecto
    @id_proyecto INT,
    @estado      NVARCHAR(20),
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @codigo NVARCHAR(20), @nombre NVARCHAR(150), @estado_actual NVARCHAR(20);
    BEGIN TRAN;

    SELECT @codigo = codigo, @nombre = nombre, @estado_actual = estado
    FROM Proyecto WITH (UPDLOCK, HOLDLOCK) WHERE id_proyecto = @id_proyecto AND activo = 1;

    IF @codigo IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto no existe.' AS mensaje; RETURN; END
    IF @estado NOT IN (N'Activo', N'En pausa', N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Estado inválido.' AS mensaje; RETURN; END
    IF @estado = @estado_actual
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' ya está "' + @estado + N'".' AS mensaje; RETURN; END
    IF @estado = N'Cerrado' AND EXISTS (SELECT 1 FROM Sprint WHERE id_proyecto = @id_proyecto AND estado = N'En curso')
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' tiene un Sprint en curso; ciérralo antes de cerrar el proyecto.' AS mensaje; RETURN; END

    UPDATE Proyecto SET estado = @estado WHERE id_proyecto = @id_proyecto;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Proyecto', @id_proyecto,
            CASE WHEN @estado = N'Cerrado' THEN N'Cerrar' WHEN @estado_actual = N'Cerrado' THEN N'Reabrir' ELSE N'Cambiar estado' END,
            CONCAT(@codigo, N': ', @estado_actual, N' -> ', @estado), SYSDATETIME());

    COMMIT;
    SELECT 1 AS exito,
           CASE WHEN @estado = N'Cerrado' THEN N'Proyecto ' + @codigo + N' cerrado. Queda en solo lectura con todo su historial.'
                WHEN @estado_actual = N'Cerrado' THEN N'Proyecto ' + @codigo + N' reabierto.'
                ELSE N'Proyecto ' + @codigo + N' ahora está "' + @estado + N'".' END AS mensaje;
END
GO
