/* =====================================================================
   Usuarios de prueba: uno por cada rol del sistema
   Contraseña de TODOS:  Kadencia2026
   (cada password_hash es BCrypt de "Kadencia2026", igual que lo guarda la HU-02)

   Correo                        Rol                 Para probar
   ----------------------------  ------------------  ---------------------------------------
   sofia.rojas@kadencia.cr       Administrador       HU-02 (usuarios) y planificar en HU-06
   super.usuario@kadencia.cr     SuperUsuario        Igual que Administrador
   ana.solano@kadencia.cr        Product Owner       Planificar en HU-06
   diego.mora@kadencia.cr        Scrum Master        Planificar en HU-06 (agregar/quitar/confirmar)
   luis.vargas@kadencia.cr       Miembro del equipo  Solo consulta el compromiso en HU-06
   karla.jimenez@kadencia.cr     Miembro del equipo  Segundo integrante del equipo
   marco.quesada@kadencia.cr     Miembro del equipo  INACTIVO: el login debe rechazarlo

   Se puede ejecutar varias veces: si el usuario ya existe, solo le deja
   la contraseña Kadencia2026, lo activa (salvo Marco) y le asegura el rol.
   ===================================================================== */
USE tiusr31pl_Kadencia;
SET NOCOUNT ON;

-- 1. Roles que pide el caso de negocio (si faltan)
IF NOT EXISTS (SELECT 1 FROM Rol WHERE nombre = N'Administrador')      INSERT INTO Rol (nombre) VALUES (N'Administrador');
IF NOT EXISTS (SELECT 1 FROM Rol WHERE nombre = N'Product Owner')      INSERT INTO Rol (nombre) VALUES (N'Product Owner');
IF NOT EXISTS (SELECT 1 FROM Rol WHERE nombre = N'Scrum Master')       INSERT INTO Rol (nombre) VALUES (N'Scrum Master');
IF NOT EXISTS (SELECT 1 FROM Rol WHERE nombre = N'Miembro del equipo') INSERT INTO Rol (nombre) VALUES (N'Miembro del equipo');
IF NOT EXISTS (SELECT 1 FROM Rol WHERE nombre = N'SuperUsuario')       INSERT INTO Rol (nombre) VALUES (N'SuperUsuario');

-- 2. Lista de usuarios de prueba
DECLARE @u TABLE (nombre NVARCHAR(100), correo NVARCHAR(150), rol NVARCHAR(50), hash NVARCHAR(100), activo BIT);
INSERT INTO @u VALUES
 (N'Sofía Rojas',   N'sofia.rojas@kadencia.cr',   N'Administrador',      N'$2b$11$fDKMV4hqhD0vCr/iK/RAneGEvSc2MKUbB/UiohgswnGvh7SHk04zG', 1),
 (N'Super Usuario', N'super.usuario@kadencia.cr', N'SuperUsuario',       N'$2b$11$Re7hxLjfoyiAxIDOmT/H6eyhxgdigt4whr4D60nFfToB0fKuMYJVO', 1),
 (N'Ana Solano',    N'ana.solano@kadencia.cr',    N'Product Owner',      N'$2b$11$QZTthyz3l.Q2f0Z4cy8dE.ge2ScIL2NRq3o1lpZcxhrZiqfc.zsku', 1),
 (N'Diego Mora',    N'diego.mora@kadencia.cr',    N'Scrum Master',       N'$2b$11$j5hinpXi00gD/8qxniZfN.jxFfF36ivIohLE617xZNql6BSx6Zzs2', 1),
 (N'Luis Vargas',   N'luis.vargas@kadencia.cr',   N'Miembro del equipo', N'$2b$11$E21Kp/wvRuqTs4UaQVbgYOoE1BEibtPBo649dVFTCoS106ituTv0i', 1),
 (N'Karla Jiménez', N'karla.jimenez@kadencia.cr', N'Miembro del equipo', N'$2b$11$naL3I4wr6QKf.sxj3.kd3.Ml8VNiaPKZKz9fQhirxb2qDhJj6DoPe', 1),
 (N'Marco Quesada', N'marco.quesada@kadencia.cr', N'Miembro del equipo', N'$2b$11$k8tSfQJUsgWAuzFVaGyDBOn3zmQgzx5XGJ9BHr3QB4RqiXvADh4cS', 0);

-- 3. Crear (con sp_CrearUsuario de la HU-02) o actualizar cada uno
DECLARE @nombre NVARCHAR(100), @correo NVARCHAR(150), @rol NVARCHAR(50), @hash NVARCHAR(100), @activo BIT, @id_rol INT, @id_usuario INT;

DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT nombre, correo, rol, hash, activo FROM @u;
OPEN c;
FETCH NEXT FROM c INTO @nombre, @correo, @rol, @hash, @activo;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @id_rol = (SELECT id_rol FROM Rol WHERE nombre = @rol);

    IF NOT EXISTS (SELECT 1 FROM Usuario WHERE correo = @correo)
    BEGIN
        -- Cada llamada muestra su propio resultado (exito / mensaje)
        EXEC Kadencia_123.sp_CrearUsuario
             @nombre = @nombre, @correo = @correo, @password_hash = @hash, @id_rol = @id_rol;
    END

    -- Contraseña Kadencia2026, estado y desbloqueo (también si ya existía)
    UPDATE Usuario
    SET password_hash = @hash, activo = @activo, intentos_fallidos = 0, bloqueado_hasta = NULL
    WHERE correo = @correo;

    -- Asegurar el rol
    SET @id_usuario = (SELECT id_usuario FROM Usuario WHERE correo = @correo);
    IF @id_usuario IS NOT NULL AND NOT EXISTS (SELECT 1 FROM UsuarioRol WHERE id_usuario = @id_usuario AND id_rol = @id_rol)
        INSERT INTO UsuarioRol (id_usuario, id_rol) VALUES (@id_usuario, @id_rol);

    FETCH NEXT FROM c INTO @nombre, @correo, @rol, @hash, @activo;
END
CLOSE c; DEALLOCATE c;

-- 4. Resultado: deben salir los 7, cada uno con su rol
SELECT u.nombre, u.correo, v.roles, u.activo
FROM @u x
LEFT JOIN Usuario u ON u.correo = x.correo
LEFT JOIN vw_UsuariosConRoles v ON v.id_usuario = u.id_usuario
ORDER BY x.rol, u.nombre;
