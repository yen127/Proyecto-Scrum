/* =====================================================================
   HU-04 · Product Backlog · Procedimientos almacenados
   "Como Product Owner, quiero registrar y priorizar historias de usuario
    para mantener el Product Backlog."

   Base: tiusr31pl_Kadencia · schema Kadencia_123
   Usa tablas existentes: Proyecto, Historia, CriterioAceptacion,
   Usuario, HistoriaSprint, Sprint y HistorialCambio (auditoría).

   Flujo:
     1. El PO registra la historia (Como / quiero / para, prioridad,
        estimación, criterios)            -> estado Nueva, aprobación Pendiente
     2. El PO o el Administrador la aprueba -> aprobación Aprobada (y sus criterios)
        o pide ajustes con observaciones    -> aprobación Requiere ajustes
     3. Ya aprobada puede entrar a un Sprint (HU-06)
     4. El miembro del equipo marca cada criterio como cumplido con evidencia
     5. El PO o el Administrador valida cada criterio y al final acepta la
        historia                            -> estado Terminada

   Nota: sp_CrearHistoria, sp_AgregarCriterioHistoria y sp_EditarHistoria
   no abren transacción propia: la API los ejecuta juntos dentro de UNA
   transacción (historia + sus criterios se guardan todo o nada).

   Ejecutar completo. Se puede volver a ejecutar (CREATE OR ALTER).
   ===================================================================== */
USE tiusr31pl_Kadencia;
GO

/* =============================== CONSULTAS ============================ */

CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarProyectosBacklog
AS
BEGIN
    SET NOCOUNT ON;
    SELECT id_proyecto, codigo, nombre, estado
    FROM Proyecto
    WHERE activo = 1
    ORDER BY nombre;
END
GO

-- Historias activas del proyecto, en el orden del backlog
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarHistoriasBacklog
    @id_proyecto INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT  h.id_historia,
            h.codigo,
            h.como_rol,
            h.quiero,
            h.para_beneficio,
            h.descripcion,
            h.prioridad,
            h.estimacion_puntos,
            h.estado,
            h.orden_backlog,
            h.es_critica,
            h.aprobacion,
            h.observaciones_ajuste,
            ua.nombre AS aprobado_por_nombre,
            h.aprobado_en,
            sa.nombre_sprint
    FROM Historia h
    LEFT JOIN Usuario ua ON ua.id_usuario = h.aprobado_por
    OUTER APPLY (SELECT TOP 1 ISNULL(s.nombre, CONCAT(N'Sprint ', s.numero)) AS nombre_sprint
                 FROM HistoriaSprint hs JOIN Sprint s ON s.id_sprint = hs.id_sprint
                 WHERE hs.id_historia = h.id_historia AND s.estado <> N'Cerrado') sa
    WHERE h.id_proyecto = @id_proyecto AND h.activo = 1
    ORDER BY h.orden_backlog, h.id_historia;
END
GO

-- Criterios de todas las historias activas del proyecto
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarCriteriosBacklog
    @id_proyecto INT
AS
BEGIN
    SET NOCOUNT ON;
    SELECT  c.id_criterio,
            c.id_historia,
            c.descripcion,
            c.aprobado,
            c.cumplido,
            c.evidencia_url,
            uv.nombre AS validado_por_nombre,
            c.validado_en
    FROM CriterioAceptacion c
    JOIN Historia h ON h.id_historia = c.id_historia
    LEFT JOIN Usuario uv ON uv.id_usuario = c.validado_por
    WHERE h.id_proyecto = @id_proyecto AND h.activo = 1
    ORDER BY c.id_historia, c.id_criterio;
END
GO

/* ======================= REGISTRAR Y EDITAR =========================== */

-- Crea la historia (sin criterios). Devuelve exito, mensaje, id_historia.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_CrearHistoria
    @id_proyecto    INT,
    @como_rol       NVARCHAR(80),
    @quiero         NVARCHAR(250),
    @para_beneficio NVARCHAR(250),
    @descripcion    NVARCHAR(MAX) = NULL,
    @prioridad      NVARCHAR(10),
    @estimacion     INT = NULL,
    @es_critica     BIT = 0,
    @id_usuario     INT
