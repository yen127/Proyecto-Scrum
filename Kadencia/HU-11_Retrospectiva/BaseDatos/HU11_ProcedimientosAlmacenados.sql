/* =====================================================================
   HU-11 · Retrospectiva
   Procedimientos almacenados sobre las tablas que YA existen:
     Retrospectiva (id_retro, id_sprint, estado, abierta_en, cerrada_en)
     RetroItem     (id_item, id_retro, id_usuario, categoria, descripcion, creado_en)
     AccionMejora  (id_accion, id_retro, descripcion, id_responsable, fecha_limite, estado)
   No se crea ni se modifica ninguna tabla.

   Reglas de la base que se respetan:
     ck_retro_estado -> 'Abierta' o 'Cerrada'
     ck_ri_categoria -> 'positivo', 'mejora' o 'accion'
     ck_am_estado    -> 'Pendiente', 'En curso' o 'Cumplida'

   Criterios:
     - Una retrospectiva pertenece a un Sprint cerrado o por cerrar (En curso o Cerrado).
     - Cada acción tiene responsable y fecha límite.
     - Al cerrarla queda en solo lectura (solo se sigue actualizando el estado de las acciones).
     - Se puede consultar el historial de retrospectivas.

   Todos los procedimientos que cambian datos responden SELECT exito, mensaje.
   ===================================================================== */

USE tiusr31pl_Kadencia;
GO

/* ------------------------------ Consultas ------------------------------ */

-- Sprints en curso o cerrados con su retrospectiva (si ya tiene). Sirve de selector y de historial.
-- El equipo solo ve los Sprints de sus proyectos; Scrum Master, Product Owner y Administrador ven todos.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarRetrospectivas
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  s.id_sprint,
            s.id_proyecto,
            p.nombre                AS nombre_proyecto,
            s.nombre                AS nombre_sprint,
            s.estado                AS estado_sprint,
            s.fecha_inicio,
            s.fecha_fin,
            r.id_retro,
            r.estado                AS estado_retro,
            r.abierta_en,
            r.cerrada_en,
            (SELECT COUNT(*) FROM RetroItem i WHERE i.id_retro = r.id_retro AND i.categoria = N'positivo') AS positivos,
            (SELECT COUNT(*) FROM RetroItem i WHERE i.id_retro = r.id_retro AND i.categoria = N'mejora')   AS mejoras,
            (SELECT COUNT(*) FROM RetroItem i WHERE i.id_retro = r.id_retro AND i.categoria = N'accion')   AS ideas,
            (SELECT COUNT(*) FROM AccionMejora a WHERE a.id_retro = r.id_retro)                            AS acciones,
            (SELECT COUNT(*) FROM AccionMejora a WHERE a.id_retro = r.id_retro AND a.estado = N'Cumplida') AS acciones_cumplidas
    FROM Sprint s
    JOIN Proyecto p ON p.id_proyecto = s.id_proyecto
    OUTER APPLY (SELECT TOP (1) * FROM Retrospectiva x WHERE x.id_sprint = s.id_sprint ORDER BY x.id_retro DESC) r
    WHERE p.activo = 1
      AND s.estado IN (N'En curso', N'Cerrado')
      AND (@es_gestion = 1
           OR EXISTS (SELECT 1 FROM ProyectoMiembro pm
                      WHERE pm.id_proyecto = s.id_proyecto AND pm.id_usuario = @id_usuario))
    ORDER BY CASE WHEN r.estado = N'Abierta' THEN 0 WHEN s.estado = N'En curso' THEN 1 ELSE 2 END,
             s.fecha_fin DESC;
END
GO

-- Aportes del equipo (qué salió bien, qué mejorar, ideas de acción)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarItemsRetro
    @id_retro INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  i.id_item,
            i.id_usuario,
            ISNULL(u.nombre, N'')   AS nombre,
            i.categoria,
            i.descripcion,
            i.creado_en
    FROM RetroItem i
    LEFT JOIN Usuario u ON u.id_usuario = i.id_usuario
    WHERE i.id_retro = @id_retro
    ORDER BY i.creado_en;
