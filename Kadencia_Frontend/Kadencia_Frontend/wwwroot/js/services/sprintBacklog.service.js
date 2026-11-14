// HU-06 · Sprint Backlog (API HU-06_Historias_Sprints, puerto 7000)
import { fetchGraphQL } from '../api.js?v=20261109f';

const SPRINT = `idSprint idProyecto nombreProyecto nombre objetivo fechaInicio fechaFin
                capacidad estado compromisoConfirmado fechaCompromiso puntosComprometidos cantidadHistorias`;
const HISTORIA = `idHistoria codigo descripcion prioridad estimacion estado cantidadCriterios seleccionable motivo`;

export async function listarSprints(idProyecto = null) {
    const data = await fetchGraphQL('hu06', `
      query($idProyecto: Int) { listarSprints(idProyecto: $idProyecto) { ${SPRINT} } }`, { idProyecto });
    return data.listarSprints;
}

// Todo lo que necesita la pantalla en UNA sola petición (3 consultas a la vez)
export async function obtenerPlanificacion(idSprint) {
    const data = await fetchGraphQL('hu06', `
      query($id: Int!) {
        sprint: obtenerSprint(idSprint: $id) { ${SPRINT} }
        seleccionadas: listarHistoriasSprint(idSprint: $id) { ${HISTORIA} }
        disponibles: listarHistoriasDisponibles(idSprint: $id) { ${HISTORIA} }
      }`, { id: Number(idSprint) });
    return data; // { sprint, seleccionadas, disponibles }
}

export async function agregarHistoria(idSprint, idHistoria) {
    const data = await fetchGraphQL('hu06', `
      mutation($s: Int!, $h: Int!) { agregarHistoriaSprint(idSprint: $s, idHistoria: $h) }`,
      { s: Number(idSprint), h: Number(idHistoria) });
    return data.agregarHistoriaSprint;
}

export async function quitarHistoria(idSprint, idHistoria) {
    const data = await fetchGraphQL('hu06', `
      mutation($s: Int!, $h: Int!) { quitarHistoriaSprint(idSprint: $s, idHistoria: $h) }`,
      { s: Number(idSprint), h: Number(idHistoria) });
    return data.quitarHistoriaSprint;
}

export async function confirmarCompromiso(idSprint) {
    const data = await fetchGraphQL('hu06', `
      mutation($s: Int!) { confirmarCompromisoSprint(idSprint: $s) }`, { s: Number(idSprint) });
    return data.confirmarCompromisoSprint;
}