AS
BEGIN
    SET NOCOUNT ON;

    SET @como_rol = LTRIM(RTRIM(ISNULL(@como_rol, N'')));
    SET @quiero = LTRIM(RTRIM(ISNULL(@quiero, N'')));
    SET @para_beneficio = LTRIM(RTRIM(ISNULL(@para_beneficio, N'')));

    IF NOT EXISTS (SELECT 1 FROM Proyecto WITH (UPDLOCK, HOLDLOCK) WHERE id_proyecto = @id_proyecto AND activo = 1)
        BEGIN SELECT 0 AS exito, N'El proyecto no existe o está inactivo.' AS mensaje, CAST(NULL AS INT) AS id_historia; RETURN; END
    IF EXISTS (SELECT 1 FROM Proyecto WHERE id_proyecto = @id_proyecto AND estado = N'Cerrado')
        BEGIN SELECT 0 AS exito, N'El proyecto está cerrado: su Product Backlog queda en solo lectura.' AS mensaje, CAST(NULL AS INT) AS id_historia; RETURN; END
    IF @como_rol = N'' OR @quiero = N'' OR @para_beneficio = N''
        BEGIN SELECT 0 AS exito, N'La historia necesita el rol (Como), la funcionalidad (quiero) y el beneficio (para).' AS mensaje, CAST(NULL AS INT) AS id_historia; RETURN; END
    IF @prioridad NOT IN (N'Alta', N'Media', N'Baja')
        BEGIN SELECT 0 AS exito, N'La prioridad debe ser Alta, Media o Baja.' AS mensaje, CAST(NULL AS INT) AS id_historia; RETURN; END
    IF @estimacion IS NOT NULL AND @estimacion NOT IN (1, 2, 3, 5, 8, 13)
        BEGIN SELECT 0 AS exito, N'La estimación usa la escala Fibonacci: 1, 2, 3, 5, 8 o 13.' AS mensaje, CAST(NULL AS INT) AS id_historia; RETURN; END
    IF EXISTS (SELECT 1 FROM Historia WHERE id_proyecto = @id_proyecto AND activo = 1 AND quiero = @quiero AND como_rol = @como_rol)
        BEGIN SELECT 0 AS exito, N'Ya existe una historia igual en este proyecto.' AS mensaje, CAST(NULL AS INT) AS id_historia; RETURN; END

    -- Código siguiente del proyecto: HU-01, HU-02, ...
    DECLARE @n INT = ISNULL((SELECT MAX(TRY_CAST(SUBSTRING(codigo, PATINDEX(N'%[0-9]%', codigo), 10) AS INT))
                             FROM Historia WHERE id_proyecto = @id_proyecto AND PATINDEX(N'%[0-9]%', codigo) > 0), 0) + 1;
    DECLARE @codigo NVARCHAR(10) = N'HU-' + CASE WHEN @n < 10 THEN N'0' ELSE N'' END + CAST(@n AS NVARCHAR(6));
    WHILE EXISTS (SELECT 1 FROM Historia WHERE id_proyecto = @id_proyecto AND codigo = @codigo)
    BEGIN
        SET @n += 1;
        SET @codigo = N'HU-' + CASE WHEN @n < 10 THEN N'0' ELSE N'' END + CAST(@n AS NVARCHAR(6));
    END

    -- Va al final del backlog
    DECLARE @orden INT = ISNULL((SELECT MAX(orden_backlog) FROM Historia WHERE id_proyecto = @id_proyecto AND activo = 1), 0) + 1;

    INSERT INTO Historia (id_proyecto, codigo, como_rol, quiero, para_beneficio, descripcion,
                          prioridad, estimacion_puntos, estado, orden_backlog, es_critica, activo,
                          aprobacion, creado_en)
    VALUES (@id_proyecto, @codigo, @como_rol, @quiero, @para_beneficio, NULLIF(LTRIM(RTRIM(@descripcion)), N''),
            @prioridad, @estimacion, N'Nueva', @orden, ISNULL(@es_critica, 0), 1,
            N'Pendiente', SYSDATETIME());

    DECLARE @id INT = SCOPE_IDENTITY();

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id, N'Crear', CONCAT(@codigo, N': quiero ', @quiero), SYSDATETIME());

    SELECT 1 AS exito, CONCAT(@codigo, N' agregada al Product Backlog.') AS mensaje, @id AS id_historia;
END
GO

-- Agrega un criterio de aceptación a una historia
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AgregarCriterioHistoria
    @id_historia INT,
    @descripcion NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET @descripcion = LTRIM(RTRIM(ISNULL(@descripcion, N'')));

    IF @descripcion = N''
        BEGIN SELECT 0 AS exito, N'El criterio de aceptación no puede estar vacío.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM Historia WHERE id_historia = @id_historia AND activo = 1)
        BEGIN SELECT 0 AS exito, N'La historia no existe.' AS mensaje; RETURN; END

    INSERT INTO CriterioAceptacion (id_historia, descripcion, aprobado, cumplido)
    VALUES (@id_historia, @descripcion, 0, 0);

    SELECT 1 AS exito, N'Criterio agregado.' AS mensaje;
