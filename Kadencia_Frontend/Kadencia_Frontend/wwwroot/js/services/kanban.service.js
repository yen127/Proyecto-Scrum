// HU-08 · Tablero SCRUM/Kanban (API HU-08_Tablero_Kanban, puerto 7108)
// Cada función = una query/mutation de esa API. fetchGraphQL('hu08', ...) la llama por el servidor del frontend.
import { fetchGraphQL } from '../api.js?v=20261124a';

export async function listarSprints() {
    const data = await fetchGraphQL('hu08', `
      query { listarSprintsTablero { idSprint idProyecto nombreProyecto nombre estado fechaInicio fechaFin } }`);
    return data.listarSprintsTablero;
}

export async function tablero(idSprint) {
    const data = await fetchGraphQL('hu08', `
      query($id: Int!) {
        tableroSprint(idSprint: $id) {
          idTarea codigo titulo idHistoria codigoHistoria tituloHistoria ordenBacklog idResponsable responsable
          estado estimacionHoras horasReales horasRestantes fechaEntrega situacionEntrega bloqueada
        }
      }`, { id: Number(idSprint) });
    return data.tableroSprint;
}

// Mover una tarjeta: estado = 'Pendiente' | 'En progreso' | 'En revisión' | 'Finalizado'
export async function moverTarea(idTarea, estado) {
    const data = await fetchGraphQL('hu08', `mutation($id: Int!, $e: String!) { moverTarea(idTarea: $id, estado: $e) }`,
      { id: Number(idTarea), e: estado });
    return data.moverTarea;
}
