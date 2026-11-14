
USE tiusr31pl_Kadencia;
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarProyectosSprint
AS
BEGIN
    SET NOCOUNT ON;
    SELECT id_proyecto, codigo, nombre, estado
    FROM Proyecto
    WHERE activo = 1
    ORDER BY nombre;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarSprintsGestion
    @id_proyecto INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @hoy DATE = CAST(SYSDATETIME() AS DATE);

    SELECT  s.id_sprint,
            s.id_proyecto,
            p.nombre                                        AS nombre_proyecto,
            s.numero,
            s.nombre,
            s.objetivo,
            s.fecha_inicio,
            s.fecha_fin,
            s.capacidad_puntos                              AS capacidad,
            s.estado,
            CAST(CASE WHEN c.ocurrido_en IS NULL THEN 0 ELSE 1 END AS BIT) AS compromiso_confirmado,
            ISNULL(t.puntos, 0)                             AS puntos_comprometidos,
            ISNULL(t.historias, 0)                          AS cantidad_historias,
            ISNULL(t.terminadas, 0)                         AS historias_terminadas,
            ISNULL(k.tareas, 0)                             AS cantidad_tareas,
            ISNULL(k.horas, 0)                              AS horas_estimadas,
            DATEDIFF(DAY, s.fecha_inicio, s.fecha_fin) + 1  AS dias_totales,
            CASE WHEN @hoy < s.fecha_inicio THEN 0
                 WHEN @hoy > s.fecha_fin    THEN DATEDIFF(DAY, s.fecha_inicio, s.fecha_fin) + 1
                 ELSE DATEDIFF(DAY, s.fecha_inicio, @hoy) + 1 END AS dias_transcurridos
    FROM Sprint s
    JOIN Proyecto p ON p.id_proyecto = s.id_proyecto
    OUTER APPLY (SELECT SUM(hs.puntos_comprometidos) AS puntos,
                        COUNT(*) AS historias,
                        SUM(CASE WHEN h.estado = N'Terminada' THEN 1 ELSE 0 END) AS terminadas
                 FROM HistoriaSprint hs
                 JOIN Historia h ON h.id_historia = hs.id_historia
                 WHERE hs.id_sprint = s.id_sprint) t
    OUTER APPLY (SELECT COUNT(*) AS tareas, SUM(ta.estimacion_horas) AS horas
                 FROM Tarea ta
                 JOIN HistoriaSprint hs2 ON hs2.id_historia = ta.id_historia
                 WHERE hs2.id_sprint = s.id_sprint) k
    OUTER APPLY (SELECT TOP 1 hc.ocurrido_en
                 FROM HistorialCambio hc
                 WHERE hc.entidad = N'Sprint' AND hc.id_entidad = s.id_sprint
                   AND hc.accion = N'Confirmar compromiso'
                 ORDER BY hc.ocurrido_en DESC) c
    WHERE @id_proyecto IS NULL OR s.id_proyecto = @id_proyecto
    ORDER BY s.fecha_inicio DESC, s.numero DESC;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_CrearSprint
    @id_proyecto  INT,
    @nombre       NVARCHAR(80),
    @objetivo     NVARCHAR(MAX),
    @fecha_inicio DATE,
    @fecha_fin    DATE,
    @capacidad    INT,
    @id_usuario   INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado_proyecto NVARCHAR(20), @codigo_proyecto NVARCHAR(20);
    DECLARE @numero INT, @id_sprint INT;

    SET @nombre   = LTRIM(RTRIM(ISNULL(@nombre, N'')));
    SET @objetivo = LTRIM(RTRIM(ISNULL(@objetivo, N'')));

    BEGIN TRAN;

    -- UPDLOCK: si dos personas crean a la vez, el número de Sprint no se repite
    SELECT @estado_proyecto = estado, @codigo_proyecto = codigo
    FROM Proyecto WITH (UPDLOCK, HOLDLOCK)
    WHERE id_proyecto = @id_proyecto AND activo = 1;

    IF @codigo_proyecto IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto no existe.' AS mensaje; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo_proyecto + N' está cerrado: no se le pueden crear Sprints.' AS mensaje; RETURN; END
    IF LEN(@objetivo) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El objetivo del Sprint es obligatorio.' AS mensaje; RETURN; END
    IF @fecha_inicio IS NULL OR @fecha_fin IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La fecha de inicio y la fecha de fin son obligatorias.' AS mensaje; RETURN; END
    IF @fecha_fin <= @fecha_inicio
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La fecha de fin debe ser posterior a la fecha de inicio.' AS mensaje; RETURN; END
    IF @capacidad IS NULL OR @capacidad <= 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La capacidad debe ser mayor que 0 puntos.' AS mensaje; RETURN; END

    SELECT @numero = ISNULL(MAX(numero), 0) + 1 FROM Sprint WHERE id_proyecto = @id_proyecto;

    IF LEN(@nombre) = 0
        SET @nombre = CONCAT(N'Sprint ', @numero);

    IF EXISTS (SELECT 1 FROM Sprint WHERE id_proyecto = @id_proyecto AND nombre = @nombre)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Ya existe un Sprint con el nombre "' + @nombre + N'" en este proyecto.' AS mensaje; RETURN; END

    INSERT INTO Sprint (id_proyecto, numero, nombre, objetivo, fecha_inicio, fecha_fin, capacidad_puntos, estado)
    VALUES (@id_proyecto, @numero, @nombre, @objetivo, @fecha_inicio, @fecha_fin, @capacidad, N'Planificado');

    SET @id_sprint = SCOPE_IDENTITY();

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Sprint', @id_sprint, N'Crear Sprint',
            CONCAT(@nombre, N' creado en ', @codigo_proyecto, N' | ',
                   CONVERT(NVARCHAR(10), @fecha_inicio, 103), N' - ', CONVERT(NVARCHAR(10), @fecha_fin, 103),
                   N' | capacidad ', @capacidad, N' pts'),
            SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(@nombre, N' creado (Planificado). Ya puedes planificarlo en la HU-06.') AS mensaje;
