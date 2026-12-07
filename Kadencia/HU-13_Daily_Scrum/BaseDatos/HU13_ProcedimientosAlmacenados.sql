/* =====================================================================
   HU-13 · Daily Scrum
   Procedimientos almacenados sobre las tablas que YA existen:
     Daily, DailyActualizacion, DailyAsistencia, Impedimento, HistorialCambio
   No se crea ni se modifica ninguna tabla.

   Reglas de la base que se respetan:
     ck_daily_plan    -> plan_daily solo 'A', 'B' o 'C'
     ck_daily_estado  -> 'Programada', 'En curso', 'Realizada', 'Cancelada'
     ck_daily_dur     -> duracion_min entre 5 y 15
     ck_imp_estado / ck_imp_prioridad -> el impedimento nace 'Abierto', prioridad 'Media'

   Todos los procedimientos responden SELECT exito, mensaje (igual que las otras HU).
   La hora real de inicio y de fin de cada Daily se guarda en HistorialCambio
   (acciones 'Iniciar Daily' y 'Finalizar Daily'): así se calcula la duración real
   sin agregar columnas a la tabla Daily.
   ===================================================================== */

USE tiusr31pl_Kadencia;
GO

/* ------------------------------ Consultas ------------------------------ */

-- Sprints que pueden tener Daily. El equipo solo ve los Sprints de sus proyectos;
-- Scrum Master, Product Owner y Administrador ven todos.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarSprintsDaily
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  s.id_sprint,
            s.id_proyecto,
            p.nombre      AS nombre_proyecto,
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

-- Dailies de un Sprint con su resumen (asistencia, duración real, impedimentos del día)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarDailiesSprint
    @id_sprint INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @id_proyecto INT = (SELECT id_proyecto FROM Sprint WHERE id_sprint = @id_sprint);
    DECLARE @total_equipo INT =
        (SELECT COUNT(*) FROM ProyectoMiembro pm JOIN Usuario u ON u.id_usuario = pm.id_usuario
         WHERE pm.id_proyecto = @id_proyecto AND u.activo = 1);

    SELECT  x.*,
            CASE WHEN x.inicio_real IS NOT NULL AND x.fin_real IS NOT NULL
                 THEN DATEDIFF(SECOND, x.inicio_real, x.fin_real) / 60 END        AS duracion_real,
            CASE WHEN x.estado = N'En curso' AND x.inicio_real IS NOT NULL
                 THEN DATEDIFF(SECOND, x.inicio_real, SYSDATETIME()) END           AS segundos_en_curso
    FROM (
        SELECT  d.id_daily,
                d.id_sprint,
                d.fecha,
                CONVERT(CHAR(5), d.hora, 108)                                       AS hora,
                d.duracion_min,
                d.plan_daily,
                d.facilitador                                                       AS id_facilitador,
                f.nombre                                                            AS facilitador,
                d.estado,
                d.minuta,
                (SELECT COUNT(*) FROM DailyActualizacion a WHERE a.id_daily = d.id_daily)               AS actualizaciones,
                (SELECT COUNT(*) FROM DailyAsistencia x WHERE x.id_daily = d.id_daily AND x.asistio = 1) AS asistentes,
                @total_equipo                                                       AS total_equipo,
                (SELECT MAX(hc.ocurrido_en) FROM HistorialCambio hc
                 WHERE hc.entidad = N'Daily' AND hc.id_entidad = d.id_daily AND hc.accion = N'Iniciar Daily')   AS inicio_real,
                (SELECT MAX(hc.ocurrido_en) FROM HistorialCambio hc
                 WHERE hc.entidad = N'Daily' AND hc.id_entidad = d.id_daily AND hc.accion = N'Finalizar Daily') AS fin_real,
                (SELECT COUNT(*) FROM Impedimento i
                 WHERE i.id_proyecto = @id_proyecto AND CAST(i.fecha_reporte AS DATE) = d.fecha)         AS impedimentos_nuevos,
                -- Avisos de ausencia vigentes: el último movimiento de esa persona es "Aviso de ausencia"
                (SELECT COUNT(DISTINCT av.id_usuario) FROM HistorialCambio av
                 WHERE av.entidad = N'Daily' AND av.id_entidad = d.id_daily AND av.accion = N'Aviso de ausencia'
                   AND NOT EXISTS (SELECT 1 FROM HistorialCambio r
                                   WHERE r.entidad = N'Daily' AND r.id_entidad = av.id_entidad AND r.id_usuario = av.id_usuario
                                     AND r.accion IN (N'Aviso de ausencia', N'Retirar aviso de ausencia')
                                     AND (r.ocurrido_en > av.ocurrido_en OR (r.ocurrido_en = av.ocurrido_en AND r.id_cambio > av.id_cambio))))
                                                                                    AS ausencias
        FROM Daily d
        LEFT JOIN Usuario f ON f.id_usuario = d.facilitador
        WHERE d.id_sprint = @id_sprint
    ) x
    ORDER BY x.fecha;
