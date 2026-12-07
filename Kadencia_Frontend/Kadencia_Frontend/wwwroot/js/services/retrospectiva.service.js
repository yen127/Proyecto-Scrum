// HU-11 · Retrospectiva (API HU-11_Retrospectiva, puerto 7111)
// Cada función = una query/mutation de esa API. fetchGraphQL('hu11', ...) la llama por el servidor del frontend.
import { fetchGraphQL } from '../api.js?v=20261124a';

export async function listar() {
    const data = await fetchGraphQL('hu11', `
      query { listarRetrospectivas { idSprint idProyecto nombreProyecto nombreSprint estadoSprint fechaInicio fechaFin
              idRetro estadoRetro abiertaEn cerradaEn positivos mejoras ideas acciones accionesCumplidas } }`);
    return data.listarRetrospectivas;
}

// Todo el detalle de una retrospectiva en UNA sola petición
export async function detalle(idRetro) {
    const ACC = 'idAccion idRetro descripcion idResponsable responsable fechaLimite estado vencida nombreSprint';
    const data = await fetchGraphQL('hu11', `
      query($id: Int!) {
        items: itemsRetro(idRetro: $id) { idItem idUsuario nombre categoria descripcion creadoEn }
        acciones: accionesRetro(idRetro: $id) { ${ACC} }
        anteriores: accionesAnteriores(idRetro: $id) { ${ACC} }
        resumen: resumenRetro(idRetro: $id) { idUsuario nombre rolProyecto horasPlanificadas horasReales tareas tareasFinalizadas impedimentos }
      }`, { id: Number(idRetro) });
    return data; // { items, acciones, anteriores, resumen }
}

export async function abrir(idSprint) {
    const data = await fetchGraphQL('hu11', `mutation($id: Int!) { abrirRetrospectiva(idSprint: $id) }`, { id: Number(idSprint) });
    return data.abrirRetrospectiva;
}

export async function cerrar(idRetro) {
    const data = await fetchGraphQL('hu11', `mutation($id: Int!) { cerrarRetrospectiva(idRetro: $id) }`, { id: Number(idRetro) });
    return data.cerrarRetrospectiva;
}

// categoria: 'positivo' | 'mejora' | 'accion'
export async function agregarItem(idRetro, { categoria, descripcion }) {
    const data = await fetchGraphQL('hu11', `mutation($i: ItemRetroInput!) { agregarItemRetro(input: $i) }`,
      { i: { idRetro: Number(idRetro), categoria, descripcion } });
    return data.agregarItemRetro;
}

export async function quitarItem(idItem) {
    const data = await fetchGraphQL('hu11', `mutation($id: Int!) { eliminarItemRetro(idItem: $id) }`, { id: Number(idItem) });
    return data.eliminarItemRetro;
}

// datos: { descripcion, idResponsable, fechaLimite: 'yyyy-MM-dd' }
export async function agregarAccion(idRetro, datos) {
    const data = await fetchGraphQL('hu11', `mutation($i: AccionRetroInput!) { agregarAccionRetro(input: $i) }`,
      { i: { idRetro: Number(idRetro), ...datos, idResponsable: Number(datos.idResponsable) } });
    return data.agregarAccionRetro;
}

export async function quitarAccion(idAccion) {
    const data = await fetchGraphQL('hu11', `mutation($id: Int!) { eliminarAccionRetro(idAccion: $id) }`, { id: Number(idAccion) });
    return data.eliminarAccionRetro;
}

// estado: 'Pendiente' | 'En curso' | 'Cumplida'
export async function estadoAccion(idAccion, estado) {
    const data = await fetchGraphQL('hu11', `mutation($id: Int!, $e: String!) { actualizarEstadoAccion(idAccion: $id, estado: $e) }`,
      { id: Number(idAccion), e: estado });
    return data.actualizarEstadoAccion;
}
