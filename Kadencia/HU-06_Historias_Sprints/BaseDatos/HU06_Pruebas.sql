/* =====================================================================
   HU-06 · Consultas para probar y para la evidencia del PDF
   ===================================================================== */
USE tiusr31pl_Kadencia;

-- 1. Sprints y su compromiso (aquí se ve el id_sprint para las pruebas)
EXEC Kadencia_123.sp_ListarSprints;

-- 2. Historias que pueden entrar a un Sprint y por qué no las demás
--    (cambiar el 1 por el id_sprint que se quiere planificar)
EXEC Kadencia_123.sp_ListarHistoriasDisponiblesSprint @id_sprint = 1;

-- 3. Sprint Backlog actual de ese Sprint
EXEC Kadencia_123.sp_ListarHistoriasSprint @id_sprint = 1;

-- 4. Evidencia: quién hizo cada cambio y cuándo
SELECT * FROM vw_Auditoria
WHERE accion IN (N'Agregar al Sprint', N'Quitar del Sprint', N'Confirmar compromiso')
ORDER BY ocurrido_en DESC;

SELECT * FROM vw_SprintBacklog ORDER BY proyecto, sprint;

/* ---------------------------------------------------------------------
   5. Volver a planificar un Sprint desde cero (solo para pruebas).
      Quita sus historias, les devuelve el estado anterior y anula
      la confirmación del compromiso. Cambiar el 1 por el id_sprint.
   --------------------------------------------------------------------- */
/*
DECLARE @s INT = 1, @u INT = 1;   -- @u = id_usuario que hace la prueba

DECLARE @h INT;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT id_historia FROM HistoriaSprint WHERE id_sprint = @s;
OPEN c; FETCH NEXT FROM c INTO @h;
WHILE @@FETCH_STATUS = 0
BEGIN
    -- quita la confirmación para que el SP permita quitar
    DELETE FROM HistorialCambio WHERE entidad = N'Sprint' AND id_entidad = @s AND accion = N'Confirmar compromiso';
    EXEC Kadencia_123.sp_QuitarHistoriaSprint @id_sprint = @s, @id_historia = @h, @id_usuario = @u;
    FETCH NEXT FROM c INTO @h;
END
CLOSE c; DEALLOCATE c;
DELETE FROM HistorialCambio WHERE entidad = N'Sprint' AND id_entidad = @s AND accion = N'Confirmar compromiso';
*/