END
GO

-- Respuestas a las tres preguntas de una Daily
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarActualizacionesDaily
    @id_daily INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  a.id_act,
            a.id_usuario,
            u.nombre,
            a.que_termine,
            a.que_hare_hoy,
            a.impedimento,
            a.enviado_en
    FROM DailyActualizacion a
    JOIN Usuario u ON u.id_usuario = a.id_usuario
    WHERE a.id_daily = @id_daily
    ORDER BY a.enviado_en;
END
GO

-- Equipo del proyecto de la Daily: si ya respondió, si avisó que no llega y si asistió (NULL = aún no se registra)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarEquipoDaily
    @id_daily INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  u.id_usuario,
            u.nombre,
            pm.rol_proyecto,
            CAST(CASE WHEN EXISTS (SELECT 1 FROM DailyActualizacion a
                                   WHERE a.id_daily = d.id_daily AND a.id_usuario = u.id_usuario)
                      THEN 1 ELSE 0 END AS BIT) AS envio_actualizacion,
            x.asistio,
            CAST(CASE WHEN ult.accion = N'Aviso de ausencia' THEN 1 ELSE 0 END AS BIT) AS aviso_ausencia,
            CASE WHEN ult.accion = N'Aviso de ausencia' THEN ult.detalle END          AS motivo_ausencia
    FROM Daily d
    JOIN Sprint s           ON s.id_sprint = d.id_sprint
    JOIN ProyectoMiembro pm ON pm.id_proyecto = s.id_proyecto
    JOIN Usuario u          ON u.id_usuario = pm.id_usuario AND u.activo = 1
    LEFT JOIN DailyAsistencia x ON x.id_daily = d.id_daily AND x.id_usuario = u.id_usuario
    -- Último aviso (o retiro del aviso) de ausencia de esa persona para esta Daily
    OUTER APPLY (SELECT TOP (1) hc.accion, hc.detalle FROM HistorialCambio hc
                 WHERE hc.entidad = N'Daily' AND hc.id_entidad = d.id_daily AND hc.id_usuario = u.id_usuario
                   AND hc.accion IN (N'Aviso de ausencia', N'Retirar aviso de ausencia')
                 ORDER BY hc.ocurrido_en DESC, hc.id_cambio DESC) ult
    WHERE d.id_daily = @id_daily
    ORDER BY CASE pm.rol_proyecto WHEN N'Scrum Master' THEN 0 WHEN N'Product Owner' THEN 1 ELSE 2 END, u.nombre;
END
GO

/* ------------------------- Planificación (Scrum Master) ------------------------- */

