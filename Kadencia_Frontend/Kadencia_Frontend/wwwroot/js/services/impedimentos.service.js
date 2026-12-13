// HU-09 · Impedimentos (API HU-09_Impedimentos, puerto 7109)
// Cada función = una query/mutation de esa API. fetchGraphQL('hu09', ...) la llama por el servidor del frontend,
// que agrega el token de la sesión. El usuario nunca se manda desde aquí: la API lo toma del token.
import { fetchGraphQL } from '../api.js?v=20261124a';

const IMPEDIMENTO = `idImpedimento idProyecto codigoProyecto idHistoria codigoHistoria tituloHistoria idTarea codigoTarea tituloTarea
                     descripcion prioridad estado idReportadoPor reportadoPor idResponsable responsable fechaReporte fechaLimite
                     solucion fechaSolucion solucionAprobada aprobadoPor aprobadoEn diasAbierto vencido idDaily idSprintDaily fechaDaily`;

export async function listarProyectos() {
    const data = await fetchGraphQL('hu09', `query { listarProyectosImpedimentos { idProyecto codigo nombre estado miRol vigentes } }`);
    return data.listarProyectosImpedimentos;
}

export async function listarImpedimentos(idProyecto) {
    const data = await fetchGraphQL('hu09', `
      query($p: Int!) { listarImpedimentos(idProyecto: $p) { ${IMPEDIMENTO} } }`, { p: Number(idProyecto) });
    return data.listarImpedimentos;
}

// Los bloqueos vigentes y los reportados en las fechas del Sprint: los usa la Daily Scrum (HU-13)
export async function impedimentosSprint(idSprint) {
    const data = await fetchGraphQL('hu09', `
      query($s: Int!) { impedimentosSprint(idSprint: $s) { ${IMPEDIMENTO} } }`, { s: Number(idSprint) });
    return data.impedimentosSprint;
}

// Historias, tareas y responsables del formulario, en UNA sola petición
export async function opciones(idProyecto) {
    const data = await fetchGraphQL('hu09', `
      query($p: Int!) {
        historias: historiasImpedimento(idProyecto: $p) { idHistoria codigo titulo estado }
        tareas: tareasImpedimento(idProyecto: $p) { idTarea codigo titulo idHistoria estado }
        responsables: responsablesImpedimento(idProyecto: $p) { idUsuario nombre rolProyecto }
      }`, { p: Number(idProyecto) });
    return data; // { historias, tareas, responsables }
}

// datos: { idProyecto, descripcion, prioridad, idHistoria, idTarea, fechaLimite, idResponsable }
export async function registrar(datos) {
    const data = await fetchGraphQL('hu09', `
      mutation($i: ImpedimentoInput!) { registrarImpedimento(input: $i) { idImpedimento mensaje } }`, { i: datos });
    return data.registrarImpedimento; // { idImpedimento, mensaje }
}

export async function editar(idImpedimento, datos) {
    const data = await fetchGraphQL('hu09', `
      mutation($id: Int!, $i: EditarImpedimentoInput!) { editarImpedimento(idImpedimento: $id, input: $i) }`,
      { id: Number(idImpedimento), i: datos });
    return data.editarImpedimento;
}

export async function asignar(idImpedimento, idResponsable) {
    const data = await fetchGraphQL('hu09', `
      mutation($id: Int!, $r: Int!) { asignarResponsable(idImpedimento: $id, idResponsable: $r) }`,
      { id: Number(idImpedimento), r: Number(idResponsable) });
    return data.asignarResponsable;
}

export async function resolver(idImpedimento, solucion, fechaSolucion, aprobar) {
    const data = await fetchGraphQL('hu09', `
      mutation($i: ResolverImpedimentoInput!) { resolverImpedimento(input: $i) }`,
      { i: { idImpedimento: Number(idImpedimento), solucion, fechaSolucion, aprobar: !!aprobar } });
    return data.resolverImpedimento;
}

export async function aprobar(idImpedimento) {
    const data = await fetchGraphQL('hu09', `mutation($id: Int!) { aprobarSolucion(idImpedimento: $id) }`, { id: Number(idImpedimento) });
    return data.aprobarSolucion;
}

export async function reabrir(idImpedimento) {
    const data = await fetchGraphQL('hu09', `mutation($id: Int!) { reabrirImpedimento(idImpedimento: $id) }`, { id: Number(idImpedimento) });
    return data.reabrirImpedimento;
}
