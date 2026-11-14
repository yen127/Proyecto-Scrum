// HU-01 · Inicio de sesión
// El servidor del frontend (Program.cs) llama a la API HU-01, guarda el token
// en la sesión del servidor y aquí solo devuelve los datos para mostrar.

async function llamar(ruta, cuerpo) {
    let resp;
    try {
        resp = await fetch(ruta, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'X-Kadencia': '1' },
            body: cuerpo ? JSON.stringify(cuerpo) : null
        });
    } catch {
        throw new Error('No se pudo conectar con el servidor de Kadencia.');
    }
    const datos = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(datos.message || `Error del servidor (${resp.status}).`);
    return datos;
}

// Devuelve { id, nombre, email, rol, exp }. El token se queda en el servidor.
export async function login(email, password) {
    const { user } = await llamar('/auth/login', { email, password });
    return user;
}

export async function logout() {
    try { await llamar('/auth/logout'); } catch { /* si no responde, igual se limpia lo local */ }
}
