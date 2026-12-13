/* =====================================================================
   HU-09 · Impedimentos
   "Como Scrum Master, quiero registrar impedimentos para dar seguimiento a bloqueos."
   Procedimientos almacenados sobre las tablas que YA existen:
     Impedimento, Proyecto, ProyectoMiembro, Historia, Tarea, Usuario, HistorialCambio
   No se crea ni se modifica ninguna tabla.

   Reglas de la base que se respetan:
     ck_imp_estado     -> 'Abierto', 'En atención' o 'Resuelto'
     ck_imp_prioridad  -> 'Alta', 'Media' o 'Baja'
     ck_imp_solucion   -> un impedimento 'Resuelto' exige solución
     ck_imp_aprobacion -> solucion_aprobada = 1 solo si está 'Resuelto' y trae aprobado_por y aprobado_en

   Ciclo de vida:
     Abierto -> En atención (se asigna un responsable) -> Resuelto (con solución y fecha)
     -> solución aprobada (el bloqueo termina). Mientras la solución NO esté aprobada, la
     tarea ligada sigue "bloqueada" y no se puede finalizar (HU-07 y HU-08 usan solucion_aprobada = 0).
     Si la solución no sirvió, se reabre y vuelve a "En atención".

   Quién puede qué (los bits @es_gestor y @es_gestion los calcula la API con el rol del token):
     @es_gestor  = Scrum Master, Administrador o SuperUsuario
     @es_gestion = además, Product Owner
     - Registrar: integrantes del proyecto (o un gestor).
     - Editar: gestor siempre; quien lo reportó mientras siga 'Abierto'.
     - Asignar responsable: gestor.
     - Resolver: gestor o el responsable de atención.
     - Aprobar solución / reabrir: gestión (SM, PO, Admin) o quien lo reportó.

   Los impedimentos que nacen en la Daily Scrum (HU-13) llegan a esta misma tabla; aquí se
   reconocen porque el texto, la persona y el día coinciden con su actualización de la Daily.

   Todos los procedimientos que modifican datos responden SELECT exito, mensaje, id.
   La HistorialCambio guarda cada movimiento (entidad 'Impedimento').
   ===================================================================== */

USE tiusr31pl_Kadencia;
GO

/* --------------------------- Función auxiliar --------------------------- */

-- Impedimentos de un proyecto con los datos que muestra la pantalla
CREATE OR ALTER FUNCTION Kadencia_123.fn_ImpedimentosProyecto (@id_proyecto INT)
RETURNS TABLE
AS
RETURN
(
    SELECT  i.id_impedimento,
            i.id_proyecto,
            p.codigo                                         AS codigo_proyecto,
            i.id_historia,
            h.codigo                                         AS codigo_historia,
            h.quiero                                         AS titulo_historia,
            i.id_tarea,
            t.codigo                                         AS codigo_tarea,
            t.titulo                                         AS titulo_tarea,
            i.descripcion,
            i.prioridad,
            i.estado,
            i.reportado_por                                  AS id_reportado_por,
            ur.nombre                                        AS reportado_por,
            i.responsable_atencion                           AS id_responsable,
            ua.nombre                                        AS responsable,
            i.fecha_reporte,
            i.fecha_limite_solucion                          AS fecha_limite,
            i.solucion,
            i.fecha_solucion,
            CAST(i.solucion_aprobada AS BIT)                 AS solucion_aprobada,
            uap.nombre                                       AS aprobado_por,
            i.aprobado_en,
            DATEDIFF(DAY, i.fecha_reporte, ISNULL(i.fecha_solucion, SYSDATETIME())) AS dias_abierto,
            CAST(CASE WHEN i.solucion_aprobada = 0 AND i.fecha_limite_solucion IS NOT NULL
                       AND i.fecha_limite_solucion < SYSDATETIME() THEN 1 ELSE 0 END AS BIT) AS vencido,
            dd.id_daily,
            dd.id_sprint                                     AS id_sprint_daily,
            dd.fecha                                         AS fecha_daily
    FROM Kadencia_123.Impedimento i
    JOIN Kadencia_123.Proyecto p ON p.id_proyecto = i.id_proyecto
    LEFT JOIN Kadencia_123.Historia h ON h.id_historia = i.id_historia
    LEFT JOIN Kadencia_123.Tarea    t ON t.id_tarea    = i.id_tarea
    LEFT JOIN Kadencia_123.Usuario ur  ON ur.id_usuario  = i.reportado_por
    LEFT JOIN Kadencia_123.Usuario ua  ON ua.id_usuario  = i.responsable_atencion
    LEFT JOIN Kadencia_123.Usuario uap ON uap.id_usuario = i.aprobado_por
    -- ¿Nació en una Daily? Mismo proyecto, misma persona, mismo texto y el mismo día de la Daily
    OUTER APPLY (SELECT TOP (1) d.id_daily, d.id_sprint, d.fecha
                 FROM Kadencia_123.DailyActualizacion da
                 JOIN Kadencia_123.Daily  d ON d.id_daily  = da.id_daily
                 JOIN Kadencia_123.Sprint s ON s.id_sprint = d.id_sprint
                 WHERE s.id_proyecto = i.id_proyecto
                   AND da.id_usuario = i.reportado_por
                   AND da.impedimento = i.descripcion
                   AND d.fecha = CAST(i.fecha_reporte AS DATE)
                 ORDER BY da.enviado_en DESC) dd
    WHERE i.id_proyecto = @id_proyecto
);
GO