END
GO

-- Edita la historia y BORRA sus criterios (la API vuelve a insertar los nuevos).
-- Si estaba aprobada, vuelve a quedar pendiente de aprobación.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_EditarHistoria
    @id_historia    INT,
    @como_rol       NVARCHAR(80),
    @quiero         NVARCHAR(250),
    @para_beneficio NVARCHAR(250),
    @descripcion    NVARCHAR(MAX) = NULL,
    @prioridad      NVARCHAR(10),
    @estimacion     INT = NULL,
    @es_critica     BIT = 0,
    @id_usuario     INT
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @estado NVARCHAR(20), @aprobacion NVARCHAR(20), @codigo NVARCHAR(10), @activo BIT, @id_proyecto INT;
    SELECT @estado = estado, @aprobacion = aprobacion, @codigo = codigo, @activo = activo, @id_proyecto = id_proyecto
    FROM Historia WITH (UPDLOCK, HOLDLOCK) WHERE id_historia = @id_historia;

    SET @como_rol = LTRIM(RTRIM(ISNULL(@como_rol, N'')));
    SET @quiero = LTRIM(RTRIM(ISNULL(@quiero, N'')));
    SET @para_beneficio = LTRIM(RTRIM(ISNULL(@para_beneficio, N'')));

    IF @codigo IS NULL OR @activo = 0
        BEGIN SELECT 0 AS exito, N'La historia no existe o está inactiva.' AS mensaje; RETURN; END
    IF @estado IN (N'En Sprint', N'Terminada')
        BEGIN SELECT 0 AS exito, @codigo + N' está "' + @estado + N'" y ya no se puede editar.' AS mensaje; RETURN; END
    IF @como_rol = N'' OR @quiero = N'' OR @para_beneficio = N''
        BEGIN SELECT 0 AS exito, N'La historia necesita el rol (Como), la funcionalidad (quiero) y el beneficio (para).' AS mensaje; RETURN; END
    IF @prioridad NOT IN (N'Alta', N'Media', N'Baja')
        BEGIN SELECT 0 AS exito, N'La prioridad debe ser Alta, Media o Baja.' AS mensaje; RETURN; END
    IF @estimacion IS NOT NULL AND @estimacion NOT IN (1, 2, 3, 5, 8, 13)
        BEGIN SELECT 0 AS exito, N'La estimación usa la escala Fibonacci: 1, 2, 3, 5, 8 o 13.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM CriterioAceptacion WHERE id_historia = @id_historia AND cumplido = 1)
        BEGIN SELECT 0 AS exito, @codigo + N' ya tiene criterios cumplidos y no se puede editar.' AS mensaje; RETURN; END

    -- Si cambia la definición, se debe volver a aprobar
    DECLARE @nueva_aprobacion NVARCHAR(20) =
        CASE @aprobacion WHEN N'Aprobada' THEN N'Pendiente'
                         WHEN N'Requiere ajustes' THEN N'En revisión'
                         ELSE @aprobacion END;
    DECLARE @nuevo_estado NVARCHAR(20) =
        CASE WHEN @estado IN (N'Nueva', N'En refinamiento') THEN @estado ELSE N'En refinamiento' END;

    UPDATE Historia
    SET como_rol = @como_rol, quiero = @quiero, para_beneficio = @para_beneficio,
        descripcion = NULLIF(LTRIM(RTRIM(@descripcion)), N''),
        prioridad = @prioridad, estimacion_puntos = @estimacion, es_critica = ISNULL(@es_critica, 0),
        aprobacion = @nueva_aprobacion, estado = @nuevo_estado,
        aprobado_por = CASE WHEN @nueva_aprobacion = N'Aprobada' THEN aprobado_por END,
        aprobado_en  = CASE WHEN @nueva_aprobacion = N'Aprobada' THEN aprobado_en END
    WHERE id_historia = @id_historia;

    DELETE FROM CriterioAceptacion WHERE id_historia = @id_historia;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id_historia, N'Editar',
            CONCAT(@codigo, N' editada. Aprobación: ', @aprobacion, N' -> ', @nueva_aprobacion), SYSDATETIME());

    SELECT 1 AS exito,
           CASE WHEN @aprobacion = N'Aprobada'
                THEN @codigo + N' actualizada. Como cambió su definición, debe aprobarse de nuevo.'
                ELSE @codigo + N' actualizada.' END AS mensaje;
