# Kadencia_Frontend

```
wwwroot/
├── login.html, dashboard.html, usuarios.html, ...   ← una página por pantalla (HU)
├── css/styles.css
└── js/
    ├── api.js                  ← fetchGraphQL(hu, query): llama a /api/{hu}/graphql de este sitio
    ├── auth.js                 ← lógica del login
    ├── kadencia-ui.js          ← dibuja menú, encabezado y pantallas (datos de ejemplo)
    ├── services/               ← las queries/mutations de cada HU
    │   ├── auth.service.js         (HU-01)
    │   ├── usuarios.service.js     (HU-02)
    │   ├── proyectos.service.js    (HU-03)
    │   ├── backlog.service.js      (HU-04)
    │   └── sprintBacklog.service.js (HU-06)
    └── pages/                  ← conecta cada página con su servicio
        ├── usuarios.page.js        (HU-02: carga los usuarios reales)
        ├── proyectos.page.js       (HU-03: proyectos y sus miembros)
        ├── backlog.page.js         (HU-04: Product Backlog)
        └── sprint-planning.page.js (HU-06: planificación del Sprint)
```

## Conectar otra pantalla (ejemplo: sprints.html, HU-05)

1. `js/services/sprints.service.js` con las funciones que llaman a la API,
   indicando la HU: `fetchGraphQL('hu05', ...)` (copiar el estilo de `usuarios.service.js`).
2. `js/pages/sprints.page.js`: llama al servicio, reemplaza
   los datos de ejemplo y ejecuta `Kadencia.render()`
   (copiar el estilo de `usuarios.page.js`).
3. En `sprints.html`, debajo de `kadencia-ui.js`:
   `<script type="module" src="js/pages/sprints.page.js"></script>`

Primero levantar las APIs (en Visual Studio: perfil de inicio "Todas las APIs") y luego este proyecto.


## Buscador y paginación (todas las pantallas)

Están en `js/kadencia-ui.js` (funciones `buscador()` y `paginar()`), y se aplican solas después de
dibujar cada pantalla:

- **Buscador:** filtra filas de tablas (`.tw tbody tr`), fichas del tablero (`.kan .tk`) y cualquier
  elemento con el atributo `data-buscable`. Ignora tildes y mayúsculas.
- **Paginación:** cada lista con más de 10 elementos se divide en páginas de 10 (`POR_PAGINA`).
- Para que un elemento no entre en la búsqueda ni en la paginación, ponerle `data-no-buscar`
  a su contenedor (como la matriz de permisos).

Cuando se cambie un archivo .js o .css, subir el número de `?v=` en los .html (y en los `import`)
para que el navegador descargue la versión nueva.

## Sesión segura (token en el servidor)

El token JWT que genera la HU-01 **nunca llega al navegador**:

| Ruta (en `Program.cs`) | Qué hace |
|---|---|
| `POST /auth/login` | Llama a la HU-01, guarda el token en la sesión del servidor y responde solo nombre, rol y vencimiento |
| `POST /api/{hu}/graphql` | Reenvía la consulta a la API de esa HU agregando el token de la sesión |
| `POST /auth/logout` | Borra la sesión |
| `GET /auth/sesion` | Devuelve el usuario de la sesión activa (o 401) |

- La sesión se identifica con la cookie **`Kadencia.Sesion`**: `HttpOnly` (JavaScript no la lee) y `SameSite=Strict`.
- Se cierra tras **30 minutos sin actividad**, y el token vence a las **2 horas**.
- Las pantallas mandan el encabezado `X-Kadencia: 1`; sin él, el servidor rechaza la petición (protección contra CSRF).
- Las direcciones de las APIs están en `appsettings.json`, sección **`Apis`**. Al publicar en Plesk, cambiar ahí
  las direcciones por las del hosting.
- En `localStorage` solo queda `kadencia_user` (nombre, rol, vencimiento) para dibujar el menú y el saludo.
