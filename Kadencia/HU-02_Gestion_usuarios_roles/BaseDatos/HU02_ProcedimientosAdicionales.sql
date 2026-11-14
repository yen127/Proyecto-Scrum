/* =====================================================================
   HU-02 · Gestión de usuarios y roles · Procedimientos ADICIONALES
   "Como administrador, quiero gestionar usuarios y roles para controlar
    el acceso."

   Los procedimientos que ya existían (sp_ListarUsuarios, sp_ListarRoles,
   sp_CrearUsuario, sp_CambiarEstadoUsuario) NO se modifican.
   Este script agrega lo que faltaba para:
     - editar nombre y correo de un usuario
     - asignar uno o varios roles a un usuario que ya existe
     - consultar si el usuario está bloqueado y sus roles con id

   Nota: sp_EditarUsuario, sp_QuitarRolesUsuario y sp_AgregarRolUsuario no
   abren transacción propia: la API los ejecuta juntos dentro de UNA
   transacción (datos + roles se guardan todo o nada).

   Ejecutar completo. Se puede volver a ejecutar (CREATE OR ALTER).
   ===================================================================== */
USE tiusr31pl_Kadencia;
GO

-- Usuarios con estado, bloqueo y sus roles (nombres e ids) para la pantalla
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ListarUsuariosGestion
AS
BEGIN
    SET NOCOUNT ON;
    SELECT  u.id_usuario,
            u.nombre,
            u.correo,
            u.activo,
            CAST(CASE WHEN u.bloqueado_hasta > SYSDATETIME() THEN 1 ELSE 0 END AS BIT) AS bloqueado,
            u.ultimo_acceso,
            (SELECT STRING_AGG(r.nombre, ', ') FROM UsuarioRol ur JOIN Rol r ON r.id_rol = ur.id_rol
              WHERE ur.id_usuario = u.id_usuario) AS roles,
            (SELECT STRING_AGG(CAST(ur.id_rol AS NVARCHAR(10)), ',') FROM UsuarioRol ur
              WHERE ur.id_usuario = u.id_usuario) AS ids_roles
    FROM Usuario u
    ORDER BY u.activo DESC, u.nombre;
END
GO

-- Id de un usuario por su correo (para asignarle roles justo después de crearlo)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ObtenerIdUsuarioPorCorreo
    @correo NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT id_usuario FROM Usuario WHERE correo = @correo;
END
GO

-- Cambia nombre y correo (el correo no se puede repetir)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_EditarUsuario
    @id_usuario INT,
    @nombre     NVARCHAR(150),
    @correo     NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    SET @nombre = LTRIM(RTRIM(ISNULL(@nombre, N'')));
    SET @correo = LOWER(LTRIM(RTRIM(ISNULL(@correo, N''))));

    IF NOT EXISTS (SELECT 1 FROM Usuario WHERE id_usuario = @id_usuario)
        BEGIN SELECT 0 AS exito, N'El usuario no existe.' AS mensaje; RETURN; END
    IF @nombre = N'' OR @correo = N''
        BEGIN SELECT 0 AS exito, N'El nombre y el correo son obligatorios.' AS mensaje; RETURN; END
    IF @correo NOT LIKE N'%_@_%._%'
        BEGIN SELECT 0 AS exito, N'El correo no tiene un formato válido.' AS mensaje; RETURN; END
    IF EXISTS (SELECT 1 FROM Usuario WHERE correo = @correo AND id_usuario <> @id_usuario)
        BEGIN SELECT 0 AS exito, N'Ya existe otro usuario con ese correo.' AS mensaje; RETURN; END

    UPDATE Usuario SET nombre = @nombre, correo = @correo WHERE id_usuario = @id_usuario;

    SELECT 1 AS exito, @nombre + N' actualizado.' AS mensaje;
END
GO

-- Quita todos los roles (la API vuelve a agregar los nuevos en la misma transacción)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_QuitarRolesUsuario
    @id_usuario INT
AS
BEGIN
    SET NOCOUNT ON;
    DELETE FROM UsuarioRol WHERE id_usuario = @id_usuario;
    SELECT 1 AS exito, N'Roles quitados.' AS mensaje;
END
GO

-- Agrega un rol a un usuario (si ya lo tenía, no hace nada)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_AgregarRolUsuario
    @id_usuario INT,
    @id_rol     INT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM Usuario WHERE id_usuario = @id_usuario)
        BEGIN SELECT 0 AS exito, N'El usuario no existe.' AS mensaje; RETURN; END
    IF NOT EXISTS (SELECT 1 FROM Rol WHERE id_rol = @id_rol)
        BEGIN SELECT 0 AS exito, N'El rol seleccionado no existe.' AS mensaje; RETURN; END

    IF NOT EXISTS (SELECT 1 FROM UsuarioRol WHERE id_usuario = @id_usuario AND id_rol = @id_rol)
        INSERT INTO UsuarioRol (id_usuario, id_rol) VALUES (@id_usuario, @id_rol);

    SELECT 1 AS exito, N'Rol asignado.' AS mensaje;
END
GO

-- Registra en la auditoría un cambio hecho por el administrador
CREATE OR ALTER PROCEDURE Kadencia_123.sp_RegistrarCambioUsuario
    @id_usuario_admin INT,
    @id_usuario       INT,
    @accion           NVARCHAR(30),
    @detalle          NVARCHAR(300)
AS
BEGIN
    SET NOCOUNT ON;
    INSERT INTO HistorialCambio (id_usuario, entidad, id_entidad, accion, detalle, ocurrido_en)
    VALUES (@id_usuario_admin, N'Usuario', @id_usuario, @accion, @detalle, SYSDATETIME());
    SELECT 1 AS exito, N'Registrado.' AS mensaje;
END
GO
