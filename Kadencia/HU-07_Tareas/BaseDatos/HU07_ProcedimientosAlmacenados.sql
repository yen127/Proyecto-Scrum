
USE tiusr31pl_Kadencia;
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarSprintsTarea
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  s.id_sprint,
            s.id_proyecto,
            p.nombre       AS nombre_proyecto,
            s.nombre,
            s.estado,
            s.fecha_inicio,
            s.fecha_fin
    FROM Sprint s
    JOIN Proyecto p ON p.id_proyecto = s.id_proyecto
    WHERE p.activo = 1
    ORDER BY CASE s.estado WHEN N'En curso' THEN 0 WHEN N'Planificado' THEN 1 ELSE 2 END,
             s.fecha_inicio DESC;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarTareasSprint
    @id_sprint      INT,
    @id_responsable INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  t.id_tarea,
            t.codigo,
            t.titulo,
            t.id_historia,
            h.codigo                                        AS codigo_historia,
            CONCAT(N'Como ', h.como_rol, N', quiero ', h.quiero, N', para ', h.para_beneficio) AS descripcion_historia,
            t.id_responsable,
            ISNULL(u.nombre, N'')                           AS responsable,
            t.estado,
            t.estimacion_horas,
            t.horas_reales,
            ISNULL(t.horas_restantes, t.estimacion_horas)   AS horas_restantes,
            t.fecha_entrega,
            t.fecha_entrega_real,
            t.preaviso_horas,
            CASE
                WHEN t.estado = N'Finalizado' AND t.fecha_entrega IS NOT NULL AND t.fecha_entrega_real IS NOT NULL
                     AND t.fecha_entrega_real > t.fecha_entrega THEN N'Entregada tarde'
                WHEN t.estado = N'Finalizado'                   THEN N'Entregada'
                WHEN t.fecha_entrega IS NULL                    THEN N'Sin fecha'
                WHEN t.fecha_entrega < SYSDATETIME()            THEN N'Vencida'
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
    WHERE @id_responsable IS NULL OR t.id_responsable = @id_responsable
    ORDER BY h.orden_backlog, t.id_tarea;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarHistoriasSprintTarea
    @id_sprint INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  h.id_historia,
            h.codigo,
            CONCAT(N'Como ', h.como_rol, N', quiero ', h.quiero, N', para ', h.para_beneficio) AS descripcion,
            h.estado
    FROM HistoriaSprint hs
    JOIN Historia h ON h.id_historia = hs.id_historia
    WHERE hs.id_sprint = @id_sprint AND h.activo = 1
    ORDER BY h.orden_backlog, h.codigo;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarResponsablesSprint
    @id_sprint INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  u.id_usuario,
            u.nombre,
            pm.rol_proyecto AS rol
    FROM Sprint s
    JOIN ProyectoMiembro pm ON pm.id_proyecto = s.id_proyecto
    JOIN Usuario u          ON u.id_usuario = pm.id_usuario
    WHERE s.id_sprint = @id_sprint AND u.activo = 1
    ORDER BY u.nombre;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarHistorialTareasSprint
    @id_sprint INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT TOP 20
            hc.id_cambio,
            t.codigo,
            ISNULL(u.nombre, N'(sistema)') AS usuario,
            hc.accion,
            ISNULL(hc.detalle, N'')        AS detalle,
            hc.ocurrido_en
    FROM HistorialCambio hc
    JOIN Tarea t           ON t.id_tarea = hc.id_entidad
    JOIN HistoriaSprint hs ON hs.id_historia = t.id_historia AND hs.id_sprint = @id_sprint
    LEFT JOIN Usuario u    ON u.id_usuario = hc.id_usuario
    WHERE hc.entidad = N'Tarea'
    ORDER BY hc.ocurrido_en DESC, hc.id_cambio DESC;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_CrearTarea
    @id_sprint        INT,
    @id_historia      INT,
    @titulo           NVARCHAR(200),
    @id_responsable   INT,
    @estimacion_horas INT,
    @estado           NVARCHAR(20) = N'Pendiente',
    @fecha_entrega    DATETIME2(0) = NULL,
    @preaviso_horas   INT = 24,
    @id_usuario       INT,
    @es_gestor        BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_proyecto INT, @estado_sprint NVARCHAR(20), @nombre_sprint NVARCHAR(80);
    DECLARE @activa BIT, @n INT, @codigo NVARCHAR(10), @id_tarea INT;

    SET @titulo = LTRIM(RTRIM(ISNULL(@titulo, N'')));

    BEGIN TRAN;

    SELECT @id_proyecto = id_proyecto, @estado_sprint = estado, @nombre_sprint = nombre
    FROM Sprint WITH (UPDLOCK, HOLDLOCK)
    WHERE id_sprint = @id_sprint;

    IF @id_proyecto IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END
    IF @estado_sprint = N'Cerrado'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint está cerrado: no se le pueden crear tareas.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto WHERE id_proyecto = @id_proyecto AND estado = N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END

    SELECT @activa = h.activo
    FROM HistoriaSprint hs JOIN Historia h ON h.id_historia = hs.id_historia
    WHERE hs.id_sprint = @id_sprint AND hs.id_historia = @id_historia;

    IF @activa IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La tarea debe pertenecer a una historia incluida en el Sprint.' AS mensaje; RETURN; END
    IF @activa = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia está inactiva.' AS mensaje; RETURN; END
    IF LEN(@titulo) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El título de la tarea es obligatorio.' AS mensaje; RETURN; END
    IF @id_responsable IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El responsable es obligatorio.' AS mensaje; RETURN; END
    IF @es_gestor = 0 AND @id_responsable <> @id_usuario
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Como integrante del equipo solo puedes crear tareas asignadas a ti.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM ProyectoMiembro pm JOIN Usuario u ON u.id_usuario = pm.id_usuario
                   WHERE pm.id_proyecto = @id_proyecto AND pm.id_usuario = @id_responsable AND u.activo = 1)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El responsable debe ser un integrante activo del proyecto.' AS mensaje; RETURN; END
    IF @estimacion_horas IS NULL OR @estimacion_horas < 1 OR @estimacion_horas > 16
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La estimación debe estar entre 1 y 16 horas. Si es más grande, divide la tarea.' AS mensaje; RETURN; END
    IF @estado NOT IN (N'Pendiente', N'En progreso')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Una tarea nueva solo puede iniciar "Pendiente" o "En progreso".' AS mensaje; RETURN; END
    IF @fecha_entrega IS NOT NULL AND CAST(@fecha_entrega AS DATE) < CAST(SYSDATETIME() AS DATE)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La fecha de entrega no puede estar en el pasado.' AS mensaje; RETURN; END
    IF @preaviso_horas IS NULL OR @preaviso_horas < 0 OR @preaviso_horas > 168
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El preaviso debe estar entre 0 y 168 horas.' AS mensaje; RETURN; END

    -- Código consecutivo por proyecto: T-01, T-02, ...
    SELECT @n = ISNULL(MAX(TRY_CAST(SUBSTRING(t.codigo, 3, 10) AS INT)), 0) + 1
    FROM Tarea t JOIN Historia h ON h.id_historia = t.id_historia
    WHERE h.id_proyecto = @id_proyecto AND t.codigo LIKE N'T-%';

    SET @codigo = N'T-' + CASE WHEN @n < 10 THEN N'0' ELSE N'' END + CAST(@n AS NVARCHAR(10));

    INSERT INTO Tarea (id_historia, codigo, titulo, id_responsable, estimacion_horas, horas_reales, horas_restantes,
                       estado, fecha_entrega, fecha_entrega_real, preaviso_horas, creado_en)
    VALUES (@id_historia, @codigo, @titulo, @id_responsable, @estimacion_horas, 0, @estimacion_horas,
            @estado, @fecha_entrega, NULL, @preaviso_horas, SYSDATETIME());

    SET @id_tarea = SCOPE_IDENTITY();

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Tarea', @id_tarea, N'Crear tarea',
            CONCAT(@codigo, N' "', @titulo, N'" creada en el ', @nombre_sprint, N' | ', @estimacion_horas, N' h | estado ', @estado),
            SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(@codigo, N' creada (', @estimacion_horas, N' h).') AS mensaje;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_EditarTarea
    @id_tarea         INT,
    @titulo           NVARCHAR(200),
    @id_responsable   INT,
    @estimacion_horas INT,
    @fecha_entrega    DATETIME2(0) = NULL,
    @preaviso_horas   INT = 24,
    @id_usuario       INT,
    @es_gestor        BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_historia INT, @id_proyecto INT, @codigo NVARCHAR(10), @estado NVARCHAR(20);
    DECLARE @responsable_actual INT, @entrega_actual DATETIME2(0);

    SET @titulo = LTRIM(RTRIM(ISNULL(@titulo, N'')));

    BEGIN TRAN;

    SELECT @id_historia = t.id_historia, @codigo = t.codigo, @estado = t.estado,
           @responsable_actual = t.id_responsable, @entrega_actual = t.fecha_entrega
    FROM Tarea t WITH (UPDLOCK, HOLDLOCK)
    WHERE t.id_tarea = @id_tarea;

    IF @id_historia IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La tarea no existe.' AS mensaje; RETURN; END

    SELECT @id_proyecto = id_proyecto FROM Historia WHERE id_historia = @id_historia;

    IF NOT EXISTS (SELECT 1 FROM HistoriaSprint hs JOIN Sprint s ON s.id_sprint = hs.id_sprint
                   WHERE hs.id_historia = @id_historia AND s.estado <> N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La tarea pertenece a un Sprint cerrado y no se puede modificar.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto p JOIN Historia h ON h.id_proyecto = p.id_proyecto
               WHERE h.id_historia = @id_historia AND p.estado = N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END
    IF @estado = N'Finalizado'
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' está finalizada. Si necesitas reabrirla, cambia primero su estado.' AS mensaje; RETURN; END
    IF @es_gestor = 0 AND (@responsable_actual IS NULL OR @responsable_actual <> @id_usuario)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo el responsable de la tarea o el Scrum Master pueden editarla.' AS mensaje; RETURN; END
    IF LEN(@titulo) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El título de la tarea es obligatorio.' AS mensaje; RETURN; END
    IF @id_responsable IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El responsable es obligatorio.' AS mensaje; RETURN; END
    IF @es_gestor = 0 AND @id_responsable <> @id_usuario
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Como integrante del equipo no puedes reasignar la tarea a otra persona.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM ProyectoMiembro pm JOIN Usuario u ON u.id_usuario = pm.id_usuario
                   WHERE pm.id_proyecto = @id_proyecto AND pm.id_usuario = @id_responsable AND u.activo = 1)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El responsable debe ser un integrante activo del proyecto.' AS mensaje; RETURN; END
    IF @estimacion_horas IS NULL OR @estimacion_horas < 1 OR @estimacion_horas > 16
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La estimación debe estar entre 1 y 16 horas. Si es más grande, divide la tarea.' AS mensaje; RETURN; END
    IF @fecha_entrega IS NOT NULL AND (@entrega_actual IS NULL OR @fecha_entrega <> @entrega_actual)
       AND CAST(@fecha_entrega AS DATE) < CAST(SYSDATETIME() AS DATE)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La fecha de entrega no puede estar en el pasado.' AS mensaje; RETURN; END
    IF @preaviso_horas IS NULL OR @preaviso_horas < 0 OR @preaviso_horas > 168
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El preaviso debe estar entre 0 y 168 horas.' AS mensaje; RETURN; END

    UPDATE Tarea
    SET titulo = @titulo,
        id_responsable = @id_responsable,
        estimacion_horas = @estimacion_horas,
        horas_restantes = CASE WHEN estado = N'Pendiente' THEN @estimacion_horas ELSE horas_restantes END,
        fecha_entrega = @fecha_entrega,
        preaviso_horas = @preaviso_horas
    WHERE id_tarea = @id_tarea;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Tarea', @id_tarea, N'Editar tarea',
            CONCAT(@codigo, N' "', @titulo, N'" | ', @estimacion_horas, N' h | responsable id ', @id_responsable),
            SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, @codigo + N' actualizada.' AS mensaje;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ActualizarAvanceTarea
    @id_tarea        INT,
    @estado          NVARCHAR(20),
    @horas_restantes DECIMAL(5,1),
    @horas_reales    DECIMAL(5,1),
    @evidencia       NVARCHAR(500) = NULL,
    @comentario      NVARCHAR(500) = NULL,
    @id_usuario      INT,
    @es_gestor       BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_historia INT, @codigo NVARCHAR(10), @estado_actual NVARCHAR(20);
    DECLARE @responsable_actual INT, @reales_actuales DECIMAL(5,1);

    SET @evidencia  = NULLIF(LTRIM(RTRIM(ISNULL(@evidencia, N''))), N'');
    SET @comentario = NULLIF(LTRIM(RTRIM(ISNULL(@comentario, N''))), N'');

    BEGIN TRAN;

    SELECT @id_historia = t.id_historia, @codigo = t.codigo, @estado_actual = t.estado,
           @responsable_actual = t.id_responsable, @reales_actuales = t.horas_reales
    FROM Tarea t WITH (UPDLOCK, HOLDLOCK)
    WHERE t.id_tarea = @id_tarea;

    IF @id_historia IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La tarea no existe.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM HistoriaSprint hs JOIN Sprint s ON s.id_sprint = hs.id_sprint
                   WHERE hs.id_historia = @id_historia AND s.estado <> N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La tarea pertenece a un Sprint cerrado y no se puede modificar.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto p JOIN Historia h ON h.id_proyecto = p.id_proyecto
               WHERE h.id_historia = @id_historia AND p.estado = N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END
    IF @es_gestor = 0 AND (@responsable_actual IS NULL OR @responsable_actual <> @id_usuario)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo el responsable de la tarea o el Scrum Master pueden actualizar su avance.' AS mensaje; RETURN; END
    IF @estado NOT IN (N'Pendiente', N'En progreso', N'En revisión', N'Finalizado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Estado inválido.' AS mensaje; RETURN; END
    IF @horas_restantes IS NULL OR @horas_restantes < 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Las horas restantes no pueden ser negativas.' AS mensaje; RETURN; END
    IF @horas_reales IS NULL OR @horas_reales < 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Las horas reales no pueden ser negativas.' AS mensaje; RETURN; END
    IF @horas_restantes > 999 OR @horas_reales > 999
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Las horas no pueden superar 999.' AS mensaje; RETURN; END
    IF @horas_reales < @reales_actuales
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'Las horas reales son acumuladas: ya hay ', @reales_actuales, N' h registradas y no pueden bajar.') AS mensaje; RETURN; END
    IF @estado = N'Finalizado'
       AND EXISTS (SELECT 1 FROM Impedimento i WHERE i.id_tarea = @id_tarea AND i.solucion_aprobada = 0)
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' tiene un impedimento sin resolver: no se puede finalizar.' AS mensaje; RETURN; END

    IF @estado = N'Finalizado' SET @horas_restantes = 0;

    UPDATE Tarea
    SET estado = @estado,
        horas_restantes = @horas_restantes,
        horas_reales = @horas_reales,
        fecha_entrega_real = CASE WHEN @estado = N'Finalizado' THEN SYSDATETIME() ELSE NULL END
    WHERE id_tarea = @id_tarea;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Tarea', @id_tarea, N'Actualizar tarea',
            CONCAT(@codigo, N': ', @estado_actual, N' → ', @estado,
                   N' | restantes ', @horas_restantes, N' h | reales ', @horas_reales, N' h',
                   CASE WHEN @evidencia  IS NULL THEN N'' ELSE CONCAT(N' | evidencia: ', @evidencia) END,
                   CASE WHEN @comentario IS NULL THEN N'' ELSE CONCAT(N' | comentario: ', @comentario) END),
            SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito,
           CASE WHEN @estado = @estado_actual THEN @codigo + N': avance guardado.'
                ELSE CONCAT(@codigo, N' pasó a "', @estado, N'".') END AS mensaje;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_EliminarTarea
    @id_tarea   INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_historia INT, @codigo NVARCHAR(10), @titulo NVARCHAR(200), @reales DECIMAL(5,1);

    BEGIN TRAN;

    SELECT @id_historia = id_historia, @codigo = codigo, @titulo = titulo, @reales = horas_reales
    FROM Tarea WITH (UPDLOCK, HOLDLOCK)
    WHERE id_tarea = @id_tarea;

    IF @id_historia IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La tarea no existe.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM HistoriaSprint hs JOIN Sprint s ON s.id_sprint = hs.id_sprint
                   WHERE hs.id_historia = @id_historia AND s.estado <> N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La tarea pertenece a un Sprint cerrado y no se puede eliminar.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto p JOIN Historia h ON h.id_proyecto = p.id_proyecto
               WHERE h.id_historia = @id_historia AND p.estado = N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END
    IF @reales > 0
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' ya tiene horas registradas: no se elimina, para conservar el historial.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Impedimento WHERE id_tarea = @id_tarea)
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' tiene impedimentos registrados: no se puede eliminar.' AS mensaje; RETURN; END

    DELETE FROM Tarea WHERE id_tarea = @id_tarea;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Tarea', @id_tarea, N'Eliminar tarea', CONCAT(@codigo, N' "', @titulo, N'" eliminada'), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, @codigo + N' eliminada.' AS mensaje;
END
GO
