// =====================================================================
//  tareas.html (HU-07) · conecta la gestión de tareas con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.tareas.state.
//  Aquí se cargan los Sprints y las tareas reales y se definen las acciones
//  (cambiar de Sprint, crear, editar, actualizar avance, eliminar).
//  El miembro del equipo ve solo SUS tareas; el Scrum Master / Administrador, todas.
//  En modo demo no se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261109f';
import * as api from '../services/tareas.service.js?v=20261114a';

const K = window.Kadencia;

if (K && K.tareas && !isDemo()) {
    const params = new URLSearchParams(location.search);
    const soloMias = () => K.view === 'c';

    async function cargar(idSprint) {
        const sprints = K.tareas.state.sprints.length ? K.tareas.state.sprints : await api.listarSprints();
        if (!sprints.length) {
            K.tareas.set({ live: true, sprints: [], idSprint: null, tareas: [], historias: [], responsables: [], historial: [] });
            return;
        }
        const pedido = Number(idSprint ?? params.get('sprint'));
        // la API ya ordena: el Sprint en curso primero
        const id = sprints.some(s => s.idSprint === pedido) ? pedido : (K.tareas.state.idSprint ?? sprints[0].idSprint);
        const d = await api.obtenerSprint(id, soloMias());
        K.tareas.set({ live: true, sprints, idSprint: id, ...d });
    }

    const idSprint = () => K.tareas.state.idSprint;

    K.tareas.actions = {
        sprint: async ({ id }) => {
            history.replaceState(null, '', '?sprint=' + id);
            await cargar(Number(id));
        },
        crear: async ({ datos }) => { const msg = await api.crearTarea(idSprint(), datos); await cargar(idSprint()); return msg; },
        editar: async ({ id, datos }) => { const msg = await api.editarTarea(id, datos); await cargar(idSprint()); return msg; },
        avance: async ({ id, datos }) => { const msg = await api.actualizarAvance(id, datos); await cargar(idSprint()); return msg; },
        eliminar: async ({ id }) => { const msg = await api.eliminarTarea(id); await cargar(idSprint()); return msg; }
    };

    try {
        await cargar();
    } catch (e) {
        K.tareas.set({ live: true, error: e.message, sprints: [], idSprint: null, tareas: [], historias: [], responsables: [], historial: [] });
    }
    K.render();
}
