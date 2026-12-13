/* =====================================================================
   HU-10 · Dashboard del Sprint
   "Como Product Owner, quiero visualizar indicadores del Sprint para evaluar el avance."
   Procedimientos de SOLO LECTURA sobre tablas que ya existen:
     Sprint, HistoriaSprint, Historia, Tarea, Usuario, Impedimento, Proyecto, ProyectoMiembro
   No se crea ni se modifica ninguna tabla, y ningún indicador se digita: todo se calcula
   con lo que el equipo ya registró (tablero, backlog e impedimentos).

   Cómo se calcula cada indicador
     - Tareas del Sprint: las tareas de las historias que están en el Sprint (HistoriaSprint),
       igual que vw_AvanceSprint y el Tablero (HU-08). Por eso los conteos por estado coinciden.
     - % de avance: horas estimadas de las tareas Finalizadas / horas estimadas de todas
       (misma fórmula de vw_AvanceSprint).
     - Historias terminadas: historias del Sprint con estado 'Terminada' (las acepta el Product Owner, HU-04).
     - Burndown ideal: baja en línea recta desde el total de horas (día 1) hasta 0 (último día).
     - Burndown real: total de horas menos las horas de las tareas finalizadas hasta ese día
       (se usa Tarea.fecha_entrega_real, que el Tablero llena al mover a Finalizado).
       Los días futuros no tienen valor real.
     - Impedimentos vigentes: los del proyecto con solucion_aprobada = 0 (los mismos que bloquean tareas).
   Acceso: el equipo ve los Sprints de sus proyectos; la gestión (@es_gestion = 1) ve todos.
   ===================================================================== */

USE tiusr31pl_Kadencia;
GO

/* ------------------------- Funciones auxiliares ------------------------- */

-- Tareas del Sprint: las de las historias que están en él
CREATE OR ALTER FUNCTION Kadencia_123.fn_TareasSprint (@id_sprint INT)
RETURNS TABLE
AS
RETURN
(
    SELECT t.id_tarea, t.id_historia, t.codigo, t.titulo, t.id_responsable, t.estimacion_horas,
           t.horas_reales, t.horas_restantes, t.estado, t.fecha_entrega, t.fecha_entrega_real
    FROM Kadencia_123.Tarea t
    WHERE t.id_historia IN (SELECT hs.id_historia FROM Kadencia_123.HistoriaSprint hs WHERE hs.id_sprint = @id_sprint)
);
GO

-- ¿El usuario puede ver el dashboard de ese Sprint?
CREATE OR ALTER FUNCTION Kadencia_123.fn_DashboardPuedeVer (@id_sprint INT, @id_usuario INT, @es_gestion BIT)
RETURNS BIT
AS
BEGIN
    RETURN CASE WHEN EXISTS (SELECT 1
                             FROM Kadencia_123.Sprint s
                             JOIN Kadencia_123.Proyecto p ON p.id_proyecto = s.id_proyecto AND p.activo = 1
                             WHERE s.id_sprint = @id_sprint
                               AND (@es_gestion = 1
                                    OR EXISTS (SELECT 1 FROM Kadencia_123.ProyectoMiembro pm
                                               WHERE pm.id_proyecto = s.id_proyecto AND pm.id_usuario = @id_usuario)))
                THEN 1 ELSE 0 END;
END
GO

/* ------------------------------ Consultas ------------------------------ */

-- Sprints para el selector (el actual primero; también los anteriores)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarSprintsDashboard
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  s.id_sprint, s.id_proyecto, p.codigo AS codigo_proyecto, p.nombre AS nombre_proyecto,
            s.numero, s.nombre, s.estado, s.fecha_inicio, s.fecha_fin
    FROM Kadencia_123.Sprint s
    JOIN Kadencia_123.Proyecto p ON p.id_proyecto = s.id_proyecto
    WHERE p.activo = 1
      AND (@es_gestion = 1
           OR EXISTS (SELECT 1 FROM Kadencia_123.ProyectoMiembro pm
                      WHERE pm.id_proyecto = s.id_proyecto AND pm.id_usuario = @id_usuario))
    ORDER BY CASE s.estado WHEN N'En curso' THEN 0 WHEN N'Planificado' THEN 1 ELSE 2 END,
             s.fecha_inicio DESC;