END
GO

CREATE OR ALTER PROCEDURE Kadencia_123.sp_EditarSprint
    @id_sprint    INT,
    @nombre       NVARCHAR(80),
    @objetivo     NVARCHAR(MAX),
    @fecha_inicio DATE,
    @fecha_fin    DATE,
    @capacidad    INT,
    @id_usuario   INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_proyecto INT, @estado NVARCHAR(20), @nombre_actual NVARCHAR(80), @inicio_actual DATE;
    DECLARE @puntos INT;

    SET @nombre   = LTRIM(RTRIM(ISNULL(@nombre, N'')));
    SET @objetivo = LTRIM(RTRIM(ISNULL(@objetivo, N'')));

    BEGIN TRAN;

    SELECT @id_proyecto = id_proyecto, @estado = estado, @nombre_actual = nombre, @inicio_actual = fecha_inicio
    FROM Sprint WITH (UPDLOCK, HOLDLOCK)
    WHERE id_sprint = @id_sprint;

    IF @id_proyecto IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END
    IF @estado = N'Cerrado'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Un Sprint cerrado no se puede modificar.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto WHERE id_proyecto = @id_proyecto AND estado = N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END
    IF LEN(@nombre) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El nombre del Sprint es obligatorio.' AS mensaje; RETURN; END
    IF LEN(@objetivo) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El objetivo del Sprint es obligatorio.' AS mensaje; RETURN; END
    IF @fecha_inicio IS NULL OR @fecha_fin IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La fecha de inicio y la fecha de fin son obligatorias.' AS mensaje; RETURN; END
    IF @fecha_fin <= @fecha_inicio
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La fecha de fin debe ser posterior a la fecha de inicio.' AS mensaje; RETURN; END
    IF @estado = N'En curso' AND @fecha_inicio <> @inicio_actual
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La fecha de inicio de un Sprint en curso no se puede cambiar.' AS mensaje; RETURN; END
    IF @capacidad IS NULL OR @capacidad <= 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La capacidad debe ser mayor que 0 puntos.' AS mensaje; RETURN; END

    SELECT @puntos = ISNULL(SUM(puntos_comprometidos), 0) FROM HistoriaSprint WHERE id_sprint = @id_sprint;
    IF @capacidad < @puntos
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'La capacidad no puede ser menor que los ', @puntos, N' puntos ya comprometidos.') AS mensaje; RETURN; END

    IF EXISTS (SELECT 1 FROM Sprint WHERE id_proyecto = @id_proyecto AND nombre = @nombre AND id_sprint <> @id_sprint)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Ya existe un Sprint con el nombre "' + @nombre + N'" en este proyecto.' AS mensaje; RETURN; END

    UPDATE Sprint
    SET nombre = @nombre, objetivo = @objetivo, fecha_inicio = @fecha_inicio,
        fecha_fin = @fecha_fin, capacidad_puntos = @capacidad
    WHERE id_sprint = @id_sprint;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Sprint', @id_sprint, N'Editar Sprint',
            CONCAT(@nombre, N' | ', CONVERT(NVARCHAR(10), @fecha_inicio, 103), N' - ',
                   CONVERT(NVARCHAR(10), @fecha_fin, 103), N' | capacidad ', @capacidad, N' pts'),
            SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(@nombre, N' actualizado.') AS mensaje;
