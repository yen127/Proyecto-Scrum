// =====================================================================
//  api.js · conexión con el backend
//
//  Las pantallas NO llaman directo a las APIs ni manejan el token:
//  llaman a /api/{hu}/graphql en este mismo sitio, y el servidor del
//  frontend (Program.cs) reenvía la consulta a la API de esa HU usando
//  el token que guarda en la sesión del servidor.
//  Las direcciones de las 7 APIs están en appsettings.json ("Apis").
// =====================================================================

const nombreHU = (hu) => hu.toUpperCase().replace('HU', 'HU-');

// Borra los datos de la sesión guardados en el navegador (solo nombre, rol...; nunca el token)
export function limpiarSesionLocal() {
    ['kadencia_user', 'kadencia_demo', 'kadencia_token'].forEach(k => localStorage.removeItem(k));
}

/**
 * Ejecuta una query o mutation en la API de la HU indicada y devuelve `data`.
 * Ejemplo: await fetchGraphQL('hu02', `query { usuariosGestion { idUsuario nombre } }`)
 * Si la API responde con errores, lanza un Error con el mensaje.
 */
export async function fetchGraphQL(hu, query, variables = {}) {
    let response;
    try {
        response = await fetch(`/api/${hu}/graphql`, {
            method: 'POST',
            credentials: 'same-origin',                 // manda la cookie de sesión (HttpOnly)
            headers: { 'Content-Type': 'application/json', 'X-Kadencia': '1' },
            body: JSON.stringify({ query, variables })
        });
    } catch {
        throw new Error('No se pudo conectar con el servidor de Kadencia. Verifica que el frontend esté corriendo.');
    }

    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error(`La API ${nombreHU(hu)} respondió con un error (${response.status}).`);
    }

    if (result.errors?.length) {
        const err = result.errors[0];

        // Sesión vencida o inexistente -> volver al login
        if (response.status === 401 || err.extensions?.code === 'AUTH_NOT_AUTHENTICATED') {
            limpiarSesionLocal();
            location.replace('login.html?expirada=1');
        }
        // Sin permiso: el rol del usuario no alcanza para esta operación
        if (err.extensions?.code === 'AUTH_NOT_AUTHORIZED' || /not authorized to access/i.test(err.message))
            throw new Error(`Tu rol no tiene permiso para esta operación (API ${nombreHU(hu)}).`);
        // Si la API no conoce la consulta, casi siempre es una versión vieja de esa API
        if (/does not exist on the type/i.test(err.message))
            throw new Error(`La API ${nombreHU(hu)} no tiene esta operación: probablemente está corriendo una versión vieja. (${err.message})`);
        throw new Error(err.message);
    }

    return result.data;
}

/** true cuando se entró con los botones "Demo" del login (sin API). */
export const isDemo = () => localStorage.getItem('kadencia_demo') === '1';
