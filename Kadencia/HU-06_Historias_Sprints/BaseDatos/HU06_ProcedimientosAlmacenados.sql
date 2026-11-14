/* =====================================================================
   HU-06 · Sprint Backlog · Procedimientos almacenados
   "Como equipo, quiero seleccionar historias para el Sprint para definir
    el compromiso de la iteración."

   Base: tiusr31pl_Kadencia · schema Kadencia_123
   Usa las tablas que YA existen (no crea tablas nuevas):
     Sprint, Historia, CriterioAceptacion, HistoriaSprint, Proyecto,
     HistorialCambio (auditoría: quién hizo cada cambio y cuándo)

   Reglas de negocio que validan los procedimientos:
     1. Solo entran historias activas, APROBADAS por el Product Owner o el
        Administrador en la HU-04 (Historia.aprobacion = 'Aprobada'),
        priorizadas, estimadas y con todos sus criterios de aceptación aprobados.
     2. La suma de puntos no puede superar Sprint.capacidad_puntos.
     3. Una historia solo puede estar en un Sprint activo (no 'Cerrado').
     4. Solo se modifica un Sprint que no esté 'En curso' ni 'Cerrado'
        y cuyo compromiso no se haya confirmado.
     5. Cada cambio queda en HistorialCambio con usuario y fecha.

   Ejecutar completo. Se puede volver a ejecutar (CREATE OR ALTER).
   ===================================================================== */
USE tiusr31pl_Kadencia;
GO