END
GO


CREATE OR ALTER PROCEDURE Kadencia_123.sp_IniciarSprint
    @id_sprint  INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_proyecto INT, @estado NVARCHAR(20), @nombre NVARCHAR(80);
    DECLARE @estado_proyecto NVARCHAR(20), @otro NVARCHAR(80);

    BEGIN TRAN;

    SELECT @id_proyecto = id_proyecto, @estado = estado, @nombre = nombre
    FROM Sprint WITH (UPDLOCK, HOLDLOCK)
    WHERE id_sprint = @id_sprint;

    IF @id_proyecto IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END

    SELECT @estado_proyecto = estado FROM Proyecto WHERE id_proyecto = @id_proyecto;

    IF @estado <> N'Planificado'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo se inicia un Sprint que está "Planificado" (este está "' + @estado + N'").' AS mensaje; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: no se puede iniciar el Sprint.' AS mensaje; RETURN; END

    SELECT TOP 1 @otro = nombre FROM Sprint WHERE id_proyecto = @id_proyecto AND estado = N'En curso';
    IF @otro IS NOT NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo puede haber un Sprint en curso por proyecto: cierra primero el "' + @otro + N'".' AS mensaje; RETURN; END

    IF NOT EXISTS (SELECT 1 FROM HistorialCambio
                   WHERE entidad = N'Sprint' AND id_entidad = @id_sprint AND accion = N'Confirmar compromiso')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Antes de iniciar el Sprint, el equipo debe confirmar el compromiso en la planificación (HU-06).' AS mensaje; RETURN; END

    UPDATE Sprint SET estado = N'En curso' WHERE id_sprint = @id_sprint;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Sprint', @id_sprint, N'Iniciar Sprint', CONCAT(@nombre, N' pasó a "En curso"'), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(@nombre, N' iniciado: ahora está "En curso".') AS mensaje;
END
GO


CREATE OR ALTER PROCEDURE Kadencia_123.sp_CerrarSprint
    @id_sprint  INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(20), @nombre NVARCHAR(80);
    DECLARE @terminadas INT, @devueltas INT;

    BEGIN TRAN;

    SELECT @estado = estado, @nombre = nombre
    FROM Sprint WITH (UPDLOCK, HOLDLOCK)
    WHERE id_sprint = @id_sprint;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END
    IF @estado <> N'En curso'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo se cierra un Sprint que está "En curso" (este está "' + @estado + N'").' AS mensaje; RETURN; END

    SELECT @terminadas = COUNT(*)
    FROM HistoriaSprint hs JOIN Historia h ON h.id_historia = hs.id_historia
    WHERE hs.id_sprint = @id_sprint AND h.estado = N'Terminada';

    UPDATE h
    SET h.estado = N'Lista'
    FROM Historia h
    JOIN HistoriaSprint hs ON hs.id_historia = h.id_historia
    WHERE hs.id_sprint = @id_sprint AND h.estado = N'En Sprint';

    SET @devueltas = @@ROWCOUNT;

    UPDATE Sprint SET estado = N'Cerrado' WHERE id_sprint = @id_sprint;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Sprint', @id_sprint, N'Cerrar Sprint',
            CONCAT(@nombre, N' cerrado: ', @terminadas, N' historias terminadas, ', @devueltas, N' regresaron al Product Backlog'),
            SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito,
           CONCAT(@nombre, N' cerrado: ', @terminadas, N' historias terminadas y ', @devueltas, N' regresaron al Product Backlog.') AS mensaje;
END
GO
