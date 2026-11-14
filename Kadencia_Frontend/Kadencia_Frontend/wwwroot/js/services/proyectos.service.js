// HU-03 · Gestión de proyectos (API HU-03_Proyectos, puerto 7251)
import { fetchGraphQL } from '../api.js?v=20261109f';

const PROYECTO = `idProyecto codigo nombre descripcion fechaInicio fechaFin estado productOwner scrumMaster
  cantidadMiembros historias historiasTerminadas sprintActivo miRol
  miembros { idUsuario nombre correo rol }`;

// soloMios = true: solo los proyectos donde participa el usuario de la sesión
export async function listarProyectos(soloMios = false) {
    const data = await fetchGraphQL('hu03', `
      query($m: Boolean!) { listarProyectos(soloMios: $m) { ${PROYECTO} } }`, { m: soloMios });
    return data.listarProyectos;
}

// Lo que necesita el formulario: personas y roles permitidos
export async function datosFormulario() {
    const data = await fetchGraphQL('hu03', `
      query { listarUsuariosAsignables { idUsuario nombre correo roles } listarRolesProyecto }`);
    return { usuarios: data.listarUsuariosAsignables, roles: data.listarRolesProyecto };
}

// datos: { nombre, descripcion, fechaInicio: 'yyyy-MM-dd', fechaFin, estado, miembros: [{ idUsuario, rol }] }
const entrada = (d) => ({ ...d, miembros: d.miembros.map(m => ({ idUsuario: Number(m.idUsuario), rol: m.rol })) });

export async function crearProyecto(datos) {
    const data = await fetchGraphQL('hu03', `
      mutation($i: ProyectoInput!) { crearProyecto(input: $i) }`, { i: entrada(datos) });
    return data.crearProyecto;
}

export async function editarProyecto(idProyecto, datos) {
    const data = await fetchGraphQL('hu03', `
      mutation($id: Int!, $i: ProyectoInput!) { editarProyecto(idProyecto: $id, input: $i) }`,
      { id: Number(idProyecto), i: entrada(datos) });
    return data.editarProyecto;
}

// estado: 'Cerrado' para cerrar, 'Activo' para reabrir
export async function cambiarEstadoProyecto(idProyecto, estado) {
    const data = await fetchGraphQL('hu03', `
      mutation($id: Int!, $e: String!) { cambiarEstadoProyecto(idProyecto: $id, estado: $e) }`,
      { id: Number(idProyecto), e: estado });
    return data.cambiarEstadoProyecto;
}