/* ---------------------------------------------------------------------
   Sprints con su resumen: puntos comprometidos y si el compromiso
   ya se confirmó (se registra en HistorialCambio).
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarSprints
    @id_proyecto INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  s.id_sprint,
            s.id_proyecto,
            p.nombre                                    AS nombre_proyecto,
            ISNULL(s.nombre, CONCAT(N'Sprint ', s.numero)) AS nombre,
            CAST(NULL AS NVARCHAR(300))                 AS objetivo,
            s.fecha_inicio,
            s.fecha_fin,
            s.capacidad_puntos                          AS capacidad,
            s.estado,
            CAST(CASE WHEN c.ocurrido_en IS NULL THEN 0 ELSE 1 END AS BIT) AS compromiso_confirmado,
            c.ocurrido_en                               AS fecha_compromiso,
            ISNULL(t.puntos, 0)                         AS puntos_comprometidos,
            ISNULL(t.cantidad, 0)                       AS cantidad_historias
    FROM Sprint s
    JOIN Proyecto p ON p.id_proyecto = s.id_proyecto
    OUTER APPLY (SELECT SUM(hs.puntos_comprometidos) AS puntos, COUNT(*) AS cantidad
                 FROM HistoriaSprint hs WHERE hs.id_sprint = s.id_sprint) t
    OUTER APPLY (SELECT TOP 1 hc.ocurrido_en
                 FROM HistorialCambio hc
                 WHERE hc.entidad = N'Sprint' AND hc.id_entidad = s.id_sprint
                   AND hc.accion = N'Confirmar compromiso'
                 ORDER BY hc.ocurrido_en DESC) c
    WHERE @id_proyecto IS NULL OR s.id_proyecto = @id_proyecto
    ORDER BY s.fecha_inicio DESC;
END
GO

/* ---------------------------------------------------------------------
   Un Sprint (mismas columnas que sp_ListarSprints)
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ObtenerSprint
    @id_sprint INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  s.id_sprint,
            s.id_proyecto,
            p.nombre                                    AS nombre_proyecto,
            ISNULL(s.nombre, CONCAT(N'Sprint ', s.numero)) AS nombre,
            CAST(NULL AS NVARCHAR(300))                 AS objetivo,
            s.fecha_inicio,
            s.fecha_fin,
            s.capacidad_puntos                          AS capacidad,
            s.estado,
            CAST(CASE WHEN c.ocurrido_en IS NULL THEN 0 ELSE 1 END AS BIT) AS compromiso_confirmado,
            c.ocurrido_en                               AS fecha_compromiso,
            ISNULL(t.puntos, 0)                         AS puntos_comprometidos,
            ISNULL(t.cantidad, 0)                       AS cantidad_historias
    FROM Sprint s
    JOIN Proyecto p ON p.id_proyecto = s.id_proyecto
    OUTER APPLY (SELECT SUM(hs.puntos_comprometidos) AS puntos, COUNT(*) AS cantidad
                 FROM HistoriaSprint hs WHERE hs.id_sprint = s.id_sprint) t
    OUTER APPLY (SELECT TOP 1 hc.ocurrido_en
                 FROM HistorialCambio hc
                 WHERE hc.entidad = N'Sprint' AND hc.id_entidad = s.id_sprint
                   AND hc.accion = N'Confirmar compromiso'
                 ORDER BY hc.ocurrido_en DESC) c
    WHERE s.id_sprint = @id_sprint;
END
GO

/* ---------------------------------------------------------------------
   Sprint Backlog: historias comprometidas en el Sprint
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarHistoriasSprint
    @id_sprint INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  h.id_historia,
            h.codigo,
            CONCAT(N'Como ', h.como_rol, N', quiero ', h.quiero, N', para ', h.para_beneficio) AS descripcion,
            h.prioridad,
            hs.puntos_comprometidos                     AS estimacion,
            h.estado,
            (SELECT COUNT(*) FROM CriterioAceptacion c WHERE c.id_historia = h.id_historia) AS cantidad_criterios,
            CAST(1 AS BIT)                              AS seleccionable,
            CAST(NULL AS NVARCHAR(100))                 AS motivo
    FROM HistoriaSprint hs
    JOIN Historia h ON h.id_historia = hs.id_historia
    WHERE hs.id_sprint = @id_sprint
    ORDER BY CASE h.prioridad WHEN N'Alta' THEN 1 WHEN N'Media' THEN 2 WHEN N'Baja' THEN 3 ELSE 4 END,
             h.orden_backlog, h.codigo;
END
GO

/* ---------------------------------------------------------------------
   Product Backlog que todavía puede entrar al Sprint: historias activas
   del mismo proyecto, no terminadas y fuera de cualquier Sprint activo.
   Si no se puede seleccionar, indica el motivo.
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarHistoriasDisponiblesSprint
    @id_sprint INT
AS
BEGIN
    SET NOCOUNT ON;

    WITH base AS (
        SELECT  h.id_historia, h.codigo, h.como_rol, h.quiero, h.para_beneficio,
                h.prioridad, h.orden_backlog, h.estimacion_puntos, h.estado, h.aprobacion,
                (SELECT COUNT(*) FROM CriterioAceptacion c WHERE c.id_historia = h.id_historia) AS criterios,
                (SELECT COUNT(*) FROM CriterioAceptacion c WHERE c.id_historia = h.id_historia AND c.aprobado = 1) AS criterios_aprobados
        FROM Historia h
        JOIN Sprint s ON s.id_sprint = @id_sprint AND s.id_proyecto = h.id_proyecto
        WHERE h.activo = 1
          AND h.estado <> N'Terminada'
          AND NOT EXISTS (SELECT 1
                          FROM HistoriaSprint hs
                          JOIN Sprint s2 ON s2.id_sprint = hs.id_sprint
                          WHERE hs.id_historia = h.id_historia AND s2.estado <> N'Cerrado')
    ), con_motivo AS (
        SELECT *,
               CASE WHEN aprobacion <> N'Aprobada' OR aprobacion IS NULL THEN N'Sin aprobación del PO'
                    WHEN prioridad IS NULL                                THEN N'Sin prioridad'
                    WHEN estimacion_puntos IS NULL                        THEN N'Sin estimación'
                    WHEN criterios = 0                                    THEN N'Sin criterios'
                    WHEN criterios_aprobados < criterios                  THEN N'Criterios sin aprobar'
                    ELSE NULL END AS motivo
        FROM base
    )
    SELECT  id_historia,
            codigo,
            CONCAT(N'Como ', como_rol, N', quiero ', quiero, N', para ', para_beneficio) AS descripcion,
            prioridad,
            estimacion_puntos AS estimacion,
            estado,
            criterios         AS cantidad_criterios,
            CAST(CASE WHEN motivo IS NULL THEN 1 ELSE 0 END AS BIT) AS seleccionable,
            motivo
    FROM con_motivo
    ORDER BY CASE WHEN motivo IS NULL THEN 0 ELSE 1 END,
             CASE prioridad WHEN N'Alta' THEN 1 WHEN N'Media' THEN 2 WHEN N'Baja' THEN 3 ELSE 4 END,
             orden_backlog, codigo;
END
GO

/* ---------------------------------------------------------------------
   Agregar una historia al Sprint
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AgregarHistoriaSprint
    @id_sprint   INT,
    @id_historia INT,
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @proyecto_sprint INT, @estado_sprint NVARCHAR(30), @capacidad INT, @nombre_sprint NVARCHAR(100);
    DECLARE @proyecto_historia INT, @estado_historia NVARCHAR(30), @estimacion INT, @prioridad NVARCHAR(10),
            @aprobacion NVARCHAR(30), @activo BIT, @codigo NVARCHAR(20);
    DECLARE @puntos INT, @sprint_actual INT, @criterios INT, @criterios_aprobados INT;

    BEGIN TRAN;

    -- UPDLOCK: si dos personas agregan a la vez, la capacidad se respeta
    SELECT @proyecto_sprint = id_proyecto, @estado_sprint = estado, @capacidad = capacidad_puntos,
           @nombre_sprint = ISNULL(nombre, CONCAT(N'Sprint ', numero))
    FROM Sprint WITH (UPDLOCK, HOLDLOCK)
    WHERE id_sprint = @id_sprint;

    IF @proyecto_sprint IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END
    IF @estado_sprint IN (N'En curso', N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint está "' + @estado_sprint + N'": solo se planifican Sprints que todavía no han iniciado.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM HistorialCambio WHERE entidad = N'Sprint' AND id_entidad = @id_sprint AND accion = N'Confirmar compromiso')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El compromiso de este Sprint ya fue confirmado y no se puede modificar.' AS mensaje; RETURN; END

    SELECT @proyecto_historia = id_proyecto, @estado_historia = estado, @estimacion = estimacion_puntos,
           @prioridad = prioridad, @aprobacion = aprobacion, @activo = activo, @codigo = codigo
    FROM Historia
    WHERE id_historia = @id_historia;

    IF @proyecto_historia IS NULL OR @activo = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia no existe o está inactiva.' AS mensaje; RETURN; END
    IF @proyecto_historia <> @proyecto_sprint
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia pertenece a otro proyecto.' AS mensaje; RETURN; END

    SELECT TOP 1 @sprint_actual = hs.id_sprint
    FROM HistoriaSprint hs
    JOIN Sprint s ON s.id_sprint = hs.id_sprint
    WHERE hs.id_historia = @id_historia AND s.estado <> N'Cerrado';

    IF @sprint_actual = @id_sprint
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' ya está en este Sprint.' AS mensaje; RETURN; END
    IF @sprint_actual IS NOT NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' ya está en otro Sprint activo.' AS mensaje; RETURN; END
    IF @estado_historia = N'Terminada'
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' ya está terminada.' AS mensaje; RETURN; END
    IF ISNULL(@aprobacion, N'') <> N'Aprobada'
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' no ha sido aprobada por el Product Owner.' AS mensaje; RETURN; END
    IF @prioridad IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' no tiene prioridad asignada.' AS mensaje; RETURN; END
    IF @estimacion IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' no tiene estimación.' AS mensaje; RETURN; END

    SELECT @criterios = COUNT(*), @criterios_aprobados = SUM(CASE WHEN aprobado = 1 THEN 1 ELSE 0 END)
    FROM CriterioAceptacion WHERE id_historia = @id_historia;

    IF @criterios = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' no tiene criterios de aceptación.' AS mensaje; RETURN; END
    IF @criterios_aprobados < @criterios
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' tiene criterios de aceptación sin aprobar.' AS mensaje; RETURN; END

    SELECT @puntos = ISNULL(SUM(puntos_comprometidos), 0) FROM HistoriaSprint WHERE id_sprint = @id_sprint;

    IF @puntos + @estimacion > @capacidad
        BEGIN
            ROLLBACK;
            SELECT 0 AS exito,
                   CONCAT(N'Supera la capacidad del Sprint: quedaría en ', @puntos + @estimacion,
                          N' de ', @capacidad, N' puntos.') AS mensaje;
            RETURN;
        END

    INSERT INTO HistoriaSprint (id_sprint, id_historia, puntos_comprometidos, agregada_en)
    VALUES (@id_sprint, @id_historia, @estimacion, SYSDATETIME());

    UPDATE Historia SET estado = N'En Sprint' WHERE id_historia = @id_historia;

    -- Se guarda el estado anterior para devolverlo si la quitan del Sprint
    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id_historia, N'Agregar al Sprint',
            CONCAT(@codigo, N' agregada al ', @nombre_sprint, N' (', @estimacion, N' pts) | estado anterior: ', @estado_historia),
            SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito,
           CONCAT(@codigo, N' agregada al ', @nombre_sprint, N' · ', @puntos + @estimacion, N' de ', @capacidad, N' pts') AS mensaje;
END
GO

/* ---------------------------------------------------------------------
   Quitar una historia del Sprint (regresa al Product Backlog con el
   estado que tenía antes de entrar)
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE Kadencia_123.sp_QuitarHistoriaSprint
    @id_sprint   INT,
    @id_historia INT,
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado_sprint NVARCHAR(30), @nombre_sprint NVARCHAR(100), @codigo NVARCHAR(20);
    DECLARE @detalle NVARCHAR(MAX), @estado_anterior NVARCHAR(30);

    BEGIN TRAN;

    SELECT @estado_sprint = estado, @nombre_sprint = ISNULL(nombre, CONCAT(N'Sprint ', numero))
    FROM Sprint WITH (UPDLOCK, HOLDLOCK)
    WHERE id_sprint = @id_sprint;

    IF @estado_sprint IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END
    IF @estado_sprint IN (N'En curso', N'Cerrado')
       OR EXISTS (SELECT 1 FROM HistorialCambio WHERE entidad = N'Sprint' AND id_entidad = @id_sprint AND accion = N'Confirmar compromiso')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El compromiso de este Sprint ya fue confirmado y no se puede modificar.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM HistoriaSprint WHERE id_sprint = @id_sprint AND id_historia = @id_historia)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia no está en este Sprint.' AS mensaje; RETURN; END

    SELECT @codigo = codigo FROM Historia WHERE id_historia = @id_historia;

    -- Estado que tenía la historia antes de entrar al Sprint
    SELECT TOP 1 @detalle = detalle
    FROM HistorialCambio
    WHERE entidad = N'Historia' AND id_entidad = @id_historia AND accion = N'Agregar al Sprint'
    ORDER BY ocurrido_en DESC;

    IF CHARINDEX(N'estado anterior: ', @detalle) > 0
        SET @estado_anterior = LTRIM(RTRIM(SUBSTRING(@detalle, CHARINDEX(N'estado anterior: ', @detalle) + 17, 30)));

    DELETE FROM HistoriaSprint WHERE id_sprint = @id_sprint AND id_historia = @id_historia;

    UPDATE Historia
    SET estado = ISNULL(NULLIF(@estado_anterior, N''), N'Lista')
    WHERE id_historia = @id_historia;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id_historia, N'Quitar del Sprint',
            CONCAT(@codigo, N' regresó al Product Backlog desde el ', @nombre_sprint), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, @codigo + N' regresó al Product Backlog.' AS mensaje;
END
GO

/* ---------------------------------------------------------------------
   Confirmar el compromiso del Sprint: desde aquí el Sprint Backlog
   queda cerrado. Queda registrado en HistorialCambio (usuario y fecha).
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ConfirmarCompromisoSprint
    @id_sprint  INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado_sprint NVARCHAR(30), @capacidad INT, @nombre_sprint NVARCHAR(100);
    DECLARE @puntos INT, @cantidad INT;

    BEGIN TRAN;

    SELECT @estado_sprint = estado, @capacidad = capacidad_puntos,
           @nombre_sprint = ISNULL(nombre, CONCAT(N'Sprint ', numero))
    FROM Sprint WITH (UPDLOCK, HOLDLOCK)
    WHERE id_sprint = @id_sprint;

    IF @estado_sprint IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM HistorialCambio WHERE entidad = N'Sprint' AND id_entidad = @id_sprint AND accion = N'Confirmar compromiso')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El compromiso de este Sprint ya estaba confirmado.' AS mensaje; RETURN; END
    IF @estado_sprint IN (N'En curso', N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo se confirma el compromiso de un Sprint que todavía no ha iniciado.' AS mensaje; RETURN; END

    SELECT @puntos = ISNULL(SUM(puntos_comprometidos), 0), @cantidad = COUNT(*)
    FROM HistoriaSprint WHERE id_sprint = @id_sprint;

    IF @cantidad = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Agrega al menos una historia antes de confirmar el compromiso.' AS mensaje; RETURN; END
    IF @puntos > @capacidad
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'El Sprint supera su capacidad (', @puntos, N' de ', @capacidad, N' puntos).') AS mensaje; RETURN; END

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Sprint', @id_sprint, N'Confirmar compromiso',
            CONCAT(@nombre_sprint, N': ', @cantidad, N' historias, ', @puntos, N' de ', @capacidad, N' pts'),
            SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito,
           CONCAT(N'Compromiso del ', @nombre_sprint, N' confirmado: ', @cantidad, N' historias, ',
                  @puntos, N' de ', @capacidad, N' puntos.') AS mensaje;
END
GO