END
GO

-- Quita la historia del backlog (borrado lógico: activo = 0)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_DesactivarHistoria
    @id_historia INT,
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @codigo NVARCHAR(10), @estado NVARCHAR(20);
    BEGIN TRAN;

    SELECT @codigo = codigo, @estado = estado FROM Historia WITH (UPDLOCK, HOLDLOCK)
    WHERE id_historia = @id_historia AND activo = 1;

    IF @codigo IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia no existe o ya estaba inactiva.' AS mensaje; RETURN; END
    IF @estado = N'En Sprint' OR EXISTS (SELECT 1 FROM HistoriaSprint hs JOIN Sprint s ON s.id_sprint = hs.id_sprint
                                        WHERE hs.id_historia = @id_historia AND s.estado <> N'Cerrado')
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' está en un Sprint activo; primero quítala del Sprint.' AS mensaje; RETURN; END

    UPDATE Historia SET activo = 0 WHERE id_historia = @id_historia;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id_historia, N'Desactivar', @codigo + N' quitada del Product Backlog', SYSDATETIME());

    COMMIT;
    SELECT 1 AS exito, @codigo + N' se quitó del Product Backlog.' AS mensaje;
END
GO

/* ============================= PRIORIZAR ============================== */

-- Sube (@direccion = -1) o baja (@direccion = 1) una posición en el backlog
CREATE OR ALTER PROCEDURE Kadencia_123.sp_MoverHistoriaBacklog
    @id_historia INT,
    @direccion   INT,
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_proyecto INT, @codigo NVARCHAR(10);
    BEGIN TRAN;

    SELECT @id_proyecto = id_proyecto, @codigo = codigo
    FROM Historia WITH (UPDLOCK, HOLDLOCK) WHERE id_historia = @id_historia AND activo = 1;

    IF @id_proyecto IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia no existe.' AS mensaje; RETURN; END
    IF @direccion NOT IN (-1, 1)
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Dirección inválida.' AS mensaje; RETURN; END

    -- Numerar 1, 2, 3... por si hay huecos o repetidos
    ;WITH o AS (
        SELECT id_historia, orden_backlog,
               ROW_NUMBER() OVER (ORDER BY orden_backlog, id_historia) AS nuevo
        FROM Historia
        WHERE id_proyecto = @id_proyecto AND activo = 1
    )
    UPDATE o SET orden_backlog = nuevo WHERE orden_backlog <> nuevo;

    DECLARE @pos INT = (SELECT orden_backlog FROM Historia WHERE id_historia = @id_historia);
    DECLARE @vecino INT = (SELECT id_historia FROM Historia
                           WHERE id_proyecto = @id_proyecto AND activo = 1 AND orden_backlog = @pos + @direccion);

    IF @vecino IS NULL
        BEGIN COMMIT; SELECT 0 AS exito, CASE WHEN @direccion = -1 THEN @codigo + N' ya es la primera del backlog.' ELSE @codigo + N' ya es la última del backlog.' END AS mensaje; RETURN; END

    UPDATE Historia SET orden_backlog = @pos WHERE id_historia = @vecino;
    UPDATE Historia SET orden_backlog = @pos + @direccion WHERE id_historia = @id_historia;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id_historia, N'Priorizar',
            CONCAT(@codigo, N' pasó de la posición ', @pos, N' a la ', @pos + @direccion), SYSDATETIME());

    COMMIT;
    SELECT 1 AS exito, CONCAT(@codigo, N' ahora está en la posición ', @pos + @direccion, N'.') AS mensaje;
END
GO

/* ============================= APROBACIÓN ============================= */