/* ------------------------------ Consultas ------------------------------ */

-- Proyectos con impedimentos. El equipo solo ve los suyos; la gestión ve todos.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarProyectosImpedimentos
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT  p.id_proyecto,
            p.codigo,
            p.nombre,
            p.estado,
            ISNULL(pm.rol_proyecto, CASE WHEN @es_gestion = 1 THEN N'Gestión' ELSE N'' END) AS mi_rol,
            (SELECT COUNT(*) FROM Kadencia_123.Impedimento i
              WHERE i.id_proyecto = p.id_proyecto AND i.solucion_aprobada = 0)              AS vigentes
    FROM Kadencia_123.Proyecto p
    LEFT JOIN Kadencia_123.ProyectoMiembro pm ON pm.id_proyecto = p.id_proyecto AND pm.id_usuario = @id_usuario
    WHERE p.activo = 1
      AND (@es_gestion = 1 OR pm.id_usuario IS NOT NULL)
    ORDER BY CASE p.estado WHEN N'Cerrado' THEN 1 ELSE 0 END, p.nombre;
END
GO

-- Todos los impedimentos del proyecto (los bloqueos vigentes primero)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarImpedimentos
    @id_proyecto INT,
    @id_usuario  INT,
    @es_gestion  BIT
AS
BEGIN
    SET NOCOUNT ON;

    IF @es_gestion = 0 AND NOT EXISTS (SELECT 1 FROM Kadencia_123.ProyectoMiembro
                                       WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario)
        RETURN;

    SELECT *
    FROM Kadencia_123.fn_ImpedimentosProyecto(@id_proyecto)
    ORDER BY CASE WHEN solucion_aprobada = 0 THEN 0 ELSE 1 END,
             CASE prioridad WHEN N'Alta' THEN 1 WHEN N'Media' THEN 2 ELSE 3 END,
             fecha_reporte DESC;
END
GO

-- Impedimentos que importan a un Sprint: los bloqueos vigentes y los reportados en sus fechas
-- (se usa en la Daily Scrum)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarImpedimentosSprint
    @id_sprint  INT,
    @id_usuario INT,
    @es_gestion BIT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @id_proyecto INT, @ini DATE, @fin DATE;
    SELECT @id_proyecto = id_proyecto, @ini = fecha_inicio, @fin = fecha_fin
    FROM Kadencia_123.Sprint WHERE id_sprint = @id_sprint;

    IF @id_proyecto IS NULL RETURN;
    IF @es_gestion = 0 AND NOT EXISTS (SELECT 1 FROM Kadencia_123.ProyectoMiembro
                                       WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario)
        RETURN;

    SELECT *
    FROM Kadencia_123.fn_ImpedimentosProyecto(@id_proyecto)
    WHERE solucion_aprobada = 0 OR CAST(fecha_reporte AS DATE) BETWEEN @ini AND @fin
    ORDER BY CASE WHEN solucion_aprobada = 0 THEN 0 ELSE 1 END,
             CASE prioridad WHEN N'Alta' THEN 1 WHEN N'Media' THEN 2 ELSE 3 END,
             fecha_reporte DESC;
END
GO

