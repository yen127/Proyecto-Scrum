// =====================================================================
//  daily.html (HU-13) · conecta la Daily Scrum con la API
//  kadencia-ui.js dibuja la pantalla a partir de Kadencia.daily.state.
//  Aquí se cargan los Sprints, sus dailies y el detalle de la Daily elegida
//  (respuestas del equipo y asistencia) y se definen las acciones.
//  En modo demo no se hace nada: la pantalla funciona con datos de ejemplo.
// =====================================================================
import { isDemo } from '../api.js?v=20261124a';
import * as api from '../services/daily.service.js?v=20261130b';
// HU-09: el apartado de impedimentos de la Daily lee los mismos registros que la pantalla de Impedimentos
import * as imp from '../services/impedimentos.service.js?v=20261210a';

const K = window.Kadencia;

if (K && K.daily && !isDemo()) {
    const params = new URLSearchParams(location.search);
    const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const vacio = { sprints: [], idSprint: null, dailies: [], sel: null, actualizaciones: [], equipo: [], impedimentos: [], impError: null };
    const st = () => K.daily.state;

    // Elige la Daily que se muestra: la pedida, la de hoy, la que está en curso o la última que ya pasó
    function elegir(dailies, idDaily) {
        const h = hoy();
        return dailies.find(d => d.idDaily === Number(idDaily))
            || dailies.find(d => d.fecha === h)
            || dailies.find(d => d.estado === 'En curso')
            || [...dailies].reverse().find(d => d.fecha <= h)
            || dailies[0] || null;
    }

    // Impedimentos del Sprint (HU-09). Si esa API no responde, la Daily sigue funcionando y avisa en su apartado.
    async function impedimentosDe(idSprint) {
        try { return { impedimentos: await imp.impedimentosSprint(idSprint), impError: null }; }
        catch (e) { return { impedimentos: [], impError: e.message }; }
    }

    async function cargar(idSprint, idDaily) {
        const sprints = st().sprints && st().sprints.length ? st().sprints : await api.listarSprints();
        if (!sprints.length) { K.daily.set({ live: true, ...vacio }); return; }

        const pedido = Number(idSprint ?? params.get('sprint'));
        const id = sprints.some(s => s.idSprint === pedido)
            ? pedido
            : (st().idSprint ?? (sprints.find(s => s.estado === 'En curso') || sprints[0]).idSprint);

        const [dailies, impData] = await Promise.all([api.listarDailies(id), impedimentosDe(id)]);
        const elegido = elegir(dailies, idDaily ?? params.get('daily'));   // ?daily=ID viene del enlace "Daily dd/mm" de Impedimentos
        const detalle = elegido ? await api.detalleDaily(elegido.idDaily) : { actualizaciones: [], equipo: [] };
        K.daily.set({ live: true, sprints, idSprint: id, dailies, sel: elegido ? elegido.idDaily : null, ...detalle, ...impData, cargadoEn: Date.now() });
    }

    const recargar = async (msg, idDaily) => { await cargar(st().idSprint, idDaily ?? st().sel); return msg; };

    // kadencia-ui.js llama estas funciones y luego vuelve a dibujar.
    // Lo que devuelven se muestra como mensaje; si lanzan error, se muestra el error.
    K.daily.actions = {
        sprint: async ({ id }) => { history.replaceState(null, '', '?sprint=' + id); await cargar(Number(id)); },
        ver: async ({ id }) => { await cargar(st().idSprint, Number(id)); },
        programar: async ({ datos }) => recargar(await api.programar({ idSprint: st().idSprint, ...datos })),
        editar: async ({ id, datos }) => recargar(await api.editar(id, datos), id),
        cancelar: async ({ id, motivo }) => recargar(await api.cancelar(id, motivo), id),
        iniciar: async ({ id }) => recargar(await api.iniciar(id), id),
        finalizar: async ({ id, asistentes, minuta }) => recargar(await api.finalizar(id, asistentes, minuta), id),
        enviar: async ({ id, datos }) => recargar(await api.enviarActualizacion({ idDaily: id, ...datos }), id),
        ausencia: async ({ id, motivo }) => recargar(await api.avisarAusencia(id, motivo), id),
        retirar: async ({ id }) => recargar(await api.retirarAusencia(id), id)
    };

    try {
        await cargar();
    } catch (e) {
        K.daily.set({ live: true, error: e.message, ...vacio });
    }
    K.render();
}
