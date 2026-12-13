// HU-16 · Planning Poker (API PlanningPoker, puerto 7116)
// Cada función = una query/mutation de esa API. fetchGraphQL('hu16', ...) la llama por el servidor del frontend,
// que agrega el token de la sesión. El id del usuario nunca se manda desde aquí: la API lo toma del token.
import { fetchGraphQL } from '../api.js?v=20261124a';

const SESION = `idSesion idProyecto nombreProyecto nombre estado idFacilitador facilitador creadaEn cerradaEn
                esFacilitador puedoVotar baraja
                ronda { idRonda numero estado idHistoria codigo descripcion prioridad estimacionActual criterios
                        miVoto votosEmitidos totalVotantes
                        participantes { idUsuario nombre soyYo yaVoto valor }
                        resumen { cantidad promedio moda minimo maximo hayConsenso sugerida } }
                cola { idHistoria codigo descripcion orden estado estimacionFinal estimacionActual rondas }
                rondasPrevias { idRonda numero promedio votos { usuario valor } }`;

export async function listarProyectos() {
    const data = await fetchGraphQL('hu16', `query { listarProyectosPoker { idProyecto codigo nombre estado miRol puedeFacilitar developers sesionesAbiertas } }`);
    return data.listarProyectosPoker;
}

export async function historiasEstimables(idProyecto) {
    const data = await fetchGraphQL('hu16', `
      query($p: Int!) { historiasEstimables(idProyecto: $p) { idHistoria codigo descripcion prioridad estimacion estado cantidadCriterios } }`,
      { p: Number(idProyecto) });
    return data.historiasEstimables;
}

export async function listarSesiones(idProyecto) {
    const data = await fetchGraphQL('hu16', `
      query($p: Int!) { listarSesionesPoker(idProyecto: $p) { idSesion idProyecto nombre estado idFacilitador facilitador creadaEn cerradaEn totalHistorias estimadas } }`,
      { p: Number(idProyecto) });
    return data.listarSesionesPoker;
}

// Estado completo de la sesión (se consulta cada pocos segundos). null si no existe o no tiene acceso.
export async function obtenerSesion(idSesion) {
    const data = await fetchGraphQL('hu16', `
      query($id: Int!) { obtenerSesionPoker(idSesion: $id) { ${SESION} } }`, { id: Number(idSesion) });
    return data.obtenerSesionPoker;
}

// nombre: opcional · idsHistorias: en el orden en que se van a estimar
export async function crearSesion(idProyecto, nombre, idsHistorias) {
    const data = await fetchGraphQL('hu16', `
      mutation($i: CrearSesionPokerInput!) { crearSesionPoker(input: $i) { idSesion mensaje } }`,
      { i: { idProyecto: Number(idProyecto), nombre: nombre || null, idsHistorias } });
    return data.crearSesionPoker; // { idSesion, mensaje }
}

export async function votar(idRonda, valor) {
    const data = await fetchGraphQL('hu16', `mutation($r: Int!, $v: Int!) { votarPoker(idRonda: $r, valor: $v) }`,
        { r: Number(idRonda), v: Number(valor) });
    return data.votarPoker; // mensaje del stored procedure
}

export async function revelar(idRonda) {
    const data = await fetchGraphQL('hu16', `mutation($r: Int!) { revelarVotos(idRonda: $r) }`, { r: Number(idRonda) });
    return data.revelarVotos;
}

export async function nuevaRonda(idRonda) {
    const data = await fetchGraphQL('hu16', `mutation($r: Int!) { nuevaRondaPoker(idRonda: $r) }`, { r: Number(idRonda) });
    return data.nuevaRondaPoker;
}

export async function confirmar(idRonda, valor) {
    const data = await fetchGraphQL('hu16', `mutation($r: Int!, $v: Int!) { confirmarEstimacion(idRonda: $r, valor: $v) }`,
        { r: Number(idRonda), v: Number(valor) });
    return data.confirmarEstimacion;
}

export async function siguiente(idSesion) {
    const data = await fetchGraphQL('hu16', `mutation($s: Int!) { siguienteHistoriaPoker(idSesion: $s) }`, { s: Number(idSesion) });
    return data.siguienteHistoriaPoker;
}

export async function omitir(idSesion) {
    const data = await fetchGraphQL('hu16', `mutation($s: Int!) { omitirHistoriaPoker(idSesion: $s) }`, { s: Number(idSesion) });
    return data.omitirHistoriaPoker;
}

export async function cerrar(idSesion) {
    const data = await fetchGraphQL('hu16', `mutation($s: Int!) { cerrarSesionPoker(idSesion: $s) }`, { s: Number(idSesion) });
    return data.cerrarSesionPoker;
}
