// HU-13 · Daily Scrum (API HU-13_Daily_Scrum, puerto 7113)
// Cada función = una query/mutation de esa API. fetchGraphQL('hu13', ...) la llama por el servidor del frontend.
import { fetchGraphQL } from '../api.js?v=20261124a';

const DAILY = `idDaily idSprint fecha hora duracionMin plan idFacilitador facilitador estado minuta
               actualizaciones asistentes totalEquipo duracionReal segundosEnCurso impedimentosNuevos ausencias`;

export async function listarSprints() {
    const data = await fetchGraphQL('hu13', `
      query { listarSprintsDaily { idSprint idProyecto nombreProyecto nombre estado fechaInicio fechaFin } }`);
    return data.listarSprintsDaily;
}

export async function listarDailies(idSprint) {
    const data = await fetchGraphQL('hu13', `
      query($id: Int!) { listarDailies(idSprint: $id) { ${DAILY} } }`, { id: Number(idSprint) });
    return data.listarDailies;
}

// Respuestas y equipo de una Daily en UNA sola petición
export async function detalleDaily(idDaily) {
    const data = await fetchGraphQL('hu13', `
      query($id: Int!) {
        actualizaciones: listarActualizaciones(idDaily: $id) { idAct idUsuario nombre queTermine queHareHoy impedimento enviadoEn }
        equipo: listarEquipoDaily(idDaily: $id) { idUsuario nombre rolProyecto envioActualizacion asistio avisoAusencia motivoAusencia }
      }`, { id: Number(idDaily) });
    return data; // { actualizaciones, equipo }
}

// datos: { idSprint, hora: '08:30', duracionMin, plan: 'A'|'B'|'C', dias: [1..7] }
export async function programar(datos) {
    const data = await fetchGraphQL('hu13', `mutation($i: ProgramarDailiesInput!) { programarDailies(input: $i) }`,
      { i: { ...datos, idSprint: Number(datos.idSprint), duracionMin: Number(datos.duracionMin) } });
    return data.programarDailies;
}

// datos: { hora, duracionMin, plan }
export async function editar(idDaily, datos) {
    const data = await fetchGraphQL('hu13', `mutation($id: Int!, $i: EditarDailyInput!) { editarDaily(idDaily: $id, input: $i) }`,
      { id: Number(idDaily), i: { ...datos, duracionMin: Number(datos.duracionMin) } });
    return data.editarDaily;
}

export async function cancelar(idDaily, motivo) {
    const data = await fetchGraphQL('hu13', `mutation($id: Int!, $m: String!) { cancelarDaily(idDaily: $id, motivo: $m) }`,
      { id: Number(idDaily), m: motivo });
    return data.cancelarDaily;
}

export async function iniciar(idDaily) {
    const data = await fetchGraphQL('hu13', `mutation($id: Int!) { iniciarDaily(idDaily: $id) }`, { id: Number(idDaily) });
    return data.iniciarDaily;
}

// asistentes: ids de los integrantes que estuvieron
export async function finalizar(idDaily, asistentes, minuta) {
    const data = await fetchGraphQL('hu13', `mutation($i: FinalizarDailyInput!) { finalizarDaily(input: $i) }`,
      { i: { idDaily: Number(idDaily), asistentes: asistentes.map(Number), minuta } });
    return data.finalizarDaily;
}

// datos: { idDaily, queTermine, queHareHoy, impedimento }
export async function enviarActualizacion(datos) {
    const data = await fetchGraphQL('hu13', `mutation($i: ActualizacionInput!) { enviarActualizacion(input: $i) }`,
      { i: { ...datos, idDaily: Number(datos.idDaily), impedimento: datos.impedimento || null } });
    return data.enviarActualizacion;
}

// Aviso de que no podré asistir a una Daily programada (y retirarlo si al final sí puedo)
export async function avisarAusencia(idDaily, motivo) {
    const data = await fetchGraphQL('hu13', `mutation($id: Int!, $m: String!) { avisarAusencia(idDaily: $id, motivo: $m) }`,
      { id: Number(idDaily), m: motivo });
    return data.avisarAusencia;
}

export async function retirarAusencia(idDaily) {
    const data = await fetchGraphQL('hu13', `mutation($id: Int!) { retirarAusencia(idDaily: $id) }`, { id: Number(idDaily) });
    return data.retirarAusencia;
}
