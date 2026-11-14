// HU-02 · Usuarios y roles
// Cada función = una query/mutation de la API HU-02_Gestion_usuarios_roles (puerto 7206)
import { fetchGraphQL } from '../api.js?v=20261109f';

// Lista simple (se mantiene por compatibilidad)
export async function listarUsuarios() {
    const data = await fetchGraphQL('hu02', `
      query {
        listarUsuarios { id nombre correo activo roles }
      }`);
    return data.listarUsuarios;
}

// Lista para la pantalla de gestión: con ids de roles y si está bloqueado
export async function usuariosGestion() {
    const data = await fetchGraphQL('hu02', `
      query {
        usuariosGestion { idUsuario nombre correo activo bloqueado ultimoAcceso roles idsRoles }
      }`);
    return data.usuariosGestion;
}

export async function listarRoles() {
    const data = await fetchGraphQL('hu02', `query { listarRoles { id nombre } }`);
    return data.listarRoles;
}

// idsRoles: uno o varios roles. La contraseña se encripta en la API (BCrypt).
export async function crearUsuario({ nombre, correo, password, idsRoles }) {
    const data = await fetchGraphQL('hu02', `
      mutation Crear($input: CrearUsuarioInput!) {
        crearUsuario(input: $input)
      }`, { input: { nombre, correo, password, idRol: idsRoles[0], idsRoles } });
    return data.crearUsuario; // mensaje del stored procedure
}

export async function editarUsuario(idUsuario, { nombre, correo, idsRoles }) {
    const data = await fetchGraphQL('hu02', `
      mutation Editar($id: Int!, $input: EditarUsuarioInput!) {
        editarUsuario(idUsuario: $id, input: $input)
      }`, { id: Number(idUsuario), input: { nombre, correo, idsRoles } });
    return data.editarUsuario;
}

export async function cambiarEstadoUsuario(idUsuario, activo) {
    const data = await fetchGraphQL('hu02', `
      mutation Estado($id: Int!, $activo: Boolean!) {
        cambiarEstadoUsuario(idUsuario: $id, activo: $activo)
      }`, { id: Number(idUsuario), activo });
    return data.cambiarEstadoUsuario;
}