END
GO

-- Indicadores principales del Sprint (una fila)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_DashboardResumen
    @id_sprint  INT,
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF Kadencia_123.fn_DashboardPuedeVer(@id_sprint, @id_usuario, @es_gestion) = 0 RETURN;

    DECLARE @id_proyecto INT, @ini DATE, @fin DATE, @hoy DATE = CAST(SYSDATETIME() AS DATE);
    DECLARE @tareas INT, @tareas_fin INT, @horas_est INT, @horas_fin INT, @horas_rest DECIMAL(9,1), @horas_reales DECIMAL(9,1);
    DECLARE @bloqueadas INT, @mis_tareas INT;
    DECLARE @hist INT, @hist_term INT, @pts INT, @pts_term INT;
    DECLARE @imp INT, @imp_alta INT, @imp_venc INT, @mis_imp INT;

    SELECT @id_proyecto = id_proyecto, @ini = fecha_inicio, @fin = fecha_fin
    FROM Kadencia_123.Sprint WHERE id_sprint = @id_sprint;

    SELECT @tareas       = COUNT(*),
           @tareas_fin   = ISNULL(SUM(CASE WHEN estado = N'Finalizado' THEN 1 ELSE 0 END), 0),
           @horas_est    = ISNULL(SUM(estimacion_horas), 0),
           @horas_fin    = ISNULL(SUM(CASE WHEN estado = N'Finalizado' THEN estimacion_horas ELSE 0 END), 0),
           @horas_rest   = ISNULL(SUM(CASE WHEN estado <> N'Finalizado' THEN ISNULL(horas_restantes, estimacion_horas) ELSE 0 END), 0),
           @horas_reales = ISNULL(SUM(horas_reales), 0),
           @mis_tareas   = ISNULL(SUM(CASE WHEN id_responsable = @id_usuario AND estado <> N'Finalizado' THEN 1 ELSE 0 END), 0)
    FROM Kadencia_123.fn_TareasSprint(@id_sprint);

    -- Tareas bloqueadas: tienen un impedimento cuya solución todavía no se aprueba
    SELECT @bloqueadas = COUNT(*)
    FROM Kadencia_123.fn_TareasSprint(@id_sprint) f
    WHERE EXISTS (SELECT 1 FROM Kadencia_123.Impedimento i WHERE i.id_tarea = f.id_tarea AND i.solucion_aprobada = 0);

    SELECT @hist      = COUNT(*),
           @hist_term = ISNULL(SUM(CASE WHEN h.estado = N'Terminada' THEN 1 ELSE 0 END), 0),
           @pts       = ISNULL(SUM(hs.puntos_comprometidos), 0),
           @pts_term  = ISNULL(SUM(CASE WHEN h.estado = N'Terminada' THEN hs.puntos_comprometidos ELSE 0 END), 0)
    FROM Kadencia_123.HistoriaSprint hs
    JOIN Kadencia_123.Historia h ON h.id_historia = hs.id_historia
    WHERE hs.id_sprint = @id_sprint;

    SELECT @imp      = COUNT(*),
           @imp_alta = ISNULL(SUM(CASE WHEN prioridad = N'Alta' THEN 1 ELSE 0 END), 0),
           @imp_venc = ISNULL(SUM(CASE WHEN fecha_limite_solucion IS NOT NULL AND fecha_limite_solucion < SYSDATETIME() THEN 1 ELSE 0 END), 0),
           @mis_imp  = ISNULL(SUM(CASE WHEN reportado_por = @id_usuario THEN 1 ELSE 0 END), 0)
    FROM Kadencia_123.Impedimento
    WHERE id_proyecto = @id_proyecto AND solucion_aprobada = 0;

    SELECT  s.id_sprint, s.id_proyecto, p.codigo AS codigo_proyecto, p.nombre AS nombre_proyecto,
            s.numero, s.nombre, s.estado, s.fecha_inicio, s.fecha_fin,
            DATEDIFF(DAY, @ini, @fin) + 1 AS dias_total,
            CASE WHEN @hoy < @ini THEN 0
                 WHEN @hoy > @fin THEN DATEDIFF(DAY, @ini, @fin) + 1
                 ELSE DATEDIFF(DAY, @ini, @hoy) + 1 END AS dia_actual,
            @tareas AS tareas_total, @tareas_fin AS tareas_finalizadas, @bloqueadas AS tareas_bloqueadas,
            @horas_est AS horas_estimadas, @horas_fin AS horas_finalizadas, @horas_rest AS horas_restantes, @horas_reales AS horas_reales,
            CAST(CASE WHEN @horas_est > 0 THEN @horas_fin * 100.0 / @horas_est ELSE 0 END AS DECIMAL(5,1)) AS pct_avance,
            @hist AS historias_total, @hist_term AS historias_terminadas, @pts AS puntos_total, @pts_term AS puntos_terminados,
            @imp AS impedimentos_vigentes, @imp_alta AS impedimentos_alta, @imp_venc AS impedimentos_vencidos,
            @mis_tareas AS mis_tareas_abiertas, @mis_imp AS mis_impedimentos
    FROM Kadencia_123.Sprint s
    JOIN Kadencia_123.Proyecto p ON p.id_proyecto = s.id_proyecto
    WHERE s.id_sprint = @id_sprint;
