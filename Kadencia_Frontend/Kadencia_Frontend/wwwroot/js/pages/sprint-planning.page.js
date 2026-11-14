// =====================================================================
//  sprint-planning.html (HU-06) · conecta la planificación con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.plan.state.
//  Aquí se carga ese estado desde la API y se definen las acciones
//  (agregar, quitar, confirmar, cambiar de Sprint).
//  En modo demo no se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261109f';
import * as api from '../services/sprintBacklog.service.js?v=20261109f';

const K = window.Kadencia;

if (K && K.plan && !isDemo()) {
    const params = new URLSearchParams(location.search);

    // Scrum Master / PO / Admin: el Sprint que se está planificando.
    // Miembro del equipo: el Sprint en curso.
    function elegirSprint(sprints) {
        const pedido = Number(params.get('sprint'));
        if (sprints.some(s => s.idSprint === pedido)) return pedido;
        const preferido = K.view === 'a'
            ? sprints.find(s => !['En curso', 'Cerrado'].includes(s.estado) && !s.compromisoConfirmado)
            : sprints.find(s => s.estado === 'En curso');
        return (preferido || sprints.find(s => s.estado !== 'Cerrado') || sprints[0]).idSprint;
    }

    async function cargar(idSprint) {
        const sprints = await api.listarSprints();
        if (!sprints.length) {
            K.plan.set({ live: true, sprints: [], sprint: null, seleccionadas: [], disponibles: [] });
            return;
        }
        const id = idSprint ?? elegirSprint(sprints);
        const { sprint, seleccionadas, disponibles } = await api.obtenerPlanificacion(id);
        K.plan.set({ live: true, sprints, sprint, seleccionadas, disponibles });
    }

    const idActual = () => K.plan.state.sprint.idSprint;

    // kadencia-ui.js llama estas funciones y luego vuelve a dibujar.
    // Lo que devuelven se muestra como mensaje; si lanzan error, se muestra el error.
    K.plan.actions = {
        sprint: async (id) => {
            history.replaceState(null, '', '?sprint=' + id);
            await cargar(Number(id));
        },
        add: async (idHistoria) => {
            const msg = await api.agregarHistoria(idActual(), idHistoria);
            await cargar(idActual());
            return msg;
        },
        remove: async (idHistoria) => {
            const msg = await api.quitarHistoria(idActual(), idHistoria);
            await cargar(idActual());
            return msg;
        },
        confirm: async () => {
            const msg = await api.confirmarCompromiso(idActual());
            await cargar(idActual());
            return msg;
        }
    };

    try {
        await cargar();
    } catch (e) {
        K.plan.set({ live: true, error: e.message, sprints: [], sprint: null, seleccionadas: [], disponibles: [] });
    }
    K.render();
}