-- Programa la Daily en los días elegidos, desde hoy (o el inicio del Sprint) hasta el fin del Sprint,
-- siempre a la misma hora. Las dailies ya programadas a futuro toman la nueva hora y duración.
-- @dias: números de día separados por coma, 1 = lunes ... 7 = domingo. Ej.: '1,2,3,4,5'
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ProgramarDailies
    @id_sprint  INT,
    @hora       TIME(0),
    @duracion   INT,
    @plan       CHAR(1),
    @dias       NVARCHAR(20),
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_proyecto INT, @estado_sprint NVARCHAR(20), @nombre_sprint NVARCHAR(80);
    DECLARE @inicio DATE, @fin DATE, @hoy DATE = CAST(SYSDATETIME() AS DATE);
    DECLARE @f DATE, @dia INT, @creadas INT = 0, @actualizadas INT = 0;

    SET @dias = REPLACE(ISNULL(@dias, N''), N' ', N'');

    BEGIN TRAN;

    SELECT @id_proyecto = id_proyecto, @estado_sprint = estado, @nombre_sprint = nombre,
           @inicio = fecha_inicio, @fin = fecha_fin
    FROM Sprint WITH (UPDLOCK, HOLDLOCK)
    WHERE id_sprint = @id_sprint;

    IF @id_proyecto IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no existe.' AS mensaje; RETURN; END
    IF @estado_sprint = N'Cerrado'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint está cerrado: ya no se le pueden programar dailies.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto WHERE id_proyecto = @id_proyecto AND estado = N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END
    IF @hora IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Indica la hora de la Daily.' AS mensaje; RETURN; END
    IF @duracion IS NULL OR @duracion < 5 OR @duracion > 15
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La Daily dura entre 5 y 15 minutos.' AS mensaje; RETURN; END
    IF @plan IS NULL OR @plan NOT IN ('A', 'B', 'C')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El plan debe ser A (presencial), B (virtual) o C (asincrónica).' AS mensaje; RETURN; END
    IF @dias = N''
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Elige al menos un día de la semana.' AS mensaje; RETURN; END

    -- Las que ya estaban programadas desde hoy: misma hora y duración para todo el Sprint
    UPDATE Daily
    SET hora = @hora, duracion_min = @duracion
    WHERE id_sprint = @id_sprint AND estado = N'Programada' AND fecha >= @hoy
      AND (hora <> @hora OR duracion_min <> @duracion);
    SET @actualizadas = @@ROWCOUNT;

    SET @f = CASE WHEN @inicio > @hoy THEN @inicio ELSE @hoy END;
    WHILE @f <= @fin
    BEGIN
        -- 1 = lunes ... 7 = domingo, sin depender de SET DATEFIRST (01/01/1900 fue lunes)
        SET @dia = DATEDIFF(DAY, '19000101', @f) % 7 + 1;
        IF CHARINDEX(N',' + CAST(@dia AS NVARCHAR(1)) + N',', N',' + @dias + N',') > 0
           AND NOT EXISTS (SELECT 1 FROM Daily WHERE id_sprint = @id_sprint AND fecha = @f)
        BEGIN
            INSERT INTO Daily (id_sprint, fecha, hora, duracion_min, plan_daily, facilitador, minuta, estado)
            VALUES (@id_sprint, @f, @hora, @duracion, @plan, @id_usuario, NULL, N'Programada');
            SET @creadas += 1;
        END
        SET @f = DATEADD(DAY, 1, @f);
    END

    IF @creadas = 0 AND @actualizadas = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'No quedan días por programar: el Sprint ya tiene sus dailies o terminó.' AS mensaje; RETURN; END

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Sprint', @id_sprint, N'Programar Daily',
            CONCAT(N'Daily a las ', CONVERT(CHAR(5), @hora, 108), N' · ', @duracion, N' min · Plan ', @plan,
                   N' · ', @creadas, N' nuevas, ', @actualizadas, N' actualizadas'), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito,
           CONCAT(@nombre_sprint, N': Daily a las ', CONVERT(CHAR(5), @hora, 108), N' (', @duracion, N' min). ',
                  @creadas, N' programada', CASE WHEN @creadas = 1 THEN N'' ELSE N's' END,
                  CASE WHEN @actualizadas > 0 THEN CONCAT(N' y ', @actualizadas, N' actualizada', CASE WHEN @actualizadas = 1 THEN N'' ELSE N's' END) ELSE N'' END,
                  N'.') AS mensaje;