END
GO

-- Tareas por estado (siempre los 4 estados, aunque alguno tenga 0): coincide con las columnas del Tablero
CREATE OR ALTER PROCEDURE Kadencia_123.sp_DashboardTareasPorEstado
    @id_sprint  INT,
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF Kadencia_123.fn_DashboardPuedeVer(@id_sprint, @id_usuario, @es_gestion) = 0 RETURN;

    SELECT e.estado, COUNT(t.id_tarea) AS cantidad, ISNULL(SUM(t.estimacion_horas), 0) AS horas
    FROM (VALUES (N'Pendiente', 1), (N'En progreso', 2), (N'En revisión', 3), (N'Finalizado', 4)) e (estado, orden)
    LEFT JOIN Kadencia_123.fn_TareasSprint(@id_sprint) t ON t.estado = e.estado
    GROUP BY e.estado, e.orden
    ORDER BY e.orden;
END
GO

-- Burndown: una fila por día del Sprint, con las horas restantes ideales y reales
CREATE OR ALTER PROCEDURE Kadencia_123.sp_DashboardBurndown
    @id_sprint  INT,
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF Kadencia_123.fn_DashboardPuedeVer(@id_sprint, @id_usuario, @es_gestion) = 0 RETURN;

    DECLARE @ini DATE, @fin DATE, @hoy DATE = CAST(SYSDATETIME() AS DATE), @total INT, @dias INT;
    SELECT @ini = fecha_inicio, @fin = fecha_fin FROM Kadencia_123.Sprint WHERE id_sprint = @id_sprint;
    SET @dias = DATEDIFF(DAY, @ini, @fin);

    SELECT @total = ISNULL(SUM(estimacion_horas), 0) FROM Kadencia_123.fn_TareasSprint(@id_sprint);

    -- Horas finalizadas por día (lo que el Tablero registró en fecha_entrega_real)
    DECLARE @finalizadas TABLE (fecha DATE NOT NULL, horas INT NOT NULL);
    INSERT INTO @finalizadas (fecha, horas)
    SELECT CAST(fecha_entrega_real AS DATE), SUM(estimacion_horas)
    FROM Kadencia_123.fn_TareasSprint(@id_sprint)
    WHERE estado = N'Finalizado' AND fecha_entrega_real IS NOT NULL
    GROUP BY CAST(fecha_entrega_real AS DATE);

    ;WITH dias AS (
        SELECT @ini AS fecha, 0 AS n
        UNION ALL
        SELECT DATEADD(DAY, 1, fecha), n + 1 FROM dias WHERE n < @dias
    )
    SELECT  d.fecha,
            d.n + 1 AS dia,
            CAST(CASE WHEN @dias = 0 THEN 0 ELSE @total * (1.0 - d.n * 1.0 / @dias) END AS DECIMAL(7,1)) AS restante_ideal,
            CASE WHEN d.fecha <= @hoy
                 THEN CAST(@total - ISNULL((SELECT SUM(f.horas) FROM @finalizadas f WHERE f.fecha <= d.fecha), 0) AS DECIMAL(7,1))
                 END AS restante_real
    FROM dias d
    ORDER BY d.n
    OPTION (MAXRECURSION 1000);