-- Historias del proyecto que están (o estuvieron) en un Sprint y siguen abiertas
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarHistoriasImpedimento
    @id_proyecto INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT h.id_historia, h.codigo, h.quiero AS titulo, h.estado
    FROM Kadencia_123.Historia h
    WHERE h.id_proyecto = @id_proyecto
      AND h.activo = 1
      AND h.estado <> N'Terminada'
      AND EXISTS (SELECT 1 FROM Kadencia_123.HistoriaSprint hs WHERE hs.id_historia = h.id_historia)
    ORDER BY h.orden_backlog, h.codigo;
END
GO

-- Tareas que todavía se pueden bloquear (no finalizadas) de esas historias
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarTareasImpedimento
    @id_proyecto INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT t.id_tarea, t.codigo, t.titulo, t.id_historia, t.estado
    FROM Kadencia_123.Tarea t
    JOIN Kadencia_123.Historia h ON h.id_historia = t.id_historia
    WHERE h.id_proyecto = @id_proyecto
      AND h.activo = 1
      AND h.estado <> N'Terminada'
      AND t.estado <> N'Finalizado'
    ORDER BY h.orden_backlog, h.codigo, t.codigo;
END
GO

-- Integrantes del proyecto que pueden atender un impedimento
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarResponsablesImpedimento
    @id_proyecto INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT u.id_usuario, u.nombre, pm.rol_proyecto
    FROM Kadencia_123.ProyectoMiembro pm
    JOIN Kadencia_123.Usuario u ON u.id_usuario = pm.id_usuario
    WHERE pm.id_proyecto = @id_proyecto AND u.activo = 1
    ORDER BY CASE pm.rol_proyecto WHEN N'Scrum Master' THEN 0 WHEN N'Product Owner' THEN 1 WHEN N'Developer' THEN 2 ELSE 3 END,
             u.nombre;
END
GO

/* ------------------------------ Cambios ------------------------------ */