END
GO

-- Acciones acordadas de una retrospectiva
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarAccionesRetro
    @id_retro INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  a.id_accion,
            a.id_retro,
            a.descripcion,
            a.id_responsable,
            ISNULL(u.nombre, N'')   AS responsable,
            a.fecha_limite,
            a.estado,
            CAST(CASE WHEN a.estado <> N'Cumplida' AND a.fecha_limite < CAST(SYSDATETIME() AS DATE) THEN 1 ELSE 0 END AS BIT) AS vencida,
            s.nombre                AS nombre_sprint
    FROM AccionMejora a
    JOIN Retrospectiva r ON r.id_retro = a.id_retro
    JOIN Sprint s        ON s.id_sprint = r.id_sprint
    LEFT JOIN Usuario u  ON u.id_usuario = a.id_responsable
    WHERE a.id_retro = @id_retro
    ORDER BY a.fecha_limite, a.id_accion;
END
GO

-- Seguimiento: acciones sin cumplir de retrospectivas ANTERIORES del mismo proyecto
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarAccionesAnterioresRetro
    @id_retro INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @id_proyecto INT, @inicio DATE;
    SELECT @id_proyecto = s.id_proyecto, @inicio = s.fecha_inicio
    FROM Retrospectiva r JOIN Sprint s ON s.id_sprint = r.id_sprint
    WHERE r.id_retro = @id_retro;

    SELECT  a.id_accion,
            a.id_retro,
            a.descripcion,
            a.id_responsable,
            ISNULL(u.nombre, N'')   AS responsable,
            a.fecha_limite,
            a.estado,
            CAST(CASE WHEN a.fecha_limite < CAST(SYSDATETIME() AS DATE) THEN 1 ELSE 0 END AS BIT) AS vencida,
            s.nombre                AS nombre_sprint
    FROM AccionMejora a
    JOIN Retrospectiva r ON r.id_retro = a.id_retro
    JOIN Sprint s        ON s.id_sprint = r.id_sprint
    LEFT JOIN Usuario u  ON u.id_usuario = a.id_responsable
    WHERE s.id_proyecto = @id_proyecto
      AND a.id_retro <> @id_retro
      AND s.fecha_inicio < @inicio
      AND a.estado <> N'Cumplida'
    ORDER BY a.fecha_limite;
END
GO

-- Resumen automático del Sprint por integrante: horas planificadas vs reales y tareas terminadas.
-- Nadie lo digita: sale de las tareas (HU-07). También sirve como lista de responsables posibles.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ResumenRetro
    @id_retro INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @id_sprint INT, @id_proyecto INT;
    SELECT @id_sprint = r.id_sprint, @id_proyecto = s.id_proyecto
    FROM Retrospectiva r JOIN Sprint s ON s.id_sprint = r.id_sprint
    WHERE r.id_retro = @id_retro;

    SELECT  u.id_usuario,
            u.nombre,
            pm.rol_proyecto,
            ISNULL(t.planificadas, 0)   AS horas_planificadas,
            ISNULL(t.reales, 0)         AS horas_reales,
            ISNULL(t.total, 0)          AS tareas,
            ISNULL(t.finalizadas, 0)    AS tareas_finalizadas,
            (SELECT COUNT(*) FROM Impedimento i
             JOIN Sprint s ON s.id_sprint = @id_sprint
             WHERE i.id_proyecto = @id_proyecto AND i.reportado_por = u.id_usuario
               AND CAST(i.fecha_reporte AS DATE) BETWEEN s.fecha_inicio AND s.fecha_fin) AS impedimentos
    FROM ProyectoMiembro pm
    JOIN Usuario u ON u.id_usuario = pm.id_usuario AND u.activo = 1
    OUTER APPLY (
        SELECT SUM(x.estimacion_horas) AS planificadas,
               SUM(x.horas_reales)     AS reales,
               COUNT(*)                AS total,
               SUM(CASE WHEN x.estado = N'Finalizado' THEN 1 ELSE 0 END) AS finalizadas
        FROM Tarea x
        JOIN HistoriaSprint hs ON hs.id_historia = x.id_historia AND hs.id_sprint = @id_sprint
        WHERE x.id_responsable = u.id_usuario
    ) t
    WHERE pm.id_proyecto = @id_proyecto
    ORDER BY CASE pm.rol_proyecto WHEN N'Scrum Master' THEN 0 WHEN N'Product Owner' THEN 1 ELSE 2 END, u.nombre;