END
GO

-- Horas asignadas y finalizadas por integrante
CREATE OR ALTER PROCEDURE Kadencia_123.sp_DashboardCarga
    @id_sprint  INT,
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF Kadencia_123.fn_DashboardPuedeVer(@id_sprint, @id_usuario, @es_gestion) = 0 RETURN;

    SELECT  t.id_responsable AS id_usuario,
            ISNULL(u.nombre, N'Sin responsable') AS nombre,
            COUNT(*) AS tareas,
            ISNULL(SUM(CASE WHEN t.estado = N'Finalizado' THEN 1 ELSE 0 END), 0) AS tareas_finalizadas,
            ISNULL(SUM(t.estimacion_horas), 0) AS horas_asignadas,
            ISNULL(SUM(CASE WHEN t.estado = N'Finalizado' THEN t.estimacion_horas ELSE 0 END), 0) AS horas_finalizadas
    FROM Kadencia_123.fn_TareasSprint(@id_sprint) t
    LEFT JOIN Kadencia_123.Usuario u ON u.id_usuario = t.id_responsable
    GROUP BY t.id_responsable, u.nombre
    ORDER BY CASE WHEN t.id_responsable IS NULL THEN 1 ELSE 0 END, horas_asignadas DESC, u.nombre;
END
GO

-- Avance por historia del Sprint
CREATE OR ALTER PROCEDURE Kadencia_123.sp_DashboardHistorias
    @id_sprint  INT,
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF Kadencia_123.fn_DashboardPuedeVer(@id_sprint, @id_usuario, @es_gestion) = 0 RETURN;

    SELECT  h.id_historia, h.codigo, h.quiero AS titulo, h.estado, hs.puntos_comprometidos AS puntos,
            COUNT(t.id_tarea) AS tareas,
            ISNULL(SUM(CASE WHEN t.estado = N'Finalizado' THEN 1 ELSE 0 END), 0) AS tareas_finalizadas,
            ISNULL(SUM(t.estimacion_horas), 0) AS horas,
            ISNULL(SUM(CASE WHEN t.estado = N'Finalizado' THEN t.estimacion_horas ELSE 0 END), 0) AS horas_finalizadas
    FROM Kadencia_123.HistoriaSprint hs
    JOIN Kadencia_123.Historia h ON h.id_historia = hs.id_historia
    LEFT JOIN Kadencia_123.Tarea t ON t.id_historia = h.id_historia
    WHERE hs.id_sprint = @id_sprint
    GROUP BY h.id_historia, h.codigo, h.quiero, h.estado, hs.puntos_comprometidos, h.orden_backlog
    ORDER BY h.orden_backlog, h.codigo;
END
GO

