import { login } from './services/auth.service.js?v=20261124a';

const LANDING = { s: 'sprint-review.html' };
const landingFor = (rol) => /stakeholder|cliente/i.test(rol || '') ? LANDING.s : 'dashboard.html';

// En el navegador solo quedan los datos para mostrar (nombre, rol...).
// El token lo guarda el servidor en su sesión; el navegador nunca lo ve.
function saveSession(user, demo = false) {
    localStorage.removeItem('kadencia_token');           // versiones anteriores lo guardaban aquí
    localStorage.setItem('kadencia_user', JSON.stringify(user));
    if (demo) localStorage.setItem('kadencia_demo', '1');
    else localStorage.removeItem('kadencia_demo');
}

// Si ya hay sesión vigente, no mostrar el login.
// Si el servidor nos mandó aquí (?expirada o ?sesion=0), no hay sesión en el servidor:
// se borran los datos de pantalla para no rebotar entre páginas.
try {
    const q = new URLSearchParams(location.search);
    if (q.get('expirada') || q.get('sesion')) {
        ['kadencia_user', 'kadencia_demo', 'kadencia_token'].forEach(k => localStorage.removeItem(k));
    } else {
        const u = JSON.parse(localStorage.getItem('kadencia_user') || 'null');
        const vigente = u && (!u.exp || u.exp * 1000 > Date.now());
        if (vigente) location.replace(landingFor(u.rol));
    }
} catch (e) { /* sin acceso a localStorage */ }

// Aviso si se llegó aquí porque la sesión venció
if (new URLSearchParams(location.search).get('expirada')) {
    const e = document.getElementById('errorMsg');
    if (e) { e.className = 'alert info'; e.textContent = 'ⓘ Tu sesión expiró. Inicia sesión de nuevo para continuar.'; e.style.display = 'flex'; }
}

// Casilla "Recordarme"
document.getElementById('remember')?.addEventListener('click', (e) => {
    e.preventDefault();
    const i = e.currentTarget.querySelector('i');
    i.classList.toggle('on');
    i.textContent = i.classList.contains('on') ? '✓' : '';
});

document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const btn = document.getElementById('btnLogin');
    const errorDiv = document.getElementById('errorMsg');
    const passInput = document.getElementById('password');

    errorDiv.style.display = 'none';
    errorDiv.className = 'alert bad';
    passInput.classList.remove('err');
    if (!email || !password) {
        errorDiv.textContent = '✕ Escribe tu correo y tu contraseña.';
        errorDiv.style.display = 'flex';
        return;
    }

    btn.innerHTML = '<span class="spinner"></span> Validando…';
    btn.disabled = true;

    try {
        const user = await login(email, password);
        saveSession(user);
        window.location.href = landingFor(user.rol);

    } catch (error) {
        const offline = /No se pudo conectar/.test(error.message); // la API de login no responde
        errorDiv.textContent = '✕ ' + (offline
            ? 'No se pudo conectar con el servidor. Inténtalo de nuevo en unos segundos.'
            : error.message);
        errorDiv.style.display = 'flex';
        if (!offline) passInput.classList.add('err');
    } finally {
        btn.textContent = 'Ingresar';
        btn.disabled = false;
    }
});

// MODO DEMO (quitar al integrar la API)
const DEMO_USERS = {
    dev: { id: 0, nombre: 'Luis Vargas', email: 'luis.vargas@kadencia.cr', rol: 'Developer' },
    sm: { id: 0, nombre: 'Diego Mora', email: 'diego.mora@kadencia.cr', rol: 'Scrum Master · Admin' },
    sh: { id: 0, nombre: 'Andrés Brenes', email: 'andres.brenes@cliente.cr', rol: 'Stakeholder' },
};
document.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', () => {
    const user = DEMO_USERS[b.dataset.demo];
    saveSession(user, true);
    window.location.href = landingFor(user.rol);
}));