END
GO

-- Cambia la hora, la duración o el plan (A, B o C) de una Daily que todavía no empieza
CREATE OR ALTER PROCEDURE Kadencia_123.sp_EditarDaily
    @id_daily   INT,
    @hora       TIME(0),
    @duracion   INT,
    @plan       CHAR(1),
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @fecha DATE, @plan_antes CHAR(1);

    BEGIN TRAN;

    SELECT @estado = estado, @fecha = fecha, @plan_antes = plan_daily
    FROM Daily WITH (UPDLOCK, HOLDLOCK) WHERE id_daily = @id_daily;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La Daily no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Programada'
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'La Daily está "', @estado, N'": solo se cambia antes de iniciarla.') AS mensaje; RETURN; END
    IF @hora IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Indica la hora de la Daily.' AS mensaje; RETURN; END
    IF @duracion IS NULL OR @duracion < 5 OR @duracion > 15
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La Daily dura entre 5 y 15 minutos.' AS mensaje; RETURN; END
    IF @plan IS NULL OR @plan NOT IN ('A', 'B', 'C')
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El plan debe ser A (presencial), B (virtual) o C (asincrónica).' AS mensaje; RETURN; END

    UPDATE Daily SET hora = @hora, duracion_min = @duracion, plan_daily = @plan WHERE id_daily = @id_daily;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Daily', @id_daily, N'Editar Daily',
            CONCAT(CONVERT(NVARCHAR(10), @fecha, 103), N' · ', CONVERT(CHAR(5), @hora, 108), N' · ', @duracion,
                   N' min · Plan ', @plan_antes, N' -> ', @plan), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito,
           CONCAT(N'Daily del ', CONVERT(NVARCHAR(10), @fecha, 103), N': Plan ', @plan,
                  CASE @plan WHEN 'A' THEN N' (presencial)' WHEN 'B' THEN N' (virtual)' ELSE N' (asincrónica)' END,
                  N' a las ', CONVERT(CHAR(5), @hora, 108), N'.') AS mensaje;
END
GO

-- Cancela una Daily que no se va a hacer (feriado, examen...). El motivo queda en la minuta.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_CancelarDaily
    @id_daily   INT,
    @motivo     NVARCHAR(500),
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @fecha DATE;
    SET @motivo = LTRIM(RTRIM(ISNULL(@motivo, N'')));

    BEGIN TRAN;

    SELECT @estado = estado, @fecha = fecha FROM Daily WITH (UPDLOCK, HOLDLOCK) WHERE id_daily = @id_daily;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La Daily no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Programada'
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'La Daily está "', @estado, N'": solo se cancela una Daily programada.') AS mensaje; RETURN; END
    IF LEN(@motivo) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Escribe el motivo de la cancelación.' AS mensaje; RETURN; END

    UPDATE Daily SET estado = N'Cancelada', minuta = N'Cancelada: ' + @motivo WHERE id_daily = @id_daily;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Daily', @id_daily, N'Cancelar Daily', @motivo, SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(N'Daily del ', CONVERT(NVARCHAR(10), @fecha, 103), N' cancelada.') AS mensaje;
END
GO

/* ---------------------------- La reunión ---------------------------- */

