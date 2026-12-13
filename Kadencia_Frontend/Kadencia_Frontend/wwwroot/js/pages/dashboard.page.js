// =====================================================================
//  dashboard.html (HU-10) · conecta el dashboard con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.dashboard.state.
//  Aquí se cargan los Sprints disponibles (el actual y los anteriores) y los
//  indicadores del Sprint elegido. Se actualiza solo cada 30 segundos.
//  En modo demo no se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/dashboard.service.js?v=20261210a';

const K = window.Kadencia;

if (K && K.dashboard && !isDemo()) {
    const params = new URLSearchParams(location.search);
    const CADA_MS = 30000;
    const st = () => K.dashboard.state;
    const set = (parche) => K.dashboard.set(parche);

    async function cargar(idSprint) {
        const sprints = st().sprints.length ? st().sprints : await api.listarSprints();
        if (!sprints.length) {
            set({ loading: false, error: null, sprints: [], idSprint: null, data: null });
            return;
        }
        const pedido = Number(idSprint ?? params.get('sprint'));
        const id = sprints.some(s => s.idSprint === pedido)
            ? pedido
            : (st().idSprint ?? sprints[0].idSprint);   // la API manda primero el Sprint en curso
        const data = await api.dashboardSprint(id);
        if (!data) throw new Error('No se encontró el Sprint o no tienes acceso a él.');
        set({ loading: false, error: null, sprints, idSprint: id, data });
    }

    // kadencia-ui.js llama estas funciones y luego vuelve a dibujar.
    K.dashboard.actions = {
        sprint: async ({ id }) => {
            history.replaceState(null, '', '?sprint=' + id);
            await cargar(Number(id));
        }
    };

    try {
        await cargar();
    } catch (e) {
        set({ loading: false, error: e.message, sprints: [], idSprint: null, data: null });
    }
    K.render();

    // Los indicadores se refrescan solos; solo se redibuja si algo cambió
    setInterval(async () => {
        const s = st();
        if (document.hidden || !s.idSprint) return;
        try {
            const data = await api.dashboardSprint(s.idSprint);
            if (!data || JSON.stringify(data) === JSON.stringify(s.data)) return;
            set({ data });
            K.render();
        } catch { /* un corte puntual no rompe la pantalla; se reintenta en el próximo ciclo */ }
    }, CADA_MS);
}
