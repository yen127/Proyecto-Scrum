/* =====================================================================
   Roles que pide el caso de negocio + usuario Scrum Master

   La tabla Rol solo tenía "Miembro del equipo" y "SuperUsuario".
   El documento del proyecto pide: Administrador, Product Owner,
   Scrum Master y Miembro del Equipo.
   (Las APIs tratan "SuperUsuario" igual que "Administrador".)

   Usuario que se crea:
     Correo:      diego.mora@kadencia.cr
     Contraseña:  ScrumMaster2026   (el hash BCrypt de abajo es de esta contraseña)

   Se puede ejecutar varias veces: no duplica roles ni usuarios.
   ===================================================================== */
USE tiusr31pl_Kadencia;

-- 1. Agregar los roles que faltan
IF NOT EXISTS (SELECT 1 FROM Rol WHERE nombre = N'Scrum Master')
    INSERT INTO Rol (nombre) VALUES (N'Scrum Master');
IF NOT EXISTS (SELECT 1 FROM Rol WHERE nombre = N'Product Owner')
    INSERT INTO Rol (nombre) VALUES (N'Product Owner');
IF NOT EXISTS (SELECT 1 FROM Rol WHERE nombre = N'Administrador')
    INSERT INTO Rol (nombre) VALUES (N'Administrador');

SELECT id_rol, nombre FROM Rol ORDER BY id_rol;

-- 2. Crear el Scrum Master con el procedimiento de la HU-02
DECLARE @id_rol INT = (SELECT id_rol FROM Rol WHERE nombre = N'Scrum Master');

IF NOT EXISTS (SELECT 1 FROM Usuario WHERE correo = N'diego.mora@kadencia.cr')
    EXEC Kadencia_123.sp_CrearUsuario
         @nombre        = N'Diego Mora',
         @correo        = N'diego.mora@kadencia.cr',
         @password_hash = N'$2b$11$jMd6PAj0ZZJdv8aLM5iBCe3/0bYJopb.lJlyRUsung2NN2td1y0OK',
         @id_rol        = @id_rol;

-- 3. Verificar: debe salir con roles = "Scrum Master"
SELECT id_usuario, nombre, correo, activo, roles
FROM vw_UsuariosConRoles
WHERE correo = N'diego.mora@kadencia.cr';


/* ---------------------------------------------------------------------
   OPCIONAL: dar el rol Scrum Master a un usuario que YA existe
   (cambiar el correo)
   --------------------------------------------------------------------- */
/*
DECLARE @usuario INT = (SELECT id_usuario FROM Usuario WHERE correo = N'correo.existente@kadencia.cr');
DECLARE @rol     INT = (SELECT id_rol     FROM Rol     WHERE nombre = N'Scrum Master');

IF NOT EXISTS (SELECT 1 FROM UsuarioRol WHERE id_usuario = @usuario AND id_rol = @rol)
    INSERT INTO UsuarioRol (id_usuario, id_rol) VALUES (@usuario, @rol);

SELECT nombre, correo, roles FROM vw_UsuariosConRoles WHERE id_usuario = @usuario;
*/