END
GO

/* ------------------------- Scrum Master ------------------------- */

-- Abre la retrospectiva de un Sprint en curso (por cerrar) o cerrado. Una por Sprint.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AbrirRetrospectiva
    @id_sprint  INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(20), @nombre NVARCHAR(80), @id_proyecto INT, @id_retro INT;

    BEGIN TRAN;

    SELECT @estado = estado, @nombre = nombre, @id_proyecto = id_proyecto
    FROM Sprint WITH (UPDLOCK, HOLDLOCK) WHERE id_sprint = @id_sprint;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END
    IF @estado NOT IN (N'En curso', N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva es de un Sprint en curso (por cerrar) o cerrado; este todavía está planificado.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto WHERE id_proyecto = @id_proyecto AND estado = N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Retrospectiva WHERE id_sprint = @id_sprint)
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(@nombre, N' ya tiene su retrospectiva.') AS mensaje; RETURN; END

    INSERT INTO Retrospectiva (id_sprint, estado, abierta_en, cerrada_en)
    VALUES (@id_sprint, N'Abierta', SYSDATETIME(), NULL);
    SET @id_retro = SCOPE_IDENTITY();

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Retrospectiva', @id_retro, N'Abrir retrospectiva', @nombre, SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(N'Retrospectiva de ', @nombre, N' abierta: el equipo ya puede agregar sus aportes.') AS mensaje;
END
GO

-- Acción acordada: descripción, responsable (integrante del proyecto) y fecha límite
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AgregarAccionRetro
    @id_retro       INT,
    @descripcion    NVARCHAR(1000),
    @id_responsable INT,
    @fecha_limite   DATE,
    @id_usuario     INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @id_proyecto INT, @id_accion INT;
    SET @descripcion = LTRIM(RTRIM(ISNULL(@descripcion, N'')));

    BEGIN TRAN;

    SELECT @estado = r.estado, @id_proyecto = s.id_proyecto
    FROM Retrospectiva r WITH (UPDLOCK, HOLDLOCK) JOIN Sprint s ON s.id_sprint = r.id_sprint
    WHERE r.id_retro = @id_retro;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Abierta'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva está cerrada: queda en solo lectura.' AS mensaje; RETURN; END
    IF LEN(@descripcion) < 5
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Describe la acción acordada (al menos 5 caracteres).' AS mensaje; RETURN; END
    IF @id_responsable IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Cada acción tiene un responsable.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM ProyectoMiembro pm JOIN Usuario u ON u.id_usuario = pm.id_usuario
                   WHERE pm.id_proyecto = @id_proyecto AND pm.id_usuario = @id_responsable AND u.activo = 1)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El responsable debe ser un integrante activo del proyecto.' AS mensaje; RETURN; END
    IF @fecha_limite IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Cada acción tiene una fecha límite.' AS mensaje; RETURN; END
    IF @fecha_limite < CAST(SYSDATETIME() AS DATE)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La fecha límite no puede estar en el pasado.' AS mensaje; RETURN; END

    INSERT INTO AccionMejora (id_retro, descripcion, id_responsable, fecha_limite, estado)
    VALUES (@id_retro, @descripcion, @id_responsable, @fecha_limite, N'Pendiente');
    SET @id_accion = SCOPE_IDENTITY();

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Retrospectiva', @id_retro, N'Agregar acción', LEFT(@descripcion, 200), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, N'Acción acordada registrada.' AS mensaje;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_EliminarAccionRetro
    @id_accion  INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_retro INT, @estado NVARCHAR(40), @descripcion NVARCHAR(MAX);

    BEGIN TRAN;

    SELECT @id_retro = a.id_retro, @estado = r.estado, @descripcion = a.descripcion
    FROM AccionMejora a WITH (UPDLOCK, HOLDLOCK) JOIN Retrospectiva r ON r.id_retro = a.id_retro
    WHERE a.id_accion = @id_accion;

    IF @id_retro IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La acción no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Abierta'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva está cerrada: queda en solo lectura.' AS mensaje; RETURN; END

    DELETE FROM AccionMejora WHERE id_accion = @id_accion;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Retrospectiva', @id_retro, N'Eliminar acción', LEFT(@descripcion, 200), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, N'Acción eliminada.' AS mensaje;
