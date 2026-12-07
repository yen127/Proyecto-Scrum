/* =====================================================================
   HU-08 · Tablero SCRUM/Kanban
   Procedimientos almacenados sobre la tabla Tarea (la misma de la HU-07).
   No se crea ni se modifica ninguna tabla.

   Criterios:
     - Las columnas son Pendiente, En progreso, En revisión y Finalizado (ck_tarea_estado).
     - Mover una tarjeta actualiza el estado de la tarea en la base de datos.
     - Un miembro solo mueve sus propias tareas; el Scrum Master puede mover todas.
     - El conteo por columna se actualiza al mover.
     - Límite WIP: máximo 3 tareas "En progreso" por persona.

   Todos los procedimientos responden SELECT exito, mensaje (igual que las otras HU).
   ===================================================================== */

USE tiusr31pl_Kadencia;
GO

-- Sprints con tablero. El equipo solo ve los Sprints de sus proyectos;
-- Scrum Master, Product Owner y Administrador ven todos.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarSprintsTablero
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  s.id_sprint,
            s.id_proyecto,
            p.nombre AS nombre_proyecto,
            s.nombre,
            s.estado,
            s.fecha_inicio,
            s.fecha_fin
    FROM Sprint s
    JOIN Proyecto p ON p.id_proyecto = s.id_proyecto
    WHERE p.activo = 1
      AND (@es_gestion = 1
           OR EXISTS (SELECT 1 FROM ProyectoMiembro pm
                      WHERE pm.id_proyecto = s.id_proyecto AND pm.id_usuario = @id_usuario))
    ORDER BY CASE s.estado WHEN N'En curso' THEN 0 WHEN N'Planificado' THEN 1 ELSE 2 END,
             s.fecha_inicio DESC;
END
GO

-- Tarjetas del tablero: todas las tareas de las historias del Sprint
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarTableroSprint
    @id_sprint INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  t.id_tarea,
            t.codigo,
            t.titulo,
            t.id_historia,
            h.codigo                                        AS codigo_historia,
            h.quiero                                        AS titulo_historia,
            h.orden_backlog,
            t.id_responsable,
            ISNULL(u.nombre, N'')                           AS responsable,
            t.estado,
            t.estimacion_horas,
            t.horas_reales,
            ISNULL(t.horas_restantes, t.estimacion_horas)   AS horas_restantes,
            t.fecha_entrega,
            CASE
                WHEN t.estado = N'Finalizado'        THEN N'Entregada'
                WHEN t.fecha_entrega IS NULL         THEN N'Sin fecha'
                WHEN t.fecha_entrega < SYSDATETIME() THEN N'Vencida'
                WHEN DATEDIFF(HOUR, SYSDATETIME(), t.fecha_entrega) <= t.preaviso_horas THEN N'Por vencer'
                ELSE N'A tiempo'
            END                                             AS situacion_entrega,
            CAST(CASE WHEN EXISTS (SELECT 1 FROM Impedimento i
                                   WHERE i.id_tarea = t.id_tarea AND i.solucion_aprobada = 0)
                      THEN 1 ELSE 0 END AS BIT)             AS bloqueada
    FROM Tarea t
    JOIN Historia h        ON h.id_historia = t.id_historia
    JOIN HistoriaSprint hs ON hs.id_historia = t.id_historia AND hs.id_sprint = @id_sprint
    LEFT JOIN Usuario u    ON u.id_usuario = t.id_responsable
    ORDER BY h.orden_backlog, t.id_tarea;
END
GO

