/* =====================================================================
   HU-01 · Bloqueo de cuenta por intentos fallidos
   - 5 intentos fallidos  -> la cuenta se bloquea 30 minutos.
   - Al pasar los 30 minutos se desbloquea sola y vuelve a tener 5 intentos.
   - Los intentos DURANTE el bloqueo se registran, pero NO alargan el bloqueo
     (antes cada intento lo extendía y la cuenta podía quedar bloqueada siempre).
   - Un inicio de sesión correcto reinicia el contador.

   Ejecutar completo. Se puede volver a ejecutar (CREATE OR ALTER).
   ===================================================================== */
USE tiusr31pl_Kadencia;
GO

-- Registrar un intento fallido (y bloquear la cuenta al quinto)
CREATE OR ALTER PROCEDURE Kadencia_123.sp_RegistrarIntentoFallido
    @correo NVARCHAR(150),
    @ip     NVARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MAX_INTENTOS INT = 5,
            @MINUTOS_BLOQUEO INT = 30;

    DECLARE @id_usuario INT, @intentos INT, @bloqueado_hasta DATETIME2;

    SELECT @id_usuario = id_usuario,
           @intentos = ISNULL(intentos_fallidos, 0),
           @bloqueado_hasta = bloqueado_hasta
    FROM Usuario WITH (UPDLOCK, HOLDLOCK)
    WHERE correo = @correo;

    IF @id_usuario IS NULL RETURN;      -- correo inexistente: no se revela nada

    -- 1. Si está bloqueado todavía: se registra el intento, pero el bloqueo NO se alarga
    IF @bloqueado_hasta IS NOT NULL AND @bloqueado_hasta > SYSDATETIME()
    BEGIN
        INSERT INTO SesionLog (id_usuario, evento, ip) VALUES (@id_usuario, 'Intento fallido', @ip);
        RETURN;
    END

    -- 2. Si el bloqueo ya venció: se empieza de cero (vuelve a tener 5 intentos)
    IF @bloqueado_hasta IS NOT NULL
        SET @intentos = 0;

    SET @intentos = @intentos + 1;

    IF @intentos >= @MAX_INTENTOS
    BEGIN
        UPDATE Usuario
        SET intentos_fallidos = @intentos,
            bloqueado_hasta = DATEADD(MINUTE, @MINUTOS_BLOQUEO, SYSDATETIME())
        WHERE id_usuario = @id_usuario;
        INSERT INTO SesionLog (id_usuario, evento, ip) VALUES (@id_usuario, 'Cuenta bloqueada', @ip);
    END
    ELSE
    BEGIN
        UPDATE Usuario
        SET intentos_fallidos = @intentos,
            bloqueado_hasta = NULL
        WHERE id_usuario = @id_usuario;
        INSERT INTO SesionLog (id_usuario, evento, ip) VALUES (@id_usuario, 'Intento fallido', @ip);
    END
END
GO

-- Antes de validar el login:
--   - si el bloqueo ya venció, deja la cuenta limpia (así sp_Login no la ve bloqueada);
--   - devuelve cuántos minutos de bloqueo le quedan (0 = no está bloqueada).
-- Se usa la hora del servidor SQL para no depender de la hora de la API.
CREATE OR ALTER PROCEDURE Kadencia_123.sp_RevisarBloqueo
    @correo NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE Usuario
    SET intentos_fallidos = 0, bloqueado_hasta = NULL
    WHERE correo = @correo
      AND bloqueado_hasta IS NOT NULL
      AND bloqueado_hasta <= SYSDATETIME();

    SELECT ISNULL(MAX(CASE WHEN bloqueado_hasta > SYSDATETIME()
                           THEN DATEDIFF(SECOND, SYSDATETIME(), bloqueado_hasta) / 60 + 1
                           ELSE 0 END), 0) AS minutos_restantes
    FROM Usuario
    WHERE correo = @correo;
END
GO

-- Después de un inicio de sesión correcto, el contador vuelve a cero
CREATE OR ALTER PROCEDURE Kadencia_123.sp_ReiniciarIntentos
    @correo NVARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE Usuario
    SET intentos_fallidos = 0, bloqueado_hasta = NULL
    WHERE correo = @correo
      AND (ISNULL(intentos_fallidos, 0) <> 0 OR bloqueado_hasta IS NOT NULL);
END
GO

/* Para desbloquear a alguien a mano (cambiar el correo):
UPDATE Usuario SET intentos_fallidos = 0, bloqueado_hasta = NULL
WHERE correo = N'correo@kadencia.cr';
*/