END
GO

-- Cierra la retrospectiva: queda en solo lectura. Necesita al menos un aporte y una acción acordada.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_CerrarRetrospectiva
    @id_retro   INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @nombre NVARCHAR(80), @aportes INT, @acciones INT;

    BEGIN TRAN;

    SELECT @estado = r.estado, @nombre = s.nombre
    FROM Retrospectiva r WITH (UPDLOCK, HOLDLOCK) JOIN Sprint s ON s.id_sprint = r.id_sprint
    WHERE r.id_retro = @id_retro;

    SELECT @aportes = COUNT(*) FROM RetroItem WHERE id_retro = @id_retro;
    SELECT @acciones = COUNT(*) FROM AccionMejora WHERE id_retro = @id_retro;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Abierta'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva ya está cerrada.' AS mensaje; RETURN; END
    IF @aportes = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Todavía no hay aportes del equipo: no se puede cerrar una retrospectiva vacía.' AS mensaje; RETURN; END
    IF @acciones = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Registra al menos una acción acordada (con responsable y fecha) antes de cerrar.' AS mensaje; RETURN; END

    UPDATE Retrospectiva SET estado = N'Cerrada', cerrada_en = SYSDATETIME() WHERE id_retro = @id_retro;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Retrospectiva', @id_retro, N'Cerrar retrospectiva',
            CONCAT(@aportes, N' aportes · ', @acciones, N' acciones'), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(N'Retrospectiva de ', @nombre, N' cerrada: ', @aportes, N' aportes y ', @acciones,
                              N' acciones. Queda en solo lectura.') AS mensaje;
END
GO

/* ---------------------------- El equipo ---------------------------- */