-- Mueve una tarjeta a otra columna (cambia el estado de la tarea)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_MoverTareaTablero
    @id_tarea   INT,
    @estado     NVARCHAR(20),
    @id_usuario INT,
    @es_gestor  BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_historia INT, @codigo NVARCHAR(10), @estado_actual NVARCHAR(20), @responsable INT;
    DECLARE @estado_sprint NVARCHAR(20), @wip INT, @limite_wip INT = 3;

    SET @estado = LTRIM(RTRIM(ISNULL(@estado, N'')));

    BEGIN TRAN;

    SELECT @id_historia = t.id_historia, @codigo = t.codigo, @estado_actual = t.estado, @responsable = t.id_responsable
    FROM Tarea t WITH (UPDLOCK, HOLDLOCK)
    WHERE t.id_tarea = @id_tarea;

    SELECT TOP (1) @estado_sprint = s.estado
    FROM HistoriaSprint hs JOIN Sprint s ON s.id_sprint = hs.id_sprint
    WHERE hs.id_historia = @id_historia
    ORDER BY CASE s.estado WHEN N'En curso' THEN 0 WHEN N'Planificado' THEN 1 ELSE 2 END;

    IF @id_historia IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La tarea no existe.' AS mensaje; RETURN; END
    IF @estado NOT IN (N'Pendiente', N'En progreso', N'En revisión', N'Finalizado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Columna inválida: usa Pendiente, En progreso, En revisión o Finalizado.' AS mensaje; RETURN; END
    IF ISNULL(@estado_sprint, N'') <> N'En curso'
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'El Sprint está "', ISNULL(@estado_sprint, N'sin Sprint'), N'": el tablero solo se mueve con el Sprint en curso.') AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto p JOIN Historia h ON h.id_proyecto = p.id_proyecto
               WHERE h.id_historia = @id_historia AND p.estado = N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END
    IF @es_gestor = 0 AND (@responsable IS NULL OR @responsable <> @id_usuario)
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(@codigo, N' no es tuya: solo el responsable o el Scrum Master la mueven.') AS mensaje; RETURN; END
    IF @estado = @estado_actual
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(@codigo, N' ya está en "', @estado, N'".') AS mensaje; RETURN; END

    -- Límite WIP: el responsable no puede tener más de 3 tareas "En progreso"
    IF @estado = N'En progreso' AND @responsable IS NOT NULL
    BEGIN
        SELECT @wip = COUNT(DISTINCT t.id_tarea) FROM Tarea t
        JOIN HistoriaSprint hs ON hs.id_historia = t.id_historia
        JOIN Sprint s ON s.id_sprint = hs.id_sprint AND s.estado = N'En curso'
        WHERE t.id_responsable = @responsable AND t.estado = N'En progreso' AND t.id_tarea <> @id_tarea;
        IF @wip >= @limite_wip
            BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'Límite WIP: el responsable ya tiene ', @wip, N' tareas "En progreso" (máximo ', @limite_wip, N'). Termina una antes de empezar otra.') AS mensaje; RETURN; END
    END

    IF @estado = N'Finalizado'
       AND EXISTS (SELECT 1 FROM Impedimento i WHERE i.id_tarea = @id_tarea AND i.solucion_aprobada = 0)
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(@codigo, N' tiene un impedimento sin resolver: no se puede finalizar.') AS mensaje; RETURN; END

    UPDATE Tarea
    SET estado = @estado,
        horas_restantes = CASE WHEN @estado = N'Finalizado' THEN 0 ELSE horas_restantes END,
        fecha_entrega_real = CASE WHEN @estado = N'Finalizado' THEN SYSDATETIME() ELSE NULL END
    WHERE id_tarea = @id_tarea;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Tarea', @id_tarea, N'Mover en tablero',
            CONCAT(@codigo, N': ', @estado_actual, N' -> ', @estado), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(@codigo, N' pasó de "', @estado_actual, N'" a "', @estado, N'".') AS mensaje;
END
GO

/* ---------------------------- Prueba rápida ----------------------------
   EXEC Kadencia_123.sp_ListarSprintsTablero @id_usuario = 1, @es_gestion = 1;
   EXEC Kadencia_123.sp_ListarTableroSprint @id_sprint = 1;
   EXEC Kadencia_123.sp_MoverTareaTablero @id_tarea = 1, @estado = N'En progreso', @id_usuario = 1, @es_gestor = 1;
   ---------------------------------------------------------------------- */
