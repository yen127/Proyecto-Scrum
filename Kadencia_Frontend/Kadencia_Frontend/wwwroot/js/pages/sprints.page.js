// =====================================================================
//  sprints.html (HU-05) · conecta la gestión de Sprints con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.sprints.state.
//  Aquí se cargan los proyectos y Sprints reales y se definen las acciones
//  (cambiar de proyecto, crear, editar, iniciar, cerrar).
//  En modo demo no se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/sprints.service.js?v=20261112a';

const K = window.Kadencia;

if (K && K.sprints && !isDemo()) {
    const params = new URLSearchParams(location.search);

    async function cargar(idProyecto) {
        const proyectos = K.sprints.state.proyectos.length ? K.sprints.state.proyectos : await api.listarProyectos();
        if (!proyectos.length) {
            K.sprints.set({ live: true, proyectos: [], idProyecto: null, sprints: [] });
            return;
        }
        const pedido = Number(idProyecto ?? params.get('proyecto'));
        const id = proyectos.some(p => p.idProyecto === pedido)
            ? pedido
            : (K.sprints.state.idProyecto ?? (proyectos.find(p => p.estado !== 'Cerrado') || proyectos[0]).idProyecto);
        const sprints = await api.listarSprints(id);
        K.sprints.set({ live: true, proyectos, idProyecto: id, sprints });
    }

    const idProyecto = () => K.sprints.state.idProyecto;

    // kadencia-ui.js llama estas funciones y luego vuelve a dibujar.
    // Lo que devuelven se muestra como mensaje; si lanzan error, se muestra el error.
    K.sprints.actions = {
        proyecto: async ({ id }) => {
            history.replaceState(null, '', '?proyecto=' + id);
            await cargar(Number(id));
        },
        crear: async ({ datos }) => { const msg = await api.crearSprint(idProyecto(), datos); await cargar(idProyecto()); return msg; },
        editar: async ({ id, datos }) => { const msg = await api.editarSprint(id, datos); await cargar(idProyecto()); return msg; },
        iniciar: async ({ id }) => { const msg = await api.iniciarSprint(id); await cargar(idProyecto()); return msg; },
        cerrar: async ({ id }) => { const msg = await api.cerrarSprint(id); await cargar(idProyecto()); return msg; }
    };

    try {
        await cargar();
    } catch (e) {
        K.sprints.set({ live: true, error: e.message, proyectos: [], idProyecto: null, sprints: [] });
    }
    K.render();
}
