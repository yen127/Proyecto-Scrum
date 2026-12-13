// =====================================================================
//  kanban.html (HU-08) · conecta el tablero con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.kanban.state.
//  Aquí se cargan los Sprints y sus tareas y se define la acción de mover.
//  En modo demo no se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/kanban.service.js?v=20261206a';

const K = window.Kadencia;

if (K && K.kanban && !isDemo()) {
    const params = new URLSearchParams(location.search);
    const st = () => K.kanban.state;

    async function cargar(idSprint) {
        const sprints = st().sprints && st().sprints.length ? st().sprints : await api.listarSprints();
        if (!sprints.length) { K.kanban.set({ live: true, loading: false, sprints: [], idSprint: null, tareas: [] }); return; }

        const pedido = Number(idSprint ?? params.get('sprint'));
        const id = sprints.some(s => s.idSprint === pedido)
            ? pedido
            : (st().idSprint ?? (sprints.find(s => s.estado === 'En curso') || sprints[0]).idSprint);

        const tareas = await api.tablero(id);
        K.kanban.set({ live: true, loading: false, error: null, sprints, idSprint: id, tareas });
    }

    // kadencia-ui.js llama estas funciones y luego vuelve a dibujar.
    K.kanban.actions = {
        sprint: async ({ id }) => { history.replaceState(null, '', '?sprint=' + id); K.kanban.set({ resp: '', hist: '' }); await cargar(Number(id)); },
        mover: async ({ id, estado }) => { const msg = await api.moverTarea(id, estado); await cargar(st().idSprint); return msg; }
    };

    try {
        await cargar();
    } catch (e) {
        K.kanban.set({ live: true, loading: false, error: e.message, sprints: [], idSprint: null, tareas: [] });
    }
    K.render();
}