-- El PO o el Administrador aprueba la historia y sus criterios
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AprobarHistoria
    @id_historia INT,
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @codigo NVARCHAR(10), @estado NVARCHAR(20), @aprobacion NVARCHAR(20), @estimacion INT, @prioridad NVARCHAR(10);
    BEGIN TRAN;

    SELECT @codigo = codigo, @estado = estado, @aprobacion = aprobacion, @estimacion = estimacion_puntos, @prioridad = prioridad
    FROM Historia WITH (UPDLOCK, HOLDLOCK) WHERE id_historia = @id_historia AND activo = 1;

    IF @codigo IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia no existe o está inactiva.' AS mensaje; RETURN; END
    IF @aprobacion = N'Aprobada'
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' ya estaba aprobada.' AS mensaje; RETURN; END
    IF @estimacion IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' no tiene estimación; estímala antes de aprobarla.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM CriterioAceptacion WHERE id_historia = @id_historia)
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' no tiene criterios de aceptación.' AS mensaje; RETURN; END

    -- Si la tabla acepta el estado 'Lista', la historia pasa a Lista al aprobarse
    DECLARE @hay_lista BIT = CASE WHEN EXISTS (SELECT 1 FROM sys.check_constraints
                                               WHERE name = N'ck_historia_estado' AND definition LIKE N'%''Lista''%')
                                  THEN 1 ELSE 0 END;

    UPDATE Historia
    SET aprobacion = N'Aprobada', aprobado_por = @id_usuario, aprobado_en = SYSDATETIME(),
        observaciones_ajuste = NULL,
        estado = CASE WHEN @hay_lista = 1 AND estado IN (N'Nueva', N'En refinamiento') THEN N'Lista' ELSE estado END
    WHERE id_historia = @id_historia;

    UPDATE CriterioAceptacion
    SET aprobado = 1, aprobado_por = @id_usuario, aprobado_en = SYSDATETIME()
    WHERE id_historia = @id_historia AND aprobado = 0;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id_historia, N'Aprobar', @codigo + N' aprobada (antes: ' + @aprobacion + N')', SYSDATETIME());

    COMMIT;
    SELECT 1 AS exito, @codigo + N' aprobada. Ya puede incluirse en un Sprint.' AS mensaje;
END
GO

-- El PO o el Administrador devuelve la historia con observaciones
CREATE OR ALTER PROCEDURE Kadencia_123.sp_SolicitarAjustesHistoria
    @id_historia   INT,
    @observaciones NVARCHAR(MAX),
    @id_usuario    INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @codigo NVARCHAR(10), @estado NVARCHAR(20);
    SET @observaciones = LTRIM(RTRIM(ISNULL(@observaciones, N'')));
    BEGIN TRAN;

    SELECT @codigo = codigo, @estado = estado
    FROM Historia WITH (UPDLOCK, HOLDLOCK) WHERE id_historia = @id_historia AND activo = 1;

    IF @codigo IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia no existe o está inactiva.' AS mensaje; RETURN; END
    IF @observaciones = N''
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Escribe qué debe ajustarse en la historia.' AS mensaje; RETURN; END
    IF @estado IN (N'En Sprint', N'Terminada')
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' está "' + @estado + N'"; ya no se puede devolver a refinamiento.' AS mensaje; RETURN; END

    UPDATE Historia
    SET aprobacion = N'Requiere ajustes', observaciones_ajuste = @observaciones,
        aprobado_por = NULL, aprobado_en = NULL,
        estado = CASE WHEN estado = N'Nueva' THEN N'Nueva' ELSE N'En refinamiento' END
    WHERE id_historia = @id_historia;

    UPDATE CriterioAceptacion
    SET aprobado = 0, aprobado_por = NULL, aprobado_en = NULL
    WHERE id_historia = @id_historia;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id_historia, N'Solicitar ajustes', @codigo + N': ' + LEFT(@observaciones, 250), SYSDATETIME());

    COMMIT;
    SELECT 1 AS exito, @codigo + N' devuelta con observaciones para ajustar.' AS mensaje;
END
GO

/* ===================== CRITERIOS CUMPLIDOS (FINAL) ==================== */

-- El miembro del equipo indica que terminó un criterio y deja la evidencia
CREATE OR ALTER PROCEDURE Kadencia_123.sp_MarcarCriterioCumplido
    @id_criterio   INT,
    @evidencia_url NVARCHAR(500),
    @id_usuario    INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @id_historia INT, @codigo NVARCHAR(10), @estado NVARCHAR(20);
    SET @evidencia_url = LTRIM(RTRIM(ISNULL(@evidencia_url, N'')));
    BEGIN TRAN;

    SELECT @id_historia = h.id_historia, @codigo = h.codigo, @estado = h.estado
    FROM CriterioAceptacion c WITH (UPDLOCK, HOLDLOCK)
    JOIN Historia h ON h.id_historia = c.id_historia
    WHERE c.id_criterio = @id_criterio AND h.activo = 1;

    IF @id_historia IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El criterio no existe.' AS mensaje; RETURN; END
    IF @estado <> N'En Sprint'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo se marcan criterios de historias que están en un Sprint (' + @codigo + N' está "' + @estado + N'").' AS mensaje; RETURN; END
    IF @evidencia_url = N''
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Agrega el enlace a la evidencia (captura, video o documento).' AS mensaje; RETURN; END

    UPDATE CriterioAceptacion
    SET cumplido = 1, evidencia_url = @evidencia_url, validado_por = NULL, validado_en = NULL
    WHERE id_criterio = @id_criterio;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Criterio', @id_criterio, N'Marcar cumplido', @codigo + N': criterio cumplido con evidencia', SYSDATETIME());

    COMMIT;
    SELECT 1 AS exito, N'Criterio de ' + @codigo + N' marcado como cumplido. Falta que el PO lo valide.' AS mensaje;
