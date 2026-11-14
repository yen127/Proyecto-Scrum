// HU-04 · Product Backlog (API HU-04_Historias_Usuario, puerto 7181)
import { fetchGraphQL } from '../api.js?v=20261109f';

const HISTORIA = `idHistoria codigo comoRol quiero paraBeneficio descripcion prioridad estimacion
  estado ordenBacklog esCritica aprobacion observacionesAjuste aprobadoPor aprobadoEn nombreSprint
  criterios { idCriterio descripcion aprobado cumplido evidenciaUrl validadoPor validadoEn }`;

export async function listarProyectos() {
    const data = await fetchGraphQL('hu04', `query { listarProyectos { idProyecto codigo nombre estado } }`);
    return data.listarProyectos;
}

export async function productBacklog(idProyecto) {
    const data = await fetchGraphQL('hu04', `
      query($p: Int!) { productBacklog(idProyecto: $p) { ${HISTORIA} } }`, { p: Number(idProyecto) });
    return data.productBacklog;
}

// datos: { comoRol, quiero, paraBeneficio, descripcion, prioridad, estimacion, esCritica, criterios: [] }
export async function crearHistoria(idProyecto, datos) {
    const data = await fetchGraphQL('hu04', `
      mutation($i: HistoriaInput!) { crearHistoria(input: $i) }`,
      { i: { ...datos, idProyecto: Number(idProyecto) } });
    return data.crearHistoria;
}

export async function editarHistoria(idHistoria, datos) {
    const data = await fetchGraphQL('hu04', `
      mutation($id: Int!, $i: HistoriaInput!) { editarHistoria(idHistoria: $id, input: $i) }`,
      { id: Number(idHistoria), i: { ...datos, idProyecto: 0 } });
    return data.editarHistoria;
}

const simple = (campo, args) => async (vars) => {
    const decl = Object.entries(args).map(([k, t]) => `$${k}: ${t}`).join(', ');
    const uso = Object.keys(args).map(k => `${k}: $${k}`).join(', ');
    const data = await fetchGraphQL('hu04', `mutation(${decl}) { ${campo}(${uso}) }`, vars);
    return data[campo];
};

export const desactivarHistoria = (id) => simple('desactivarHistoria', { idHistoria: 'Int!' })({ idHistoria: Number(id) });
export const moverHistoria = (id, direccion) => simple('moverHistoria', { idHistoria: 'Int!', direccion: 'Int!' })({ idHistoria: Number(id), direccion });
export const aprobarHistoria = (id) => simple('aprobarHistoria', { idHistoria: 'Int!' })({ idHistoria: Number(id) });
export const solicitarAjustes = (id, observaciones) => simple('solicitarAjustes', { idHistoria: 'Int!', observaciones: 'String!' })({ idHistoria: Number(id), observaciones });
export const marcarCriterioCumplido = (idCriterio, evidenciaUrl) => simple('marcarCriterioCumplido', { idCriterio: 'Int!', evidenciaUrl: 'String!' })({ idCriterio: Number(idCriterio), evidenciaUrl });
export const validarCriterio = (idCriterio, aceptado, comentario = null) => simple('validarCriterio', { idCriterio: 'Int!', aceptado: 'Boolean!', comentario: 'String' })({ idCriterio: Number(idCriterio), aceptado, comentario });
export const aceptarHistoria = (id) => simple('aceptarHistoria', { idHistoria: 'Int!' })({ idHistoria: Number(id) });