-- Un aporte en una de las tres columnas: positivo (qué salió bien), mejora (qué mejorar), accion (idea de acción)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AgregarItemRetro
    @id_retro    INT,
    @id_usuario  INT,
    @categoria   NVARCHAR(40),
    @descripcion NVARCHAR(1000),
    @es_gestion  BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @id_proyecto INT;
    SET @descripcion = LTRIM(RTRIM(ISNULL(@descripcion, N'')));
    SET @categoria = LOWER(LTRIM(RTRIM(ISNULL(@categoria, N''))));

    BEGIN TRAN;

    SELECT @estado = r.estado, @id_proyecto = s.id_proyecto
    FROM Retrospectiva r WITH (UPDLOCK, HOLDLOCK) JOIN Sprint s ON s.id_sprint = r.id_sprint
    WHERE r.id_retro = @id_retro;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Abierta'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva está cerrada: queda en solo lectura.' AS mensaje; RETURN; END
    IF @es_gestion = 0 AND NOT EXISTS (SELECT 1 FROM ProyectoMiembro WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo los integrantes del proyecto aportan a la retrospectiva.' AS mensaje; RETURN; END
    IF @categoria NOT IN (N'positivo', N'mejora', N'accion')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Elige la columna: qué salió bien, qué mejorar o idea de acción.' AS mensaje; RETURN; END
    IF LEN(@descripcion) < 3
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Escribe tu aporte (al menos 3 caracteres).' AS mensaje; RETURN; END

    INSERT INTO RetroItem (id_retro, id_usuario, categoria, descripcion, creado_en)
    VALUES (@id_retro, @id_usuario, @categoria, @descripcion, SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, N'Aporte agregado.' AS mensaje;
END
GO

-- Quita un aporte: su autor o el Scrum Master, mientras la retrospectiva esté abierta
CREATE OR ALTER PROCEDURE Kadencia_123.sp_EliminarItemRetro
    @id_item    INT,
    @id_usuario INT,
    @es_gestor  BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @autor INT, @existe BIT = 0;

    BEGIN TRAN;

    SELECT @existe = 1, @estado = r.estado, @autor = i.id_usuario
    FROM RetroItem i WITH (UPDLOCK, HOLDLOCK) JOIN Retrospectiva r ON r.id_retro = i.id_retro
    WHERE i.id_item = @id_item;

    IF @existe = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El aporte no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Abierta'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La retrospectiva está cerrada: queda en solo lectura.' AS mensaje; RETURN; END
    IF @es_gestor = 0 AND ISNULL(@autor, 0) <> @id_usuario
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo quien escribió el aporte o el Scrum Master lo pueden quitar.' AS mensaje; RETURN; END

    DELETE FROM RetroItem WHERE id_item = @id_item;

    COMMIT;

    SELECT 1 AS exito, N'Aporte eliminado.' AS mensaje;
END
GO

-- Seguimiento de una acción: Pendiente -> En curso -> Cumplida.
-- Lo hace el responsable o el Scrum Master, también después de cerrar la retrospectiva.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ActualizarEstadoAccion
    @id_accion  INT,
    @estado     NVARCHAR(40),
    @id_usuario INT,
    @es_gestor  BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_retro INT, @responsable INT, @actual NVARCHAR(40), @descripcion NVARCHAR(MAX);
    SET @estado = LTRIM(RTRIM(ISNULL(@estado, N'')));

    BEGIN TRAN;

    SELECT @id_retro = id_retro, @responsable = id_responsable, @actual = estado, @descripcion = descripcion
    FROM AccionMejora WITH (UPDLOCK, HOLDLOCK) WHERE id_accion = @id_accion;

    IF @id_retro IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La acción no existe.' AS mensaje; RETURN; END
    IF @estado NOT IN (N'Pendiente', N'En curso', N'Cumplida')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Estado inválido: Pendiente, En curso o Cumplida.' AS mensaje; RETURN; END
    IF @es_gestor = 0 AND ISNULL(@responsable, 0) <> @id_usuario
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo el responsable de la acción o el Scrum Master actualizan su estado.' AS mensaje; RETURN; END
    IF @estado = @actual
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'La acción ya está "', @estado, N'".') AS mensaje; RETURN; END

    UPDATE AccionMejora SET estado = @estado WHERE id_accion = @id_accion;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Retrospectiva', @id_retro, N'Seguimiento de acción',
            CONCAT(LEFT(@descripcion, 150), N': ', @actual, N' -> ', @estado), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(N'Acción marcada como "', @estado, N'".') AS mensaje;
END
GO

/* ---------------------------- Prueba rápida ----------------------------
   EXEC Kadencia_123.sp_ListarRetrospectivas @id_usuario = 1, @es_gestion = 1;
   EXEC Kadencia_123.sp_AbrirRetrospectiva @id_sprint = 1, @id_usuario = 1;
   EXEC Kadencia_123.sp_AgregarItemRetro @id_retro = 1, @id_usuario = 1, @categoria = N'positivo', @descripcion = N'Las dailies se hicieron a tiempo', @es_gestion = 1;
   EXEC Kadencia_123.sp_ResumenRetro @id_retro = 1;
   ---------------------------------------------------------------------- */