-- Inicia la Daily de hoy: queda "En curso" y empieza a contar el tiempo
CREATE OR ALTER PROCEDURE Kadencia_123.sp_IniciarDaily
    @id_daily   INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @fecha DATE, @id_sprint INT, @estado_sprint NVARCHAR(20), @plan CHAR(1);
    DECLARE @hoy DATE = CAST(SYSDATETIME() AS DATE);

    BEGIN TRAN;

    SELECT @estado = d.estado, @fecha = d.fecha, @id_sprint = d.id_sprint, @estado_sprint = s.estado, @plan = d.plan_daily
    FROM Daily d WITH (UPDLOCK, HOLDLOCK)
    JOIN Sprint s ON s.id_sprint = d.id_sprint
    WHERE d.id_daily = @id_daily;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La Daily no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Programada'
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'La Daily está "', @estado, N'": no se puede iniciar.') AS mensaje; RETURN; END
    IF @estado_sprint <> N'En curso'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El Sprint no está en curso: inícialo en la pantalla Sprints antes de hacer la Daily.' AS mensaje; RETURN; END
    IF @fecha <> @hoy
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'Esta Daily es del ', CONVERT(NVARCHAR(10), @fecha, 103), N': solo se inicia la Daily de hoy.') AS mensaje; RETURN; END
    IF @plan = 'C'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Con el Plan C (asincrónica) no hay reunión: el equipo responde en Kadencia y luego cierras la Daily.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Daily WHERE id_sprint = @id_sprint AND estado = N'En curso' AND id_daily <> @id_daily)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Ya hay otra Daily en curso en este Sprint.' AS mensaje; RETURN; END

    UPDATE Daily SET estado = N'En curso', facilitador = @id_usuario WHERE id_daily = @id_daily;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Daily', @id_daily, N'Iniciar Daily', CONCAT(N'Plan ', @plan), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, N'Daily iniciada: el tiempo empieza a contar.' AS mensaje;
END
GO

-- Asistencia de UNA persona. La API la llama por cada integrante dentro de la misma
-- transacción que sp_FinalizarDaily (por eso aquí no se abre otra transacción).
CREATE OR ALTER PROCEDURE Kadencia_123.sp_GuardarAsistenciaDaily
    @id_daily   INT,
    @id_miembro INT,
    @asistio    BIT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @estado NVARCHAR(40), @plan CHAR(1), @id_proyecto INT;

    SELECT @estado = d.estado, @plan = d.plan_daily, @id_proyecto = s.id_proyecto
    FROM Daily d JOIN Sprint s ON s.id_sprint = d.id_sprint
    WHERE d.id_daily = @id_daily;

    IF @estado IS NULL
        BEGIN SELECT 0 AS exito, N'La Daily no existe.' AS mensaje; RETURN; END
    IF NOT (@estado = N'En curso' OR (@estado = N'Programada' AND @plan = 'C'))
        BEGIN SELECT 0 AS exito, CONCAT(N'La Daily está "', @estado, N'": la asistencia ya no se puede cambiar.') AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM ProyectoMiembro WHERE id_proyecto = @id_proyecto AND id_usuario = @id_miembro)
        BEGIN SELECT 0 AS exito, N'La persona no es integrante del proyecto.' AS mensaje; RETURN; END

    IF EXISTS (SELECT 1 FROM DailyAsistencia WHERE id_daily = @id_daily AND id_usuario = @id_miembro)
        UPDATE DailyAsistencia SET asistio = ISNULL(@asistio, 0) WHERE id_daily = @id_daily AND id_usuario = @id_miembro;
    ELSE
        INSERT INTO DailyAsistencia (id_daily, id_usuario, asistio) VALUES (@id_daily, @id_miembro, ISNULL(@asistio, 0));

    SELECT 1 AS exito, N'Asistencia registrada.' AS mensaje;
END
GO

