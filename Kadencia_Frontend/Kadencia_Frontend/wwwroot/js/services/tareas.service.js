// HU-07 · Gestión de tareas (API HU-07_Tareas, puerto 7081)
import { fetchGraphQL } from '../api.js?v=20261124a';

const TAREA = `idTarea codigo titulo idHistoria codigoHistoria descripcionHistoria idResponsable responsable estado
               estimacionHoras horasReales horasRestantes fechaEntrega fechaEntregaReal preavisoHoras
               situacionEntrega bloqueada`;

export async function listarSprints() {
    const data = await fetchGraphQL('hu07', `query { listarSprints { idSprint idProyecto nombreProyecto nombre estado fechaInicio fechaFin } }`);
    return data.listarSprints;
}

// Todo lo que necesita la pantalla en UNA sola petición
export async function obtenerSprint(idSprint, soloMias) {
    const data = await fetchGraphQL('hu07', `
      query($id: Int!, $mias: Boolean!) {
        tareas: listarTareas(idSprint: $id, soloMias: $mias) { ${TAREA} }
        historias: listarHistoriasSprint(idSprint: $id) { idHistoria codigo descripcion estado }
        responsables: listarResponsables(idSprint: $id) { idUsuario nombre rol }
        historial: listarHistorial(idSprint: $id) { idCambio codigo usuario accion detalle fecha }
      }`, { id: Number(idSprint), mias: !!soloMias });
    return data; // { tareas, historias, responsables, historial }
}

// datos: { idHistoria, titulo, idResponsable, estimacionHoras, estado, fechaEntrega, preavisoHoras }
export async function crearTarea(idSprint, datos) {
    const data = await fetchGraphQL('hu07', `mutation($i: TareaInput!) { crearTarea(input: $i) }`,
      { i: { idSprint: Number(idSprint), ...normalizar(datos) } });
    return data.crearTarea;
}

export async function editarTarea(idTarea, datos) {
    const data = await fetchGraphQL('hu07', `mutation($id: Int!, $i: TareaInput!) { editarTarea(idTarea: $id, input: $i) }`,
      // La API pide estos campos aunque al editar no se usen (idSprint, idHistoria y estado): se mandan con valores neutros
      { id: Number(idTarea), i: { idSprint: 0, idHistoria: 0, estado: 'Pendiente', ...normalizar(datos) } });
    return data.editarTarea;
}

// datos: { estado, horasRestantes, horasReales, evidenciaUrl, comentario }
export async function actualizarAvance(idTarea, datos) {
    const data = await fetchGraphQL('hu07', `mutation($id: Int!, $a: AvanceInput!) { actualizarAvanceTarea(idTarea: $id, input: $a) }`,
      { id: Number(idTarea), a: { ...datos, horasRestantes: Number(datos.horasRestantes), horasReales: Number(datos.horasReales) } });
    return data.actualizarAvanceTarea;
}

export async function eliminarTarea(idTarea) {
    const data = await fetchGraphQL('hu07', `mutation($id: Int!) { eliminarTarea(idTarea: $id) }`, { id: Number(idTarea) });
    return data.eliminarTarea;
}

function normalizar(d) {
    return {
        ...d,
        idHistoria: Number(d.idHistoria || 0),
        idResponsable: Number(d.idResponsable),
        estimacionHoras: Number(d.estimacionHoras),
        preavisoHoras: Number(d.preavisoHoras ?? 24),
        fechaEntrega: d.fechaEntrega || null
    };
}