-- Registra un impedimento. Si nadie lo asigna, lo atiende el Scrum Master del proyecto.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_RegistrarImpedimento
    @id_proyecto    INT,
    @descripcion    NVARCHAR(MAX),
    @prioridad      NVARCHAR(10),
    @id_historia    INT = NULL,
    @id_tarea       INT = NULL,
    @fecha_limite   DATE = NULL,
    @id_responsable INT = NULL,
    @id_usuario     INT,
    @es_gestor      BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado_proyecto NVARCHAR(20), @id_imp INT, @estado NVARCHAR(20) = N'Abierto';
    DECLARE @historia_tarea INT, @proyecto_tarea INT, @estado_tarea NVARCHAR(20), @codigo_tarea NVARCHAR(10);
    DECLARE @hoy DATE = CAST(SYSDATETIME() AS DATE);

    SET @descripcion = LTRIM(RTRIM(ISNULL(@descripcion, N'')));
    SET @prioridad   = LTRIM(RTRIM(ISNULL(@prioridad, N'')));

    SELECT @estado_proyecto = estado FROM Kadencia_123.Proyecto WHERE id_proyecto = @id_proyecto AND activo = 1;

    IF @estado_proyecto IS NULL
        BEGIN SELECT 0 AS exito, N'El proyecto no existe o está inactivo.' AS mensaje, 0 AS id; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje, 0 AS id; RETURN; END
    IF @es_gestor = 0 AND NOT EXISTS (SELECT 1 FROM Kadencia_123.ProyectoMiembro WHERE id_proyecto = @id_proyecto AND id_usuario = @id_usuario)
        BEGIN SELECT 0 AS exito, N'Solo los integrantes del proyecto pueden reportar impedimentos.' AS mensaje, 0 AS id; RETURN; END
    IF LEN(@descripcion) < 5
        BEGIN SELECT 0 AS exito, N'Describe el impedimento (mínimo 5 caracteres).' AS mensaje, 0 AS id; RETURN; END
    IF LEN(@descripcion) > 2000
        BEGIN SELECT 0 AS exito, N'La descripción no puede pasar de 2000 caracteres.' AS mensaje, 0 AS id; RETURN; END
    IF @prioridad NOT IN (N'Alta', N'Media', N'Baja')
        BEGIN SELECT 0 AS exito, N'La prioridad es obligatoria: Alta, Media o Baja.' AS mensaje, 0 AS id; RETURN; END
    IF @fecha_limite IS NOT NULL AND @fecha_limite < @hoy
        BEGIN SELECT 0 AS exito, N'La fecha límite no puede ser anterior a hoy.' AS mensaje, 0 AS id; RETURN; END

    -- Tarea e historia afectadas (opcionales, pero coherentes entre sí y con el proyecto)
    IF @id_tarea IS NOT NULL
    BEGIN
        SELECT @historia_tarea = t.id_historia, @proyecto_tarea = h.id_proyecto, @estado_tarea = t.estado, @codigo_tarea = t.codigo
        FROM Kadencia_123.Tarea t JOIN Kadencia_123.Historia h ON h.id_historia = t.id_historia
        WHERE t.id_tarea = @id_tarea;

        IF @historia_tarea IS NULL OR @proyecto_tarea <> @id_proyecto
            BEGIN SELECT 0 AS exito, N'La tarea no existe en este proyecto.' AS mensaje, 0 AS id; RETURN; END
        IF @id_historia IS NOT NULL AND @id_historia <> @historia_tarea
            BEGIN SELECT 0 AS exito, N'La tarea no pertenece a esa historia.' AS mensaje, 0 AS id; RETURN; END
        IF @estado_tarea = N'Finalizado'
            BEGIN SELECT 0 AS exito, CONCAT(@codigo_tarea, N' ya está finalizada: no puede tener un impedimento.') AS mensaje, 0 AS id; RETURN; END
        SET @id_historia = @historia_tarea;
    END
    ELSE IF @id_historia IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM Kadencia_123.Historia WHERE id_historia = @id_historia AND id_proyecto = @id_proyecto AND activo = 1)
        BEGIN SELECT 0 AS exito, N'La historia no existe en este proyecto.' AS mensaje, 0 AS id; RETURN; END

    -- Responsable de atención: solo la gestión puede elegirlo; si no, el Scrum Master del proyecto
    IF @es_gestor = 0 SET @id_responsable = NULL;
    IF @id_responsable IS NOT NULL
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM Kadencia_123.ProyectoMiembro pm JOIN Kadencia_123.Usuario u ON u.id_usuario = pm.id_usuario
                       WHERE pm.id_proyecto = @id_proyecto AND pm.id_usuario = @id_responsable AND u.activo = 1)
            BEGIN SELECT 0 AS exito, N'El responsable debe ser un integrante activo del proyecto.' AS mensaje, 0 AS id; RETURN; END
        SET @estado = N'En atención';
    END
    ELSE
        SELECT TOP (1) @id_responsable = pm.id_usuario
        FROM Kadencia_123.ProyectoMiembro pm JOIN Kadencia_123.Usuario u ON u.id_usuario = pm.id_usuario
        WHERE pm.id_proyecto = @id_proyecto AND pm.rol_proyecto = N'Scrum Master' AND u.activo = 1
        ORDER BY pm.asignado_en;

    BEGIN TRAN;

    INSERT INTO Kadencia_123.Impedimento (id_proyecto, id_historia, id_tarea, descripcion, reportado_por, responsable_atencion,
                                          prioridad, estado, solucion, fecha_reporte, fecha_limite_solucion, fecha_solucion,
                                          solucion_aprobada, aprobado_por, aprobado_en)
    VALUES (@id_proyecto, @id_historia, @id_tarea, @descripcion, @id_usuario, @id_responsable,
            @prioridad, @estado, NULL, SYSDATETIME(), CAST(@fecha_limite AS DATETIME2(0)), NULL,
            0, NULL, NULL);
    SET @id_imp = SCOPE_IDENTITY();

    INSERT INTO Kadencia_123.HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Impedimento', @id_imp, N'Registrar',
            CONCAT(N'Prioridad ', @prioridad, N' · ', LEFT(@descripcion, 200)), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito,
           CONCAT(N'Impedimento IMP-', RIGHT(CONCAT(N'00', @id_imp), CASE WHEN @id_imp < 100 THEN 2 ELSE LEN(CAST(@id_imp AS NVARCHAR(10))) END),
                  N' registrado.',
                  CASE WHEN @id_tarea IS NOT NULL THEN CONCAT(N' La tarea ', @codigo_tarea, N' queda bloqueada hasta que se apruebe la solución.') ELSE N'' END) AS mensaje,
           @id_imp AS id;
END
GO

