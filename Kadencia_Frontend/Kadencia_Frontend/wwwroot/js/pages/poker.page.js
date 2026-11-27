// =====================================================================
//  poker.html (HU-16) · conecta el Planning Poker con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.poker.state.
//  Aquí se cargan los proyectos y sesiones reales, se definen las acciones
//  (votar, revelar, nueva ronda, confirmar...) y se consulta la sesión cada
//  pocos segundos (polling) para que todos vean lo mismo.
//  En modo demo no se hace nada: la pantalla muestra un aviso.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/poker.service.js?v=20261125a';

const K = window.Kadencia;

if (K && K.poker && !isDemo()) {
    const params = new URLSearchParams(location.search);
    const CADA_MS = 3000;

    const st = () => K.poker.state;
    const set = (parche) => K.poker.set(parche);
    const modalAbierto = () => document.getElementById('fmodal')?.classList.contains('open');

    let seq = 0;            // cada consulta lleva un número: si llega una más nueva, la vieja se descarta
    let ultimaFirma = '';   // lo último que se dibujó, para no redibujar si nada cambió
    let pendiente = false;  // hay cambios por dibujar (se esperó porque había un formulario abierto)
    let timer = null;

    // ----- Carga de proyectos y sesiones -----
    async function cargarProyecto(idProyecto, autoAbrir) {
        const proyectos = await api.listarProyectos();
        if (!proyectos.length) {
            set({ loading: false, error: null, proyectos: [], idProyecto: null, sesiones: [], sesion: null, idSesion: null, vista: 'lista' });
            return;
        }
        const pedido = Number(idProyecto ?? params.get('proyecto'));
        const id = proyectos.some(p => p.idProyecto === pedido)
            ? pedido
            : (st().idProyecto ?? (proyectos.find(p => p.estado !== 'Cerrado') || proyectos[0]).idProyecto);
        const sesiones = await api.listarSesiones(id);
        set({ loading: false, error: null, proyectos, idProyecto: id, sesiones });

        // Si ya hay una sesión abierta, se entra directo a ella (o a la que pida ?sesion=)
        if (autoAbrir) {
            const pedida = Number(params.get('sesion'));
            const objetivo = sesiones.find(s => s.idSesion === pedida) || sesiones.find(s => s.estado === 'Abierta');
            if (objetivo) await abrir(objetivo.idSesion);
        }
    }

    async function abrir(idSesion) {
        const sesion = await api.obtenerSesion(idSesion);
        if (!sesion) throw new Error('No se encontró la sesión o no tienes acceso a ella.');
        seq++;
        ultimaFirma = JSON.stringify(sesion);
        set({ vista: 'sesion', idSesion, sesion });
        iniciarPolling();
    }

    async function volverALista() {
        detenerPolling();
        set({ vista: 'lista', idSesion: null, sesion: null });
        set({ sesiones: await api.listarSesiones(st().idProyecto) });
    }

    // Vuelve a pedir la sesión justo después de una acción
    async function recargarSesion() {
        const mi = ++seq;
        const sesion = await api.obtenerSesion(st().idSesion);
        if (mi !== seq || !sesion) return;
        ultimaFirma = JSON.stringify(sesion);
        set({ sesion });
    }

    // Ejecuta una acción sobre la sesión. Pase lo que pase, la pantalla se pone al día:
    // si otro usuario ya cambió la ronda, el usuario ve el estado real y no uno viejo.
    async function actuar(fn) {
        let msg;
        try {
            msg = await fn();
        } catch (e) {
            try { await recargarSesion(); K.render(); } catch { /* se corrige en la próxima consulta */ }
            throw e;
        }
        await recargarSesion();
        return msg;
    }

    const rondaId = () => {
        const r = st().sesion?.ronda;
        if (!r) throw new Error('No hay una historia en votación.');
        return r.idRonda;
    };

    // ----- Consulta periódica (polling) -----
    async function consultar() {
        const s = st();
        if (pendiente && !modalAbierto()) { pendiente = false; K.render(); }
        if (s.vista !== 'sesion' || !s.idSesion || document.hidden) return;
        const mi = ++seq;
        try {
            const sesion = await api.obtenerSesion(s.idSesion);
            if (mi !== seq || !sesion) return;           // llegó algo más nuevo, o ya no hay acceso
            const firma = JSON.stringify(sesion);
            if (firma === ultimaFirma) return;           // nada cambió: no se redibuja
            ultimaFirma = firma;
            set({ sesion });
            if (modalAbierto()) pendiente = true;        // no se cierra un formulario en uso
            else K.render();
        } catch { /* un corte de red puntual no rompe la pantalla; se reintenta en el próximo ciclo */ }
    }
    function iniciarPolling() { if (!timer) timer = setInterval(consultar, CADA_MS); }
    function detenerPolling() { clearInterval(timer); timer = null; }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) consultar(); });

    // kadencia-ui.js llama estas funciones y luego vuelve a dibujar.
    // Lo que devuelven se muestra como mensaje; si lanzan error, se muestra el error.
    K.poker.actions = {
        proyecto: async ({ id }) => {
            history.replaceState(null, '', '?proyecto=' + id);
            detenerPolling();
            set({ vista: 'lista', idSesion: null, sesion: null });
            await cargarProyecto(Number(id), true);
        },
        abrir: async ({ id }) => { await abrir(id); },
        lista: async () => { await volverALista(); },
        cargarHistorias: async () => { set({ historias: await api.historiasEstimables(st().idProyecto) }); },
        crear: async ({ datos }) => {
            const r = await api.crearSesion(st().idProyecto, datos.nombre, datos.idsHistorias);
            const [proyectos, sesiones] = await Promise.all([api.listarProyectos(), api.listarSesiones(st().idProyecto)]);
            set({ proyectos, sesiones });
            await abrir(r.idSesion);
            return r.mensaje;
        },
        votar: ({ valor }) => actuar(() => api.votar(rondaId(), valor)),
        revelar: () => actuar(() => api.revelar(rondaId())),
        nuevaRonda: () => actuar(() => api.nuevaRonda(rondaId())),
        confirmar: ({ valor }) => actuar(() => api.confirmar(rondaId(), valor)),
        siguiente: () => actuar(() => api.siguiente(st().idSesion)),
        omitir: () => actuar(() => api.omitir(st().idSesion)),
        cerrar: () => actuar(() => api.cerrar(st().idSesion))
    };

    try {
        await cargarProyecto(null, true);
    } catch (e) {
        set({ loading: false, error: e.message, proyectos: [], idProyecto: null, sesiones: [], sesion: null });
    }
    K.render();
}