-- Finaliza la Daily y guarda la minuta. También cierra la Daily asincrónica (Plan C).
-- Se ejecuta dentro de la transacción de la API, después de la asistencia.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_FinalizarDaily
    @id_daily   INT,
    @minuta     NVARCHAR(MAX),
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @estado NVARCHAR(40), @plan CHAR(1), @fecha DATE, @duracion INT, @inicio DATETIME2, @total INT, @asistentes INT;
    DECLARE @hoy DATE = CAST(SYSDATETIME() AS DATE), @real INT;
    SET @minuta = LTRIM(RTRIM(ISNULL(@minuta, N'')));

    SELECT @estado = d.estado, @plan = d.plan_daily, @fecha = d.fecha, @duracion = d.duracion_min
    FROM Daily d WITH (UPDLOCK, HOLDLOCK) WHERE d.id_daily = @id_daily;

    IF @estado IS NULL
        BEGIN SELECT 0 AS exito, N'La Daily no existe.' AS mensaje; RETURN; END
    IF NOT (@estado = N'En curso' OR (@estado = N'Programada' AND @plan = 'C'))
        BEGIN SELECT 0 AS exito, CONCAT(N'La Daily está "', @estado, N'": no se puede finalizar.') AS mensaje; RETURN; END
    IF @estado = N'Programada' AND @fecha > @hoy
        BEGIN SELECT 0 AS exito, N'La Daily asincrónica se cierra el mismo día o después, no antes.' AS mensaje; RETURN; END
    IF LEN(@minuta) = 0
        BEGIN SELECT 0 AS exito, N'Escribe la minuta: los acuerdos y lo más importante de la reunión.' AS mensaje; RETURN; END

    SELECT @inicio = MAX(ocurrido_en) FROM HistorialCambio
    WHERE entidad = N'Daily' AND id_entidad = @id_daily AND accion = N'Iniciar Daily';
    IF @inicio IS NOT NULL SET @real = DATEDIFF(SECOND, @inicio, SYSDATETIME()) / 60;

    SELECT @total = COUNT(*), @asistentes = ISNULL(SUM(CASE WHEN asistio = 1 THEN 1 ELSE 0 END), 0)
    FROM DailyAsistencia WHERE id_daily = @id_daily;

    UPDATE Daily SET estado = N'Realizada', minuta = @minuta WHERE id_daily = @id_daily;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Daily', @id_daily, N'Finalizar Daily',
            CONCAT(@asistentes, N' de ', @total, N' asistieron',
                   CASE WHEN @real IS NOT NULL THEN CONCAT(N' · ', @real, N' min') ELSE N' · asincrónica' END),
            SYSDATETIME());

    SELECT 1 AS exito,
           CONCAT(N'Daily del ', CONVERT(NVARCHAR(10), @fecha, 103), N' registrada: ', @asistentes, N' de ', @total, N' asistieron',
                  CASE WHEN @real IS NOT NULL THEN CONCAT(N' · ', @real, N' min') ELSE N'' END,
                  CASE WHEN @real > @duracion THEN CONCAT(N' (se pasó ', @real - @duracion, N' min del máximo)') ELSE N'' END,
                  N'.') AS mensaje;
END
GO

/* ---------------------------- El equipo ---------------------------- */