END
GO

-- El PO o el Administrador acepta o rechaza la evidencia de un criterio
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ValidarCriterio
    @id_criterio INT,
    @aceptado    BIT,
    @comentario  NVARCHAR(300) = NULL,
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @codigo NVARCHAR(10), @cumplido BIT;
    BEGIN TRAN;

    SELECT @codigo = h.codigo, @cumplido = c.cumplido
    FROM CriterioAceptacion c WITH (UPDLOCK, HOLDLOCK)
    JOIN Historia h ON h.id_historia = c.id_historia
    WHERE c.id_criterio = @id_criterio AND h.activo = 1;

    IF @codigo IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El criterio no existe.' AS mensaje; RETURN; END
    IF @cumplido = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, N'El criterio todavía no se ha marcado como cumplido.' AS mensaje; RETURN; END

    IF @aceptado = 1
        UPDATE CriterioAceptacion SET validado_por = @id_usuario, validado_en = SYSDATETIME() WHERE id_criterio = @id_criterio;
    ELSE
        UPDATE CriterioAceptacion SET cumplido = 0, validado_por = NULL, validado_en = NULL WHERE id_criterio = @id_criterio;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Criterio', @id_criterio,
            CASE WHEN @aceptado = 1 THEN N'Validar criterio' ELSE N'Rechazar evidencia' END,
            @codigo + ISNULL(N': ' + NULLIF(LTRIM(RTRIM(@comentario)), N''), N''), SYSDATETIME());

    COMMIT;
    SELECT 1 AS exito,
           CASE WHEN @aceptado = 1 THEN N'Criterio de ' + @codigo + N' validado.'
                ELSE N'Evidencia rechazada: el criterio de ' + @codigo + N' vuelve a pendiente.' END AS mensaje;
END
GO

-- El PO o el Administrador acepta la historia terminada
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AceptarHistoria
    @id_historia INT,
    @id_usuario  INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @codigo NVARCHAR(10), @estado NVARCHAR(20), @total INT, @validados INT;
    BEGIN TRAN;

    SELECT @codigo = codigo, @estado = estado
    FROM Historia WITH (UPDLOCK, HOLDLOCK) WHERE id_historia = @id_historia AND activo = 1;

    IF @codigo IS NULL
        BEGIN ROLLBACK; SELECT 0 AS exito, N'La historia no existe o está inactiva.' AS mensaje; RETURN; END
    IF @estado <> N'En Sprint'
        BEGIN ROLLBACK; SELECT 0 AS exito, N'Solo se acepta una historia que está en un Sprint (' + @codigo + N' está "' + @estado + N'").' AS mensaje; RETURN; END

    SELECT @total = COUNT(*),
           @validados = SUM(CASE WHEN cumplido = 1 AND validado_por IS NOT NULL THEN 1 ELSE 0 END)
    FROM CriterioAceptacion WHERE id_historia = @id_historia;

    IF @total = 0
        BEGIN ROLLBACK; SELECT 0 AS exito, @codigo + N' no tiene criterios de aceptación.' AS mensaje; RETURN; END
    IF @validados < @total
        BEGIN ROLLBACK; SELECT 0 AS exito, CONCAT(@codigo, N': faltan criterios por validar (', @validados, N' de ', @total, N').') AS mensaje; RETURN; END

    UPDATE Historia SET estado = N'Terminada' WHERE id_historia = @id_historia;

    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario, N'Historia', @id_historia, N'Aceptar historia', CONCAT(@codigo, N' aceptada: ', @total, N' criterios validados'), SYSDATETIME());

    COMMIT;
    SELECT 1 AS exito, @codigo + N' aceptada y marcada como Terminada.' AS mensaje;
END
GO