-- Corrige descripción, prioridad, historia/tarea o fecha límite
CREATE OR ALTER PROCEDURE Kadencia_123.sp_EditarImpedimento
    @id_impedimento INT,
    @descripcion    NVARCHAR(MAX),
    @prioridad      NVARCHAR(10),
    @id_historia    INT = NULL,
    @id_tarea       INT = NULL,
    @fecha_limite   DATE = NULL,
    @id_usuario     INT,
    @es_gestor      BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_proyecto INT, @estado NVARCHAR(20), @aprobada BIT, @reporto INT, @estado_proyecto NVARCHAR(20);
    DECLARE @historia_tarea INT, @proyecto_tarea INT, @estado_tarea NVARCHAR(20), @codigo_tarea NVARCHAR(10);
    DECLARE @hoy DATE = CAST(SYSDATETIME() AS DATE);

    SET @descripcion = LTRIM(RTRIM(ISNULL(@descripcion, N'')));
    SET @prioridad   = LTRIM(RTRIM(ISNULL(@prioridad, N'')));

    SELECT @id_proyecto = i.id_proyecto, @estado = i.estado, @aprobada = i.solucion_aprobada, @reporto = i.reportado_por,
           @estado_proyecto = p.estado
    FROM Kadencia_123.Impedimento i JOIN Kadencia_123.Proyecto p ON p.id_proyecto = i.id_proyecto
    WHERE i.id_impedimento = @id_impedimento;

    IF @id_proyecto IS NULL
        BEGIN SELECT 0 AS exito, N'El impedimento no existe.' AS mensaje, 0 AS id; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje, 0 AS id; RETURN; END
    IF @aprobada = 1
        BEGIN SELECT 0 AS exito, N'La solución de este impedimento ya fue aprobada: no se puede editar.' AS mensaje, 0 AS id; RETURN; END
    IF @es_gestor = 0 AND NOT (@reporto = @id_usuario AND @estado = N'Abierto')
        BEGIN SELECT 0 AS exito, N'Solo el Scrum Master, o quien lo reportó mientras siga abierto, puede editarlo.' AS mensaje, 0 AS id; RETURN; END
    IF LEN(@descripcion) < 5
        BEGIN SELECT 0 AS exito, N'Describe el impedimento (mínimo 5 caracteres).' AS mensaje, 0 AS id; RETURN; END
    IF LEN(@descripcion) > 2000
        BEGIN SELECT 0 AS exito, N'La descripción no puede pasar de 2000 caracteres.' AS mensaje, 0 AS id; RETURN; END
    IF @prioridad NOT IN (N'Alta', N'Media', N'Baja')
        BEGIN SELECT 0 AS exito, N'La prioridad es obligatoria: Alta, Media o Baja.' AS mensaje, 0 AS id; RETURN; END
    IF @fecha_limite IS NOT NULL AND @fecha_limite < @hoy
        AND NOT EXISTS (SELECT 1 FROM Kadencia_123.Impedimento WHERE id_impedimento = @id_impedimento AND CAST(fecha_limite_solucion AS DATE) = @fecha_limite)
        BEGIN SELECT 0 AS exito, N'La fecha límite no puede ser anterior a hoy.' AS mensaje, 0 AS id; RETURN; END

    IF @id_tarea IS NOT NULL
    BEGIN
        SELECT @historia_tarea = t.id_historia, @proyecto_tarea = h.id_proyecto, @estado_tarea = t.estado, @codigo_tarea = t.codigo
        FROM Kadencia_123.Tarea t JOIN Kadencia_123.Historia h ON h.id_historia = t.id_historia
        WHERE t.id_tarea = @id_tarea;

        IF @historia_tarea IS NULL OR @proyecto_tarea <> @id_proyecto
            BEGIN SELECT 0 AS exito, N'La tarea no existe en este proyecto.' AS mensaje, 0 AS id; RETURN; END
        IF @id_historia IS NOT NULL AND @id_historia <> @historia_tarea
            BEGIN SELECT 0 AS exito, N'La tarea no pertenece a esa historia.' AS mensaje, 0 AS id; RETURN; END
        IF @estado_tarea = N'Finalizado'
            AND NOT EXISTS (SELECT 1 FROM Kadencia_123.Impedimento WHERE id_impedimento = @id_impedimento AND id_tarea = @id_tarea)
            BEGIN SELECT 0 AS exito, CONCAT(@codigo_tarea, N' ya está finalizada: no puede tener un impedimento.') AS mensaje, 0 AS id; RETURN; END
        SET @id_historia = @historia_tarea;
    END
    ELSE IF @id_historia IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM Kadencia_123.Historia WHERE id_historia = @id_historia AND id_proyecto = @id_proyecto AND activo = 1)
        BEGIN SELECT 0 AS exito, N'La historia no existe en este proyecto.' AS mensaje, 0 AS id; RETURN; END

    BEGIN TRAN;

    UPDATE Kadencia_123.Impedimento
    SET descripcion = @descripcion, prioridad = @prioridad, id_historia = @id_historia, id_tarea = @id_tarea,
        fecha_limite_solucion = CAST(@fecha_limite AS DATETIME2(0))
    WHERE id_impedimento = @id_impedimento;

    INSERT INTO Kadencia_123.HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Impedimento', @id_impedimento, N'Editar',
            CONCAT(N'Prioridad ', @prioridad, N' · ', LEFT(@descripcion, 200)), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, N'Impedimento actualizado.' AS mensaje, @id_impedimento AS id;
