// =====================================================================
//  impedimentos.html (HU-09) · conecta los impedimentos con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.impedimentos.state.
//  Aquí se cargan los proyectos y sus impedimentos reales y se definen las acciones
//  (registrar, editar, asignar, resolver, aprobar solución, reabrir).
//  Enlaces que entiende: ?proyecto=ID  ?imp=ID (resalta ese impedimento)  ?nuevo=1 (abre el formulario)
//  En modo demo no se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/impedimentos.service.js?v=20261210a';

const K = window.Kadencia;

if (K && K.impedimentos && !isDemo()) {
    const params = new URLSearchParams(location.search);
    const st = () => K.impedimentos.state;
    const set = (parche) => K.impedimentos.set(parche);

    async function cargarProyecto(idProyecto) {
        const proyectos = await api.listarProyectos();
        if (!proyectos.length) {
            set({ loading: false, error: null, proyectos: [], idProyecto: null, impedimentos: [] });
            return;
        }
        const pedido = Number(idProyecto ?? params.get('proyecto'));
        const actual = st().idProyecto;
        const id = proyectos.some(p => p.idProyecto === pedido)
            ? pedido
            : (proyectos.some(p => p.idProyecto === actual) ? actual : (proyectos.find(p => p.estado !== 'Cerrado') || proyectos[0]).idProyecto);
        const impedimentos = await api.listarImpedimentos(id);
        set({ loading: false, error: null, proyectos, idProyecto: id, impedimentos });
    }

    // Vuelve a pedir los impedimentos y los contadores del selector de proyectos
    async function recargar() {
        const id = st().idProyecto;
        const [proyectos, impedimentos] = await Promise.all([api.listarProyectos(), api.listarImpedimentos(id)]);
        set({ proyectos, impedimentos });
    }

    // kadencia-ui.js llama estas funciones y luego vuelve a dibujar.
    // Lo que devuelven se muestra como mensaje; si lanzan error, se muestra el error.
    K.impedimentos.actions = {
        proyecto: async ({ id }) => {
            history.replaceState(null, '', '?proyecto=' + id);
            set({ filtro: null, resaltar: null });
            await cargarProyecto(Number(id));
        },
        // Historias, tareas y responsables del formulario (se piden cada vez, para que estén al día)
        cargarOpciones: async () => { set(await api.opciones(st().idProyecto)); },
        registrar: async ({ datos }) => {
            const r = await api.registrar({ idProyecto: st().idProyecto, ...datos });
            await recargar();
            set({ filtro: 'todos', resaltar: r.idImpedimento });
            return r.mensaje;
        },
        editar: async ({ id, datos }) => { const m = await api.editar(id, datos); await recargar(); return m; },
        asignar: async ({ id, idResponsable }) => { const m = await api.asignar(id, idResponsable); await recargar(); return m; },
        resolver: async ({ id, solucion, fecha, aprobar }) => { const m = await api.resolver(id, solucion, fecha, aprobar); await recargar(); return m; },
        aprobar: async ({ id }) => { const m = await api.aprobar(id); await recargar(); return m; },
        reabrir: async ({ id }) => { const m = await api.reabrir(id); await recargar(); return m; }
    };

    try {
        await cargarProyecto();
        const imp = Number(params.get('imp'));
        if (imp && st().impedimentos.some(i => i.idImpedimento === imp)) set({ filtro: 'todos', resaltar: imp });
    } catch (e) {
        set({ loading: false, error: e.message, proyectos: [], idProyecto: null, impedimentos: [] });
    }
    K.render();

    // Venimos de la Daily u otra pantalla: se muestra el impedimento o se abre el formulario
    if (st().resaltar) document.querySelector(`[data-imp-row="${st().resaltar}"]`)?.scrollIntoView({ block: 'center' });
    if (params.get('nuevo') === '1') document.querySelector('[data-imp="nuevo"]')?.click();
}
