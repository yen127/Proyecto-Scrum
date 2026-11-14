// =====================================================================
//  usuarios.html (HU-02) · conecta la gestión de usuarios con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.usuarios.state.
//  Aquí se cargan los usuarios y roles reales y se definen las acciones
//  (crear, editar, activar, desactivar).
//  En modo demo, o para un miembro ("Mi perfil"), no se hace nada.
// =====================================================================
import { isDemo } from '../api.js?v=20261109f';
import * as api from '../services/usuarios.service.js?v=20261109f';

const K = window.Kadencia;

if (K && K.usuarios && !isDemo() && K.view === 'a') {
    let roles = [];

    async function cargar() {
        const usuarios = await api.usuariosGestion();
        K.usuarios.set({ live: true, usuarios, roles });
    }

    K.usuarios.actions = {
        crear: async ({ datos }) => { const msg = await api.crearUsuario(datos); await cargar(); return msg; },
        editar: async ({ id, datos }) => { const msg = await api.editarUsuario(id, datos); await cargar(); return msg; },
        desactivar: async ({ id }) => {
            await api.cambiarEstadoUsuario(id, false); await cargar();
            const u = K.usuarios.state.usuarios.find(x => x.idUsuario === Number(id));
            return `${u ? u.nombre : 'Usuario'} desactivado: ya no podrá iniciar sesión.`;
        },
        activar: async ({ id }) => {
            await api.cambiarEstadoUsuario(id, true); await cargar();
            const u = K.usuarios.state.usuarios.find(x => x.idUsuario === Number(id));
            return `${u ? u.nombre : 'Usuario'} activado.`;
        }
    };

    try {
        roles = await api.listarRoles();
        await cargar();
    } catch (e) {
        K.usuarios.set({ live: true, error: e.message, usuarios: [], roles });
    }
    K.render();
}
