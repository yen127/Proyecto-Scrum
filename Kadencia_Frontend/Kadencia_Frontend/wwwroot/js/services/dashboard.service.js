// HU-10 · Dashboard del Sprint (API HU-10_Dashboard, puerto 7110)
// Solo consultas: todo se calcula en la base de datos con lo que el equipo ya registró.
import { fetchGraphQL } from '../api.js?v=20261124a';

const DASHBOARD = `idSprint idProyecto codigoProyecto nombreProyecto numero nombre estado fechaInicio fechaFin diasTotal diaActual
  tareasTotal tareasFinalizadas tareasBloqueadas horasEstimadas horasFinalizadas horasRestantes horasReales pctAvance
  historiasTotal historiasTerminadas puntosTotal puntosTerminados impedimentosVigentes impedimentosAlta impedimentosVencidos
  misTareasAbiertas misImpedimentos
  tareasPorEstado { estado cantidad horas }
  burndown { fecha dia restanteIdeal restanteReal }
  carga { idUsuario nombre tareas tareasFinalizadas horasAsignadas horasFinalizadas }
  historias { idHistoria codigo titulo estado puntos tareas tareasFinalizadas horas horasFinalizadas }
  proyecto { historiasTotal historiasTerminadas puntosTotal puntosTerminados sprintsTotal sprintsCerrados velocidad }
  misTareas { idTarea codigo titulo codigoHistoria estado estimacionHoras horasRestantes fechaEntrega bloqueada }`;

export async function listarSprints() {
    const data = await fetchGraphQL('hu10', `
      query { listarSprintsDashboard { idSprint idProyecto codigoProyecto nombreProyecto numero nombre estado fechaInicio fechaFin } }`);
    return data.listarSprintsDashboard;
}

// null si el Sprint no existe o el usuario no tiene acceso
export async function dashboardSprint(idSprint) {
    const data = await fetchGraphQL('hu10', `
      query($id: Int!) { dashboardSprint(idSprint: $id) { ${DASHBOARD} } }`, { id: Number(idSprint) });
    return data.dashboardSprint;
}
