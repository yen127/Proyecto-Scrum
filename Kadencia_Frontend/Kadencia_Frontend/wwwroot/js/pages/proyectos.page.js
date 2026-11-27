// =====================================================================
//  proyectos.html (HU-03) · conecta la gestión de proyectos con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.proyectos.state.
//  - Vista de gestión (PO / Admin / Scrum Master): todos los proyectos.
//  - Vista de miembro: solo "Mis proyectos".
//  En modo demo no se hace nada: la pantalla usa datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/proyectos.service.js?v=20261124a';

const K = window.Kadencia;

if (K && K.proyectos && !isDemo()) {
    const soloMios = K.view !== 'a';
    let usuarios = [], roles = [];

    async function cargar() {
        const proyectos = await api.listarProyectos(soloMios);
        K.proyectos.set({ live: true, proyectos, usuarios, roles });
    }

    K.proyectos.actions = {
        crear: async ({ datos }) => { const msg = await api.crearProyecto(datos); await cargar(); return msg; },
        editar: async ({ id, datos }) => { const msg = await api.editarProyecto(id, datos); await cargar(); return msg; },
        cerrar: async ({ id }) => { const msg = await api.cambiarEstadoProyecto(id, 'Cerrado'); await cargar(); return msg; },
        reabrir: async ({ id }) => { const msg = await api.cambiarEstadoProyecto(id, 'Activo'); await cargar(); return msg; }
    };

    try {
        // Personas y roles solo hacen falta en la vista de gestión (formulario)
        if (!soloMios) ({ usuarios, roles } = await api.datosFormulario());
        await cargar();
    } catch (e) {
        K.proyectos.set({ live: true, error: e.message, proyectos: [], usuarios, roles });
    }
    K.render();
}