-- Resumen del proyecto al que pertenece el Sprint (una fila)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_DashboardProyecto
    @id_sprint  INT,
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF Kadencia_123.fn_DashboardPuedeVer(@id_sprint, @id_usuario, @es_gestion) = 0 RETURN;

    DECLARE @p INT;
    SELECT @p = id_proyecto FROM Kadencia_123.Sprint WHERE id_sprint = @id_sprint;

    SELECT
        (SELECT COUNT(*) FROM Kadencia_123.Historia WHERE id_proyecto = @p AND activo = 1) AS historias_total,
        (SELECT COUNT(*) FROM Kadencia_123.Historia WHERE id_proyecto = @p AND activo = 1 AND estado = N'Terminada') AS historias_terminadas,
        ISNULL((SELECT SUM(estimacion_puntos) FROM Kadencia_123.Historia WHERE id_proyecto = @p AND activo = 1), 0) AS puntos_total,
        ISNULL((SELECT SUM(estimacion_puntos) FROM Kadencia_123.Historia WHERE id_proyecto = @p AND activo = 1 AND estado = N'Terminada'), 0) AS puntos_terminados,
        (SELECT COUNT(*) FROM Kadencia_123.Sprint WHERE id_proyecto = @p) AS sprints_total,
        (SELECT COUNT(*) FROM Kadencia_123.Sprint WHERE id_proyecto = @p AND estado = N'Cerrado') AS sprints_cerrados,
        -- velocidad: puntos terminados por Sprint cerrado, en promedio
        CAST(ISNULL((SELECT AVG(x.pts * 1.0)
                     FROM (SELECT s.id_sprint,
                                  SUM(CASE WHEN h.estado = N'Terminada' THEN hs.puntos_comprometidos ELSE 0 END) AS pts
                           FROM Kadencia_123.Sprint s
                           LEFT JOIN Kadencia_123.HistoriaSprint hs ON hs.id_sprint = s.id_sprint
                           LEFT JOIN Kadencia_123.Historia h ON h.id_historia = hs.id_historia
                           WHERE s.id_proyecto = @p AND s.estado = N'Cerrado'
                           GROUP BY s.id_sprint) x), 0) AS DECIMAL(6,1)) AS velocidad;
END
GO

-- Las tareas abiertas del usuario en este Sprint (para su vista de inicio)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_DashboardMisTareas
    @id_sprint  INT,
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;
    IF Kadencia_123.fn_DashboardPuedeVer(@id_sprint, @id_usuario, @es_gestion) = 0 RETURN;

    SELECT  t.id_tarea, t.codigo, t.titulo, h.codigo AS codigo_historia, t.estado,
            t.estimacion_horas, t.horas_restantes, t.fecha_entrega,
            CAST(CASE WHEN EXISTS (SELECT 1 FROM Kadencia_123.Impedimento i
                                   WHERE i.id_tarea = t.id_tarea AND i.solucion_aprobada = 0)
                      THEN 1 ELSE 0 END AS BIT) AS bloqueada
    FROM Kadencia_123.fn_TareasSprint(@id_sprint) t
    JOIN Kadencia_123.Historia h ON h.id_historia = t.id_historia
    WHERE t.id_responsable = @id_usuario AND t.estado <> N'Finalizado'
    ORDER BY CASE WHEN t.fecha_entrega IS NULL THEN 1 ELSE 0 END, t.fecha_entrega, t.codigo;
END
GO

/* ---------------------------- Prueba rápida ----------------------------
   EXEC Kadencia_123.sp_ListarSprintsDashboard @id_usuario = 1, @es_gestion = 1;
   EXEC Kadencia_123.sp_DashboardResumen        @id_sprint = 7, @id_usuario = 1, @es_gestion = 1;
   EXEC Kadencia_123.sp_DashboardTareasPorEstado @id_sprint = 7, @id_usuario = 1, @es_gestion = 1;
   EXEC Kadencia_123.sp_DashboardBurndown       @id_sprint = 7, @id_usuario = 1, @es_gestion = 1;
   -- Contraste con el Tablero: la suma de "cantidad" debe ser igual a tareas_total del resumen
   SELECT * FROM Kadencia_123.vw_AvanceSprint WHERE id_sprint = 7;
   ---------------------------------------------------------------------- */