-- Cada integrante responde las tres preguntas de la Daily de hoy (y puede corregirlas
-- mientras la Daily no termine). Si escribe un bloqueo, se crea un Impedimento "Abierto"
-- a cargo del facilitador (Scrum Master).
CREATE OR ALTER PROCEDURE Kadencia_123.sp_EnviarActualizacionDaily
    @id_daily     INT,
    @id_usuario   INT,
    @que_termine  NVARCHAR(MAX),
    @que_hare_hoy NVARCHAR(MAX),
    @impedimento  NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @fecha DATE, @id_proyecto INT, @facilitador INT, @estado_proyecto NVARCHAR(40);
    DECLARE @hoy DATE = CAST(SYSDATETIME() AS DATE), @anterior NVARCHAR(MAX), @existe BIT = 0, @id_imp INT;

    SET @que_termine  = LTRIM(RTRIM(ISNULL(@que_termine, N'')));
    SET @que_hare_hoy = LTRIM(RTRIM(ISNULL(@que_hare_hoy, N'')));
    SET @impedimento  = LTRIM(RTRIM(ISNULL(@impedimento, N'')));
    -- "Ninguno", "no", "-"... cuentan como sin impedimento
    IF LOWER(@impedimento) IN (N'', N'ninguno', N'ninguna', N'no', N'nada', N'n/a', N'na', N'-', N'no tengo', N'sin impedimentos')
        SET @impedimento = NULL;

    BEGIN TRAN;

    SELECT @estado = d.estado, @fecha = d.fecha, @id_proyecto = s.id_proyecto, @facilitador = d.facilitador,
           @estado_proyecto = p.estado
    FROM Daily d WITH (UPDLOCK, HOLDLOCK)
    JOIN Sprint s   ON s.id_sprint = d.id_sprint
    JOIN Proyecto p ON p.id_proyecto = s.id_proyecto
    WHERE d.id_daily = @id_daily;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La Daily no existe.' AS mensaje; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje; RETURN; END
    IF @estado NOT IN (N'Programada', N'En curso')
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'La Daily está "', @estado, N'": ya no recibe actualizaciones.') AS mensaje; RETURN; END
    IF @fecha <> @hoy
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'Esta Daily es del ', CONVERT(NVARCHAR(10), @fecha, 103), N': solo se responde la Daily de hoy.') AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM ProyectoMiembro WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo los integrantes del proyecto responden la Daily.' AS mensaje; RETURN; END
    IF LEN(@que_termine) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Cuéntale al equipo qué terminaste desde la última Daily.' AS mensaje; RETURN; END
    IF LEN(@que_hare_hoy) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Indica en qué vas a trabajar hoy.' AS mensaje; RETURN; END

    SELECT @existe = 1, @anterior = impedimento
    FROM DailyActualizacion WHERE id_daily = @id_daily AND id_usuario = @id_usuario;

    IF @existe = 1
        UPDATE DailyActualizacion
        SET que_termine = @que_termine, que_hare_hoy = @que_hare_hoy, impedimento = @impedimento, enviado_en = SYSDATETIME()
        WHERE id_daily = @id_daily AND id_usuario = @id_usuario;
    ELSE
        INSERT INTO DailyActualizacion (id_daily, id_usuario, que_termine, que_hare_hoy, impedimento, enviado_en)
        VALUES (@id_daily, @id_usuario, @que_termine, @que_hare_hoy, @impedimento, SYSDATETIME());

    -- Un bloqueo nuevo (o distinto al que ya había escrito) se convierte en impedimento
    IF @impedimento IS NOT NULL AND (@anterior IS NULL OR @anterior <> @impedimento)
    BEGIN
        INSERT INTO Impedimento (id_proyecto, id_historia, id_tarea, descripcion, reportado_por, responsable_atencion,
                                 prioridad, estado, solucion, fecha_reporte, fecha_limite_solucion, fecha_solucion,
                                 solucion_aprobada, aprobado_por, aprobado_en)
        VALUES (@id_proyecto, NULL, NULL, @impedimento, @id_usuario, @facilitador,
                N'Media', N'Abierto', NULL, SYSDATETIME(), NULL, NULL,
                0, NULL, NULL);
        SET @id_imp = SCOPE_IDENTITY();
    END

    COMMIT;

    SELECT 1 AS exito,
           CONCAT(CASE WHEN @existe = 1 THEN N'Actualización corregida.' ELSE N'Actualización enviada.' END,
                  CASE WHEN @id_imp IS NOT NULL
                       THEN CONCAT(N' Se registró el impedimento #', @id_imp, N' para el Scrum Master.') ELSE N'' END) AS mensaje;
END
GO

/* ------------------------ Aviso de ausencia ------------------------ */