END
GO

-- La gestión asigna quién atiende el impedimento (pasa de "Abierto" a "En atención")
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AsignarResponsableImpedimento
    @id_impedimento INT,
    @id_responsable INT,
    @id_usuario     INT,
    @es_gestor      BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_proyecto INT, @estado NVARCHAR(20), @aprobada BIT, @estado_proyecto NVARCHAR(20), @nombre NVARCHAR(100);

    SELECT @id_proyecto = i.id_proyecto, @estado = i.estado, @aprobada = i.solucion_aprobada, @estado_proyecto = p.estado
    FROM Kadencia_123.Impedimento i JOIN Kadencia_123.Proyecto p ON p.id_proyecto = i.id_proyecto
    WHERE i.id_impedimento = @id_impedimento;

    IF @id_proyecto IS NULL
        BEGIN SELECT 0 AS exito, N'El impedimento no existe.' AS mensaje, 0 AS id; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje, 0 AS id; RETURN; END
    IF @es_gestor = 0
        BEGIN SELECT 0 AS exito, N'Solo el Scrum Master puede asignar al responsable de atención.' AS mensaje, 0 AS id; RETURN; END
    IF @aprobada = 1 OR @estado = N'Resuelto'
        BEGIN SELECT 0 AS exito, N'Este impedimento ya tiene solución. Reábrelo si hay que atenderlo de nuevo.' AS mensaje, 0 AS id; RETURN; END

    SELECT @nombre = u.nombre
    FROM Kadencia_123.ProyectoMiembro pm JOIN Kadencia_123.Usuario u ON u.id_usuario = pm.id_usuario
    WHERE pm.id_proyecto = @id_proyecto AND pm.id_usuario = @id_responsable AND u.activo = 1;

    IF @nombre IS NULL
        BEGIN SELECT 0 AS exito, N'El responsable debe ser un integrante activo del proyecto.' AS mensaje, 0 AS id; RETURN; END

    BEGIN TRAN;

    UPDATE Kadencia_123.Impedimento
    SET responsable_atencion = @id_responsable,
        estado = N'En atención'
    WHERE id_impedimento = @id_impedimento;

    INSERT INTO Kadencia_123.HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Impedimento', @id_impedimento, N'Asignar', CONCAT(N'Lo atiende ', @nombre), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, CONCAT(N'Ahora lo atiende ', @nombre, N'.') AS mensaje, @id_impedimento AS id;
END
GO

