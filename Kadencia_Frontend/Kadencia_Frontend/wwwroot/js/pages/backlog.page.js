// =====================================================================
//  backlog.html (HU-04) · conecta el Product Backlog con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.backlog.state.
//  Aquí se carga ese estado y se definen las acciones. En modo demo no
//  se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/backlog.service.js?v=20261124a';

const K = window.Kadencia;

if (K && K.backlog && !isDemo()) {
    const params = new URLSearchParams(location.search);
    const estado = () => K.backlog.state;

    async function cargar(idProyecto, seleccion) {
        const proyectos = await api.listarProyectos();
        if (!proyectos.length) {
            K.backlog.set({ live: true, proyectos: [], proyecto: null, historias: [] });
            return;
        }
        const pedido = Number(idProyecto ?? params.get('proyecto'));
        const proyecto = proyectos.find(p => p.idProyecto === pedido) || proyectos[0];
        const historias = await api.productBacklog(proyecto.idProyecto);
        const sel = historias.some(h => h.idHistoria === Number(seleccion)) ? Number(seleccion) : historias[0]?.idHistoria;
        K.backlog.set({ live: true, proyectos, proyecto, historias, sel });
    }

    // Después de cada cambio se recarga el backlog y se mantiene la historia seleccionada
    const recargar = async (msg, sel) => { await cargar(estado().proyecto.idProyecto, sel ?? estado().sel); return msg; };
    const idDeCriterio = (idCriterio) =>
        estado().historias.find(h => h.criterios.some(c => c.idCriterio === Number(idCriterio)))?.idHistoria;

    K.backlog.actions = {
        proyecto: async ({ id }) => { history.replaceState(null, '', '?proyecto=' + id); await cargar(Number(id)); },
        crear: async ({ datos }) => {
            const msg = await api.crearHistoria(estado().proyecto.idProyecto, datos);
            await cargar(estado().proyecto.idProyecto);
            const nueva = [...estado().historias].sort((a, b) => b.idHistoria - a.idHistoria)[0];
            if (nueva) estado().sel = nueva.idHistoria;
            return msg;
        },
        editar: async ({ id, datos }) => recargar(await api.editarHistoria(id, datos), id),
        desactivar: async ({ id }) => recargar(await api.desactivarHistoria(id), null),
        subir: async ({ id }) => recargar(await api.moverHistoria(id, -1), id),
        bajar: async ({ id }) => recargar(await api.moverHistoria(id, 1), id),
        aprobar: async ({ id }) => recargar(await api.aprobarHistoria(id), id),
        ajustes: async ({ id, texto }) => recargar(await api.solicitarAjustes(id, texto), id),
        aceptar: async ({ id }) => recargar(await api.aceptarHistoria(id), id),
        cumplido: async ({ idCriterio, texto }) => recargar(await api.marcarCriterioCumplido(idCriterio, texto), idDeCriterio(idCriterio)),
        validar: async ({ idCriterio }) => recargar(await api.validarCriterio(idCriterio, true), idDeCriterio(idCriterio)),
        rechazar: async ({ idCriterio, texto }) => recargar(await api.validarCriterio(idCriterio, false, texto || null), idDeCriterio(idCriterio))
    };

    try {
        await cargar();
    } catch (e) {
        K.backlog.set({ live: true, error: e.message, proyectos: [], proyecto: null, historias: [] });
    }
    K.render();
}
