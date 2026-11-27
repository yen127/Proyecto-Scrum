// HU-05 · Gestión de Sprints (API HU-05_Sprints, puerto 7036)
// Cada función = una query/mutation de esa API. fetchGraphQL('hu05', ...) la llama por el servidor del frontend.
import { fetchGraphQL } from '../api.js?v=20261124a';

const SPRINT = `idSprint idProyecto nombreProyecto numero nombre objetivo fechaInicio fechaFin capacidad estado
                compromisoConfirmado puntosComprometidos cantidadHistorias historiasTerminadas cantidadTareas
                horasEstimadas diasTotales diasTranscurridos`;

export async function listarProyectos() {
    const data = await fetchGraphQL('hu05', `query { listarProyectos { idProyecto codigo nombre estado } }`);
    return data.listarProyectos;
}

export async function listarSprints(idProyecto = null) {
    const data = await fetchGraphQL('hu05', `
      query($idProyecto: Int) { listarSprints(idProyecto: $idProyecto) { ${SPRINT} } }`, { idProyecto });
    return data.listarSprints;
}

// datos: { nombre, objetivo, fechaInicio: 'yyyy-MM-dd', fechaFin: 'yyyy-MM-dd', capacidad }
export async function crearSprint(idProyecto, datos) {
    const data = await fetchGraphQL('hu05', `
      mutation($i: SprintInput!) { crearSprint(input: $i) }`,
      { i: { idProyecto: Number(idProyecto), ...datos, capacidad: Number(datos.capacidad) } });
    return data.crearSprint; // mensaje del stored procedure
}

export async function editarSprint(idSprint, datos) {
    const data = await fetchGraphQL('hu05', `
      mutation($id: Int!, $i: SprintInput!) { editarSprint(idSprint: $id, input: $i) }`,
      { id: Number(idSprint), i: { idProyecto: 0, ...datos, capacidad: Number(datos.capacidad) } });
    return data.editarSprint;
}

export async function iniciarSprint(idSprint) {
    const data = await fetchGraphQL('hu05', `mutation($id: Int!) { iniciarSprint(idSprint: $id) }`, { id: Number(idSprint) });
    return data.iniciarSprint;
}

export async function cerrarSprint(idSprint) {
    const data = await fetchGraphQL('hu05', `mutation($id: Int!) { cerrarSprint(idSprint: $id) }`, { id: Number(idSprint) });
    return data.cerrarSprint;
}