-- Registra la solución. El bloqueo termina cuando la solución se aprueba (aquí mismo o con sp_AprobarSolucionImpedimento).
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ResolverImpedimento
    @id_impedimento INT,
    @solucion       NVARCHAR(MAX),
    @fecha_solucion DATE,
    @aprobar        BIT,
    @id_usuario     INT,
    @es_gestor      BIT,
    @es_gestion     BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(20), @responsable INT, @reporto INT, @fecha_reporte DATE, @estado_proyecto NVARCHAR(20), @id_tarea INT;
    DECLARE @hoy DATE = CAST(SYSDATETIME() AS DATE), @aprobada BIT = 0;

    SET @solucion = LTRIM(RTRIM(ISNULL(@solucion, N'')));

    SELECT @estado = i.estado, @responsable = i.responsable_atencion, @reporto = i.reportado_por,
           @fecha_reporte = CAST(i.fecha_reporte AS DATE), @estado_proyecto = p.estado, @id_tarea = i.id_tarea
    FROM Kadencia_123.Impedimento i JOIN Kadencia_123.Proyecto p ON p.id_proyecto = i.id_proyecto
    WHERE i.id_impedimento = @id_impedimento;

    IF @estado IS NULL
        BEGIN SELECT 0 AS exito, N'El impedimento no existe.' AS mensaje, 0 AS id; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje, 0 AS id; RETURN; END
    IF @es_gestor = 0 AND ISNULL(@responsable, 0) <> @id_usuario
        BEGIN SELECT 0 AS exito, N'Solo el Scrum Master o el responsable de atención pueden registrar la solución.' AS mensaje, 0 AS id; RETURN; END
    IF @estado = N'Resuelto'
        BEGIN SELECT 0 AS exito, N'Este impedimento ya tiene una solución registrada.' AS mensaje, 0 AS id; RETURN; END
    IF LEN(@solucion) < 5
        BEGIN SELECT 0 AS exito, N'Describe la solución aplicada (mínimo 5 caracteres).' AS mensaje, 0 AS id; RETURN; END
    IF @fecha_solucion IS NULL
        BEGIN SELECT 0 AS exito, N'La fecha de solución es obligatoria.' AS mensaje, 0 AS id; RETURN; END
    IF @fecha_solucion > @hoy
        BEGIN SELECT 0 AS exito, N'La fecha de solución no puede ser futura.' AS mensaje, 0 AS id; RETURN; END
    IF @fecha_solucion < @fecha_reporte
        BEGIN SELECT 0 AS exito, CONCAT(N'La fecha de solución no puede ser anterior al reporte (', CONVERT(NVARCHAR(10), @fecha_reporte, 103), N').') AS mensaje, 0 AS id; RETURN; END

    -- Solo la gestión (o quien lo reportó) puede aprobar de una vez
    IF @aprobar = 1 AND (@es_gestion = 1 OR @reporto = @id_usuario) SET @aprobada = 1;

    BEGIN TRAN;

    UPDATE Kadencia_123.Impedimento
    SET estado = N'Resuelto',
        solucion = @solucion,
        fecha_solucion = CAST(@fecha_solucion AS DATETIME2(0)),
        responsable_atencion = ISNULL(responsable_atencion, @id_usuario),
        solucion_aprobada = @aprobada,
        aprobado_por = CASE WHEN @aprobada = 1 THEN @id_usuario ELSE NULL END,
        aprobado_en  = CASE WHEN @aprobada = 1 THEN SYSDATETIME() ELSE NULL END
    WHERE id_impedimento = @id_impedimento;

    INSERT INTO Kadencia_123.HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Impedimento', @id_impedimento, N'Resolver', LEFT(@solucion, 400), SYSDATETIME());
    IF @aprobada = 1
        INSERT INTO Kadencia_123.HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
        VALUES (@id_usuario, N'Impedimento', @id_impedimento, N'Aprobar solución', N'Aprobada al registrarla', SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito,
           CASE WHEN @aprobada = 1 THEN N'Solución registrada y aprobada: el bloqueo terminó.'
                ELSE N'Solución registrada. El bloqueo sigue vigente hasta que se apruebe la solución.' END AS mensaje,
           @id_impedimento AS id;
END
GO

-- Aprueba la solución: ahí termina el bloqueo y la tarea ligada puede finalizarse
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AprobarSolucionImpedimento
    @id_impedimento INT,
    @id_usuario     INT,
    @es_gestion     BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(20), @aprobada BIT, @reporto INT, @estado_proyecto NVARCHAR(20), @id_tarea INT, @codigo_tarea NVARCHAR(10);

    SELECT @estado = i.estado, @aprobada = i.solucion_aprobada, @reporto = i.reportado_por,
           @estado_proyecto = p.estado, @id_tarea = i.id_tarea
    FROM Kadencia_123.Impedimento i JOIN Kadencia_123.Proyecto p ON p.id_proyecto = i.id_proyecto
    WHERE i.id_impedimento = @id_impedimento;

    IF @estado IS NULL
        BEGIN SELECT 0 AS exito, N'El impedimento no existe.' AS mensaje, 0 AS id; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje, 0 AS id; RETURN; END
    IF @es_gestion = 0 AND ISNULL(@reporto, 0) <> @id_usuario
        BEGIN SELECT 0 AS exito, N'Solo la gestión del proyecto, o quien reportó el impedimento, puede aprobar la solución.' AS mensaje, 0 AS id; RETURN; END
    IF @estado <> N'Resuelto'
        BEGIN SELECT 0 AS exito, N'Primero hay que registrar la solución.' AS mensaje, 0 AS id; RETURN; END
    IF @aprobada = 1
        BEGIN SELECT 0 AS exito, N'La solución ya estaba aprobada.' AS mensaje, 0 AS id; RETURN; END

    BEGIN TRAN;

    UPDATE Kadencia_123.Impedimento
    SET solucion_aprobada = 1, aprobado_por = @id_usuario, aprobado_en = SYSDATETIME()
    WHERE id_impedimento = @id_impedimento;

    INSERT INTO Kadencia_123.HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Impedimento', @id_impedimento, N'Aprobar solución', N'La solución fue aprobada', SYSDATETIME());

    COMMIT;

    SELECT @codigo_tarea = codigo FROM Kadencia_123.Tarea
    WHERE id_tarea = @id_tarea
      AND NOT EXISTS (SELECT 1 FROM Kadencia_123.Impedimento x WHERE x.id_tarea = @id_tarea AND x.solucion_aprobada = 0);

    SELECT 1 AS exito,
           CONCAT(N'Solución aprobada: el bloqueo terminó.',
                  CASE WHEN @codigo_tarea IS NOT NULL THEN CONCAT(N' La tarea ', @codigo_tarea, N' ya no está bloqueada.') ELSE N'' END) AS mensaje,
           @id_impedimento AS id;
END
GO

-- La solución no sirvió: vuelve a "En atención" y se borra la solución registrada
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ReabrirImpedimento
    @id_impedimento INT,
    @id_usuario     INT,
    @es_gestion     BIT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @estado NVARCHAR(20), @aprobada BIT, @reporto INT, @estado_proyecto NVARCHAR(20), @solucion NVARCHAR(MAX);

    SELECT @estado = i.estado, @aprobada = i.solucion_aprobada, @reporto = i.reportado_por,
           @estado_proyecto = p.estado, @solucion = i.solucion
    FROM Kadencia_123.Impedimento i JOIN Kadencia_123.Proyecto p ON p.id_proyecto = i.id_proyecto
    WHERE i.id_impedimento = @id_impedimento;

    IF @estado IS NULL
        BEGIN SELECT 0 AS exito, N'El impedimento no existe.' AS mensaje, 0 AS id; RETURN; END
    IF @estado_proyecto = N'Cerrado'
        BEGIN SELECT 0 AS exito, N'El proyecto está cerrado: queda en solo lectura.' AS mensaje, 0 AS id; RETURN; END
    IF @es_gestion = 0 AND ISNULL(@reporto, 0) <> @id_usuario
        BEGIN SELECT 0 AS exito, N'Solo la gestión del proyecto, o quien reportó el impedimento, puede reabrirlo.' AS mensaje, 0 AS id; RETURN; END
    IF @estado <> N'Resuelto'
        BEGIN SELECT 0 AS exito, N'Solo se reabre un impedimento que ya tiene solución.' AS mensaje, 0 AS id; RETURN; END
    IF @aprobada = 1
        BEGIN SELECT 0 AS exito, N'La solución ya fue aprobada: si el problema volvió, registra un impedimento nuevo.' AS mensaje, 0 AS id; RETURN; END

    BEGIN TRAN;

    UPDATE Kadencia_123.Impedimento
    SET estado = N'En atención', solucion = NULL, fecha_solucion = NULL,
        solucion_aprobada = 0, aprobado_por = NULL, aprobado_en = NULL
    WHERE id_impedimento = @id_impedimento;

    INSERT INTO Kadencia_123.HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Impedimento', @id_impedimento, N'Reabrir',
            CONCAT(N'La solución no sirvió: ', LEFT(ISNULL(@solucion, N''), 300)), SYSDATETIME());

    COMMIT;

    SELECT 1 AS exito, N'Impedimento reabierto: vuelve a estar en atención.' AS mensaje, @id_impedimento AS id;
END
GO

/* ---------------------------- Prueba rápida ----------------------------
   EXEC Kadencia_123.sp_ListarProyectosImpedimentos @id_usuario = 1, @es_gestion = 1;
   EXEC Kadencia_123.sp_ListarImpedimentos @id_proyecto = 3, @id_usuario = 1, @es_gestion = 1;
   EXEC Kadencia_123.sp_RegistrarImpedimento @id_proyecto = 3, @descripcion = N'Sin acceso al servidor de pruebas',
        @prioridad = N'Alta', @id_usuario = 12, @es_gestor = 1;
   ---------------------------------------------------------------------- */