-- Un integrante avisa con tiempo que no podrá asistir a una Daily programada (hoy o un día futuro).
-- No hay columna para esto en las tablas: el aviso y su motivo quedan en HistorialCambio.
-- Sirve al Scrum Master para decidir si conviene pasar al Plan B (virtual) o C (asincrónica).
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AvisarAusenciaDaily
    @id_daily   INT,
    @id_usuario INT,
    @motivo     NVARCHAR(300)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @fecha DATE, @id_proyecto INT, @ultima NVARCHAR(100);
    DECLARE @hoy DATE = CAST(SYSDATETIME() AS DATE);
    SET @motivo = LTRIM(RTRIM(ISNULL(@motivo, N'')));

    BEGIN TRAN;

    SELECT @estado = d.estado, @fecha = d.fecha, @id_proyecto = s.id_proyecto
    FROM Daily d WITH (UPDLOCK, HOLDLOCK) JOIN Sprint s ON s.id_sprint = d.id_sprint
    WHERE d.id_daily = @id_daily;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La Daily no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Programada'
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'La Daily está "', @estado, N'": el aviso se da antes de que empiece.') AS mensaje; RETURN; END
    IF @fecha < @hoy
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Esa Daily ya pasó.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM ProyectoMiembro WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo los integrantes del proyecto avisan su ausencia.' AS mensaje; RETURN; END
    IF LEN(@motivo) = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Escribe el motivo, aunque sea corto.' AS mensaje; RETURN; END

    SELECT TOP (1) @ultima = accion FROM HistorialCambio
    WHERE entidad = N'Daily' AND id_entidad = @id_daily AND id_usuario = @id_usuario
      AND accion IN (N'Aviso de ausencia', N'Retirar aviso de ausencia')
    ORDER BY ocurrido_en DESC, id_cambio DESC;

    IF @ultima = N'Aviso de ausencia'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Ya avisaste que no podrás asistir a esta Daily.' AS mensaje; RETURN; END

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Daily', @id_daily, N'Aviso de ausencia', @motivo, SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(N'Listo: el Scrum Master sabe que no podrás asistir a la Daily del ',
                              CONVERT(NVARCHAR(10), @fecha, 103), N'. Si puedes, responde igual las tres preguntas.') AS mensaje;
END
GO

-- Retira el aviso (al final sí puede asistir)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_RetirarAusenciaDaily
    @id_daily   INT,
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(40), @fecha DATE, @ultima NVARCHAR(100);

    BEGIN TRAN;

    SELECT @estado = estado, @fecha = fecha FROM Daily WITH (UPDLOCK, HOLDLOCK) WHERE id_daily = @id_daily;

    IF @estado IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La Daily no existe.' AS mensaje; RETURN; END
    IF @estado <> N'Programada'
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(N'La Daily está "', @estado, N'": ya no se cambia el aviso.') AS mensaje; RETURN; END

    SELECT TOP (1) @ultima = accion FROM HistorialCambio
    WHERE entidad = N'Daily' AND id_entidad = @id_daily AND id_usuario = @id_usuario
      AND accion IN (N'Aviso de ausencia', N'Retirar aviso de ausencia')
    ORDER BY ocurrido_en DESC, id_cambio DESC;

    IF ISNULL(@ultima, N'') <> N'Aviso de ausencia'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'No tienes un aviso de ausencia en esta Daily.' AS mensaje; RETURN; END

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Daily', @id_daily, N'Retirar aviso de ausencia', N'Sí podrá asistir', SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(N'Aviso retirado: te esperamos en la Daily del ', CONVERT(NVARCHAR(10), @fecha, 103), N'.') AS mensaje;
END
GO

/* ---------------------------- Prueba rápida ----------------------------
   EXEC Kadencia_123.sp_ListarSprintsDaily @id_usuario = 1, @es_gestion = 1;
   EXEC Kadencia_123.sp_ProgramarDailies @id_sprint = 1, @hora = '08:30', @duracion = 15, @plan = 'A', @dias = '1,2,3,4,5', @id_usuario = 1;
   EXEC Kadencia_123.sp_ListarDailiesSprint @id_sprint = 1;
   ---------------------------------------------------------------------- */
