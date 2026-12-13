// =====================================================================
//  retrospectiva.html (HU-11) · conecta la retrospectiva con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.retro.state.
//  Aquí se cargan los Sprints con su retrospectiva (selector e historial)
//  y el detalle de la elegida, y se definen las acciones.
//  En modo demo no se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/retrospectiva.service.js?v=20261206a';

const K = window.Kadencia;

if (K && K.retro && !isDemo()) {
    const params = new URLSearchParams(location.search);
    const vacio = { items: [], acciones: [], anteriores: [], resumen: [] };
    const st = () => K.retro.state;

    // Siempre se recarga la lista: los conteos del historial cambian con cada aporte o acción
    async function cargar(idSprint) {
        const sprints = await api.listar();
        if (!sprints.length) { K.retro.set({ live: true, sprints: [], idSprint: null, ...vacio }); return; }

        const pedido = Number(idSprint ?? params.get('sprint'));
        const id = sprints.some(s => s.idSprint === pedido)
            ? pedido
            : (st().idSprint ?? sprints[0].idSprint); // primero viene la abierta o el Sprint en curso

        const s = sprints.find(x => x.idSprint === id);
        const det = s.idRetro ? await api.detalle(s.idRetro) : vacio;
        K.retro.set({ live: true, sprints, idSprint: id, ...det });
    }

    const actual = () => st().sprints.find(s => s.idSprint === st().idSprint);
    const recargar = async (msg) => { await cargar(st().idSprint); return msg; };

    K.retro.actions = {
        ver: async ({ id }) => { history.replaceState(null, '', '?sprint=' + id); await cargar(Number(id)); },
        abrir: async ({ id }) => recargar(await api.abrir(id)),
        cerrar: async ({ id }) => recargar(await api.cerrar(id)),
        agregarItem: async ({ datos }) => recargar(await api.agregarItem(actual().idRetro, datos)),
        quitarItem: async ({ id }) => recargar(await api.quitarItem(id)),
        agregarAccion: async ({ datos }) => recargar(await api.agregarAccion(actual().idRetro, datos)),
        quitarAccion: async ({ id }) => recargar(await api.quitarAccion(id)),
        estadoAccion: async ({ id, estado }) => recargar(await api.estadoAccion(id, estado))
    };

    try {
        await cargar();
    } catch (e) {
        K.retro.set({ live: true, error: e.message, sprints: [], idSprint: null, ...vacio });
    }
    K.render();
}
