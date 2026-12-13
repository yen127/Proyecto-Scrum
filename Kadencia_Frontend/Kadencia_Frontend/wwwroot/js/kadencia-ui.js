/* =====================================================================
   Kadencia · motor de pantallas (adaptado del PrototipoKadencia v2)
   ---------------------------------------------------------------------
   Cada página .html declara <body data-page="huXX"> y carga este archivo.
   - La vista se elige por el rol del usuario guardado en el login
     (localStorage 'kadencia_user'):  Scrum Master / Admin / PO -> 'a',
     Developer / Miembro -> 'c', Stakeholder -> 's' (solo Sprint Review).
   - Los datos (TASKS, STORIES, PROJS, USERS, IMPS...) siguen siendo los
     del prototipo; reemplázalos por llamadas a la API (js/api.js).
   ===================================================================== */

(function(){'use strict';
/* ===== Versión de la pantalla (cambiarla también en el ?v= de los .html) ===== */
const KADENCIA_VERSION='20261210a';
/* ===== Sesión ===== */
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const SESSION=(()=>{try{return JSON.parse(LS.get('kadencia_user')||'null')}catch(e){return null}})();
if(!SESSION){location.replace('login.html');return}
LS.del('kadencia_token'); // versiones anteriores guardaban el token aquí; ahora vive en la sesión del servidor
// Sesión vencida: el token de la HU-01 dura 2 horas (SESSION.exp viene del servidor al iniciar sesión)
if(LS.get('kadencia_demo')!=='1'&&SESSION.exp&&SESSION.exp*1000<Date.now()){['kadencia_user','kadencia_demo'].forEach(k=>LS.del(k));location.replace('login.html?expirada=1');return}
function viewForRole(rol){const r=String(rol||'').toLowerCase();
  if(/stakeholder|cliente/.test(r))return 's';
  if(/scrum|admin|superusuario|product owner|\bpo\b/.test(r))return 'a';
  return 'c'}
const IS_DEMO=LS.get('kadencia_demo')==='1';
let ROLE_VIEW=viewForRole(SESSION.rol);
// Solo en modo demo: ?vista=a|c|s permite revisar las otras vistas sin cambiar de usuario.
{const q=new URLSearchParams(location.search).get('vista');if(IS_DEMO&&['a','c','s'].includes(q))ROLE_VIEW=q}
const PAGES={hu01:'seguridad.html',hu02:'usuarios.html',hu03:'proyectos.html',hu04:'backlog.html',hu05:'sprints.html',hu06:'sprint-planning.html',hu07:'tareas.html',hu08:'kanban.html',hu09:'impedimentos.html',hu10:'dashboard.html',hu11:'retrospectiva.html',hu12:'responsividad.html',hu13:'daily.html',hu14:'sprint-review.html',hu15:'refinamiento.html',hu16:'poker.html'};
let cur=document.body.dataset.page||'hu10';
let view=ROLE_VIEW==='a'?'a':'c';
const NAVV=ROLE_VIEW; // menú lateral que corresponde al rol
if(ROLE_VIEW==='s'&&cur!=='hu14'){location.replace(PAGES.hu14);return}
const href=(hu)=>PAGES[hu]+(IS_DEMO&&new URLSearchParams(location.search).get('vista')?location.search:'');
const initials=n=>String(n||'?').trim().split(/\s+/).map(x=>x[0]).join('').slice(0,2).toUpperCase();
/* Nombre del usuario que inició sesión (viene del login: kadencia_user) */
const safe=t=>String(t??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const firstName=n=>String(n||'').trim().split(/\s+/)[0]||'';
const hola=()=>firstName(SESSION.nombre)?'Hola, '+safe(firstName(SESSION.nombre)):'Hola';
function logout(){
  // Borra la sesión en el servidor (token incluido) y los datos de pantalla del navegador
  const fin=()=>{['kadencia_token','kadencia_user','kadencia_demo'].forEach(LS.del);location.href='login.html'};
  if(IS_DEMO)return fin();
  fetch('auth/logout',{method:'POST',credentials:'same-origin',headers:{'X-Kadencia':'1'},keepalive:true}).catch(()=>{}).finally(fin);
}

/* ===== Tema claro/oscuro ===== */
{const t=LS.get('kadencia_theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}
function toggleTheme(){const r=document.documentElement,dark=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;
  r.dataset.theme=dark?'light':'dark';LS.set('kadencia_theme',r.dataset.theme);toast(dark?'Tema claro activado':'Tema oscuro activado','info')}

/* ===== Contenedores globales (toasts, modales, hoja de mover) ===== */
document.body.insertAdjacentHTML('afterbegin',`<div class="toasts" id="toasts" aria-live="polite"></div>
<div class="fmodal" id="fmodal" role="dialog" aria-modal="true"></div>
<div class="sheet" id="sheet" role="dialog" aria-label="Mover tarea"><div class="sheet-bg" data-close></div><div class="sheet-card"><div class="sheet-grab"></div><b id="sheetTitle">Mover tarea</b><div id="sheetOpts" class="sheet-opts"></div><button class="btn" data-close style="justify-content:center">Cancelar</button></div></div>`);
if(!document.getElementById('root'))document.body.insertAdjacentHTML('beforeend','<div id="root"></div>');

const LOGO='<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><rect width="26" height="26" rx="6" fill="#3DBBA5"/><rect x="5" y="15" width="3.2" height="6" rx="1" fill="#06201C"/><rect x="11.4" y="10" width="3.2" height="11" rx="1" fill="#06201C"/><rect x="17.8" y="5" width="3.2" height="16" rx="1" fill="#06201C"/></svg>';
const ico=(d)=>`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I={
 dash:ico('<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>'),
 proj:ico('<path d="M3 7h6l2 2h10v10H3z"/>'),
 back:ico('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
 spr:ico('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>'),
 plan:ico('<path d="M9 11l3 3 8-8"/><path d="M20 12v7H4V5h11"/>'),
 task:ico('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12h8M8 8h8M8 16h5"/>'),
 board:ico('<rect x="3" y="4" width="5" height="16"/><rect x="10" y="4" width="5" height="10"/><rect x="17" y="4" width="4" height="13"/>'),
 imp:ico('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
 retro:ico('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
 user:ico('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
 users:ico('<circle cx="9" cy="8" r="4"/><path d="M1 21a8 8 0 0 1 16 0"/><path d="M17 4a4 4 0 0 1 0 8M23 21a8 8 0 0 0-5-7.4"/>'),
 lock:ico('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
 dev:ico('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
 daily:ico('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>'),
 poker:ico('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 8l3 4-3 4-3-4z"/>'),
};
const pill=(t,k)=>`<span class="pill p-${k}">${t}</span>`;
const av=(i,c='')=>`<span class="av ${c}" title="${i}">${i}</span>`;
const st={Pendiente:'mut','En progreso':'info','En revisión':'warn',Finalizado:'ok'};
const prio={Alta:'bad',Media:'warn',Baja:'mut'};

const TASKS=[
 ['T-31','Diseñar tabla Matricula y relaciones','PM-02','KJ',4,'Finalizado'],
 ['T-32','Endpoint para registrar matrícula','PM-02','LV',6,'En progreso'],
 ['T-33','Validar choque de horario al agregar curso','PM-05','MQ',5,'En revisión'],
 ['T-34','Pantalla carrito de cursos','PM-02','KJ',6,'En progreso'],
 ['T-35','Plantilla de correo del comprobante','PM-03','LV',3,'Pendiente'],
 ['T-36','Generar PDF del comprobante','PM-03','MQ',5,'Pendiente'],
 ['T-37','Listado de oferta con filtros','PM-01','KJ',5,'Finalizado'],
 ['T-38','Paginación de la oferta','PM-01','LV',2,'Finalizado'],
 ['T-39','Pruebas del flujo de matrícula','PM-02','MQ',4,'Pendiente'],
 ['T-40','Mensaje de cupo lleno por grupo','PM-06','LV',3,'En revisión'],
];
const STORIES=[
 ['PM-01','Como estudiante, quiero ver la oferta de cursos del periodo para planificar mi matrícula.','Alta',5,'Terminada'],
 ['PM-02','Como estudiante, quiero matricular cursos en línea para evitar filas presenciales.','Alta',8,'En Sprint'],
 ['PM-05','Como estudiante, quiero que el sistema me avise de choques de horario para no matricular cursos incompatibles.','Alta',5,'En Sprint'],
 ['PM-03','Como estudiante, quiero recibir el comprobante de matrícula por correo para tener respaldo.','Alta',3,'En Sprint'],
 ['PM-06','Como coordinador, quiero ver los cupos por grupo para abrir grupos nuevos a tiempo.','Media',3,'En Sprint'],
 ['PM-04','Como administrativo, quiero abrir y cerrar periodos de matrícula para controlar las fechas.','Media',5,'Lista'],
 ['PM-07','Como estudiante, quiero pagar la matrícula en línea para completar el trámite sin ir a caja.','Media',13,'Lista'],
 ['PM-08','Como estudiante, quiero consultar mi historial académico para revisar mi avance.','Baja',8,'Nueva'],
 ['PM-09','Como coordinador, quiero exportar el reporte de cupos por grupo a Excel para compartirlo con la dirección.','Media',3,'Lista'],
];
const sBadge={'Terminada':'ok','En Sprint':'info','Lista':'acc','En refinamiento':'warn','Nueva':'mut'};
const avc={KJ:'',LV:'b',MQ:'a',AS:'',DM:'b',SR:'r'};

const TX={'T-31':[5,'07/10 17:00'],'T-32':[4,'15/10 17:00'],'T-33':[4,'14/10 17:00'],'T-34':[5,'13/10 17:00'],'T-35':[0,'15/10 12:00'],'T-36':[0,'16/10 12:00'],'T-37':[6,'09/10 17:00'],'T-38':[2,'08/10 17:00'],'T-39':[0,'16/10 15:00'],'T-40':[1,'16/10 12:00']};
TASKS.forEach(t=>{[t[6],t[7]]=TX[t[0]]});
const dueSt=t=>{if(t[5]==='Finalizado')return['Entregada','ok'];const d=+(t[7]||'99').slice(0,2);return d<14?['Vencida','bad']:d<=15?['Por vencer','warn']:['A tiempo','mut']};
const CTX={proj:'PRJ-001',spr:3,hu:''};
const TK=()=>TASKS.filter(t=>!CTX.hu||t[2]===CTX.hu);
const SPRS=[[1,'Sprint 1','Cerrado'],[2,'Sprint 2','Cerrado'],[3,'Sprint 3','En curso'],[4,'Sprint 4','Planificado']];
const PHASE=['Planificar','Ejecutar','Cerrar y retrospectiva'];
const RETRO=[['KJ','Karla Jiménez',30,38,'Estimación baja'],['LV','Luis Vargas',28,27,''],['MQ','Marco Quesada',30,34,'Espera por revisión o dependencia'],['DM','Diego Mora',12,10,'']];
const CAUSAS=['Estimación baja','Impedimento sin resolver','Espera por revisión o dependencia','Cambio de alcance','Poca disponibilidad','Otra'];
const CRIT=[['Solo se matriculan cursos con cupo disponible.',2,'13/10'],['No se permite matricular dos grupos del mismo curso.',0],['Al confirmar se descuenta el cupo y se genera comprobante.',0]];
function ctxSelects(){return `<select class="projsel" id="ctxProj" aria-label="Proyecto">${PROJS.map(p=>`<option value="${p[0]}"${p[0]===CTX.proj?' selected':''}>${p[1]}${p[4]==='Cerrado'?' (solo consulta)':''}</option>`).join('')}</select><select class="projsel" id="ctxSpr" aria-label="Sprint">${SPRS.map(s=>`<option value="${s[0]}"${s[0]===CTX.spr?' selected':''}>${s[1]} · ${s[2]}</option>`).join('')}</select>`}
function ctxBar(hu){
  if(hu==='hu16'||hu==='hu09')return ''; // Planning Poker e Impedimentos trabajan con datos reales, no con la barra del prototipo
  const sp=SPRS.find(s=>s[0]===CTX.spr),pj=PROJS.find(p=>p[0]===CTX.proj),ph=sp[2]==='Planificado'?0:sp[2]==='En curso'?1:2;
  const hs=['hu07','hu08','hu09'].includes(hu)?`<select class="projsel" id="ctxHu" aria-label="Historia de usuario"><option value="">Todas las historias del Sprint</option>${STORIES.filter(s=>s[4]==='En Sprint'||s[4]==='Terminada').map(s=>`<option value="${s[0]}"${s[0]===CTX.hu?' selected':''}>${s[0]} · ${s[1].replace(/^Como [^,]+, quiero /,'').replace(/ para .*/,'').slice(0,38)}</option>`).join('')}</select>`:'';
  const ro=pj[4]==='Cerrado'||sp[2]==='Cerrado';
  const note=pj[0]!=='PRJ-001'?'Prototipo: solo el Portal de Matrícula CUC tiene datos completos; las demás pantallas se filtrarían igual.':sp[0]!==3?'Prototipo: el detalle de tareas y tablero corresponde al Sprint 3.':'';
  return `<div class="ctx"><span class="hint">Proyecto ▸ Sprint ▸ Historia ▸ Tarea</span>${hs}<div class="phases">${PHASE.map((p,i)=>`<span class="${i===ph?'on':i<ph?'done':''}">${i<ph?'✓ ':''}${p}</span>`).join('')}</div>${ro?pill('Solo consulta','mut'):''}${note?`<span class="hint">${note}</span>`:''}</div>`}
document.addEventListener('change',e=>{const id=e.target.id;if(!['ctxProj','ctxSpr','ctxHu'].includes(id))return;
  if(id==='ctxProj'){CTX.proj=e.target.value;CTX.hu=''}if(id==='ctxSpr'){CTX.spr=+e.target.value;CTX.hu=''}if(id==='ctxHu')CTX.hu=e.target.value;
  window._quiet=true;render();window._quiet=false;toast('Contexto: '+PROJS.find(p=>p[0]===CTX.proj)[1]+' · Sprint '+CTX.spr+(CTX.hu?' · '+CTX.hu:''),'info')});
function noticeCard(admin){const r=TASKS.filter(t=>t[5]!=='Finalizado'&&['bad','warn'].includes(dueSt(t)[1]));
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Avisos automáticos por correo</h3>${pill('Activos','ok')}</div><p class="hint" style="margin:6px 0 10px">Cada tarea guarda duración, fecha y hora de entrega y un preaviso. Si no se marca finalizada, Kadencia avisa al responsable${admin?' y envía al Scrum Master el resumen de tareas vencidas':''}.</p><div class="list">${r.map(t=>{const d=dueSt(t);return `<div>${av(t[3],avc[t[3]])}<span class="mono muted">${t[0]}</span><span style="flex:1">${t[1]}<div class="hint">Entrega ${t[7]} · preaviso 24 h antes</div></span>${pill(d[0],d[1])}${admin?'<button class="btn sm">Reenviar aviso</button>':''}</div>`}).join('')}</div>${admin?'<div class="alert info" style="margin-top:10px">ⓘ <span>Resumen diario de tareas vencidas enviado a Diego Mora (Scrum Master) a las 8:00 a. m.</span></div>':''}</div>`}
function retroSummary(admin){const P=RETRO.reduce((a,r)=>a+r[2],0),R=RETRO.reduce((a,r)=>a+r[3],0);
  return `<div class="card"><div class="row" style="justify-content:space-between;gap:10px"><h3 style="margin:0">Resumen automático del Sprint 2</h3>${pill('Calculado por el sistema','acc')}</div>
  <p class="hint" style="margin:6px 0 12px">Cruza lo planificado con lo real: horas por integrante, impedimentos asociados y entregas a tiempo. Nadie lo digita; el equipo solo explica las desviaciones.</p>
  <div class="grid g4" style="margin-bottom:12px">${[[P+' h','Planificadas'],[R+' h','Reales'],['+'+(R-P)+' h','Desvío total'],['3 de 3','Historias terminadas']].map(k=>`<div class="card kpi"><div class="l">${k[1]}</div><div class="v">${k[0]}</div></div>`).join('')}</div>
  <div class="tw"><table><thead><tr><th>Integrante</th><th class="num">Planificadas</th><th class="num">Reales</th><th class="num">Desvío</th><th>Resultado</th><th>Causa de la desviación</th></tr></thead><tbody>
  ${RETRO.map(r=>{const d=r[3]-r[2];return `<tr><td><div class="who-cell">${av(r[0],avc[r[0]])}${r[1]}</div></td><td class="num mono">${r[2]} h</td><td class="num mono">${r[3]} h</td><td class="num mono">${d>0?'+':''}${d} h</td><td>${d>0?pill('Se excedió','bad'):pill('Dentro de lo planificado','ok')}</td><td>${d>0?(admin?`<select class="in" style="padding:4px 8px" aria-label="Causa">${CAUSAS.map(c=>`<option${c===r[4]?' selected':''}>${c}</option>`).join('')}</select>`:r[4]):'—'}</td></tr>`}).join('')}</tbody></table></div></div>`}
function critList(admin){return CRIT.map(c=>`<div class="crit-row"><label class="chk" style="flex:1;min-width:180px"><i class="${c[1]?'on':''}">${c[1]?'✓':''}</i>${c[0]}</label>${c[1]?pill(c[1]+' capturas · '+c[2],'ok'):pill('Sin evidencia','warn')}${admin?`<button class="btn sm">${c[1]?'Validar':'Pedir prueba'}</button>`:'<button class="btn sm">Adjuntar captura</button>'}</div>`).join('')}
function commText(){const p=DAILY.plan;return `Daily Scrum de hoy a las ${DAILY.hora} (${DAILY.dur} min). `+(p==='A'?`Presencial frente al tablero en ${DAILY.lugar}. Llega 5 minutos antes.`:p==='B'?'Virtual por llamada de Microsoft Teams; el enlace fijo está en el calendario del equipo.':'Asincrónica: responde las tres preguntas en Kadencia antes de las 10:00 a. m.')}
const HIST=[['14/10 09:12','Karla Jiménez','T-34','movió la tarea a “En progreso”'],['13/10 16:40','Marco Quesada','T-33','la pasó a “En revisión”'],['13/10 11:05','Diego Mora','T-39','la creó y la asignó a Marco Quesada'],['12/10 17:30','Luis Vargas','T-32','actualizó las horas reales a 4 h']];
function histCard(){return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Historial de cambios</h3>${pill('Quién y cuándo','acc')}</div><p class="hint" style="margin:6px 0 10px">Cada cambio relevante queda asociado al usuario que lo hizo.</p><div class="list">${HIST.slice(0,6).map(h=>`<div><span class="mono muted" style="width:96px">${h[0]}</span><span style="flex:1"><b>${h[1]}</b> ${h[3]} <span class="mono muted">${h[2]}</span></span></div>`).join('')}</div></div>`}
const DOD=['La funcionalidad cumple los criterios de aceptación de la historia.','El código fue integrado al repositorio sin errores críticos.','La funcionalidad fue probada por el equipo.','No existen errores bloqueantes conocidos.','La interfaz mantiene consistencia visual y responsividad.','Los datos se almacenan y recuperan correctamente.','El incremento puede demostrarse al Product Owner.','La documentación técnica o de usuario afectada fue actualizada.'];
const FB=[['Andrés Brenes','AB','Sprint 2','Cumple lo esperado','La oferta de cursos se entiende bien; faltan filtros por sede.'],['Andrés Brenes','AB','Sprint 2','Cumple parcialmente','El comprobante debería incluir el número de grupo.']];
const revProg=s=>{const ts=TASKS.filter(t=>t[2]===s[0]);return [ts.filter(t=>t[5]==='Finalizado').length,ts.length]};
const shortHu=s=>s[1].replace(/^Como [^,]+, quiero /,'').replace(/ para .*/,'');
function fbList(){return `<div class="list">${FB.map(f=>`<div style="align-items:flex-start">${av(f[1],avc[f[1]])}<div style="flex:1"><div class="hint">${f[0]} · ${f[2]}</div><div>${f[4]}</div></div>${pill(f[3],f[3]==='Cumple lo esperado'?'ok':'warn')}</div>`).join('')}</div>`}
function task(t,extra=''){return `<div class="tk ${extra}" data-id="${t[0]}" tabindex="0" role="button" aria-label="Editar ${t[0]}: ${t[1]}"><div class="m"><span class="mono">${t[0]} · ${t[2]}</span><span class="mono" title="Horas reales / estimadas">${t[6]??0}/${t[4]} h</span></div><div style="font-weight:600">${t[1]}</div><div class="m">${pill(t[5],st[t[5]])}${av(t[3],avc[t[3]])}</div><div class="hint${dueSt(t)[1]==='bad'?' late':''}">Entrega ${t[7]} · ${dueSt(t)[0]}</div></div>`}

function burndown(w=520,h=220){
  const pad={l:40,r:14,t:14,b:30},days=10,max=43;
  const actual=[43,41,38,38,34,31,29,26];
  const x=d=>pad.l+d*(w-pad.l-pad.r)/(days-1), y=v=>pad.t+(max-v)*(h-pad.t-pad.b)/max;
  let g='';
  [0,10,20,30,40].forEach(v=>{g+=`<line x1="${pad.l}" x2="${w-pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${pad.l-8}" y="${y(v)+4}" text-anchor="end" font-size="10" fill="var(--muted)">${v}</text>`});
  for(let d=0;d<days;d++) g+=`<text x="${x(d)}" y="${h-10}" text-anchor="middle" font-size="10" fill="var(--muted)">D${d+1}</text>`;
  const pts=actual.map((v,i)=>`${x(i)},${y(v)}`).join(' ');
  const area=`${x(0)},${y(0)} ${pts} ${x(actual.length-1)},${y(0)}`;
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Burndown del Sprint 3: quedan 26 de 43 horas en el día 8">
   ${g}<line x1="${x(0)}" y1="${y(43)}" x2="${x(9)}" y2="${y(0)}" stroke="var(--muted)" stroke-dasharray="5 4" stroke-width="1.5"/>
   <polygon class="enter" style="animation-delay:.9s" points="${area}" fill="var(--accent)" opacity=".12"/>
   <polyline class="draw" pathLength="1" points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
   <circle class="pop" style="transform-origin:${x(7)}px ${y(26)}px" cx="${x(7)}" cy="${y(26)}" r="4.5" fill="var(--accent)"/>
   <text x="${x(7)+8}" y="${y(26)-8}" font-size="11" font-weight="700" fill="var(--fg)">26 h</text>
  </svg><div class="row" style="gap:16px;font-size:12px;color:var(--muted)"><span>━ Real (horas restantes)</span><span>┅ Ideal</span></div>`;
}
/* Burndown del proyecto (release) en puntos de historia */
const REL={labels:['Inicio','S1','S2','S3','S4','S5','S6','S7'],real:[[0,68],[1,55],[2,44],[2.55,47]],scope:[[0,68],[2,68],[2,76],[7,76]],fore:[[2.55,47],[3,28],[4,16],[5,4],[6,0]],vel:[13,11,5]};
function projectBurndown(w=640,h=250,compact=false){
  const pad={l:40,r:compact?16:70,t:16,b:32},max=80,n=7;
  const x=i=>pad.l+i*(w-pad.l-pad.r)/n, y=v=>pad.t+(max-v)*(h-pad.t-pad.b)/max, P=a=>a.map(p=>`${x(p[0])},${y(p[1])}`).join(' ');
  let g='';
  [0,20,40,60,80].forEach(v=>{g+=`<line x1="${pad.l}" x2="${x(n)}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pad.l-8}" y="${y(v)+4}" text-anchor="end" font-size="10" fill="var(--muted)">${v}</text>`});
  REL.labels.forEach((l,i)=>g+=`<text x="${x(i)}" y="${h-12}" text-anchor="middle" font-size="10" fill="var(--muted)" font-weight="${i===3?700:400}">${l}</text>`);
  // velocidad como barras suaves
  REL.vel.forEach((v,i)=>{const bw=Math.min(22,(w-pad.l-pad.r)/n*.35);g+=`<rect x="${x(i+.5)-bw/2}" y="${y(v)}" width="${bw}" height="${y(0)-y(v)}" rx="3" fill="var(--blue)" opacity="${i===2?.25:.4}"/>`});
  const hx=x(2.55);
  g+=`<rect x="${x(2)}" y="${pad.t}" width="${x(3)-x(2)}" height="${y(0)-pad.t}" fill="var(--accent)" opacity=".06"/>`;
  g+=`<line x1="${x(0)}" y1="${y(68)}" x2="${x(7)}" y2="${y(0)}" stroke="var(--muted)" stroke-dasharray="5 4" stroke-width="1.5"/>`;
  g+=`<polyline points="${P(REL.scope)}" fill="none" stroke="var(--amber)" stroke-width="1.6"/>`;
  g+=`<polyline class="enter" style="animation-delay:1.2s" points="${P(REL.fore)}" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-dasharray="1 5" stroke-linecap="round"/>`;
  g+=`<polygon class="enter" style="animation-delay:.9s" points="${x(0)},${y(0)} ${P(REL.real)} ${hx},${y(0)}" fill="var(--accent)" opacity=".12"/>`;
  g+=`<polyline class="draw" pathLength="1" points="${P(REL.real)}" fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linejoin="round"/>`;
  REL.real.forEach((p,i)=>g+=`<circle cx="${x(p[0])}" cy="${y(p[1])}" r="${i===3?5:3.2}" fill="var(--accent)"${i===3?` class="pop" style="transform-origin:${x(p[0])}px ${y(p[1])}px"`:''}/>`);
  g+=`<text x="${hx+8}" y="${y(47)-9}" font-size="11" font-weight="700" fill="var(--fg)">Hoy · 47 pts</text>`;
  g+=`<circle cx="${x(6)}" cy="${y(0)}" r="4" fill="var(--surface)" stroke="var(--accent)" stroke-width="2"/>`;
  g+=`<line x1="${x(7)}" x2="${x(7)}" y1="${pad.t}" y2="${y(0)}" stroke="var(--red)" stroke-dasharray="3 3"/>`;
  if(!compact){g+=`<text x="${x(7)+6}" y="${y(24)}" font-size="10" fill="var(--red)" font-weight="700">Entrega</text><text x="${x(7)+6}" y="${y(24)+13}" font-size="10" fill="var(--red)">15/12</text>`;
    g+=`<text x="${x(2)+6}" y="${y(76)-6}" font-size="10" fill="var(--amber)" font-weight="700">+8 pts (PM-08)</text>`;
    g+=`<text x="${x(7)+6}" y="${y(76)+4}" font-size="10" fill="var(--amber)" font-weight="700">Alcance</text><text x="${x(7)+6}" y="${y(76)+17}" font-size="10" fill="var(--amber)">76 pts</text>`;
    g+=`<text x="${x(6)}" y="${y(0)-10}" text-anchor="middle" font-size="10" fill="var(--accent)" font-weight="700">27/11</text>`;}
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Burndown del proyecto: quedan 47 de 76 puntos; la proyección termina en el Sprint 6, antes de la entrega del 15/12">${g}</svg>
  <div class="row legend" style="gap:14px;font-size:12px;color:var(--muted)"><span><i style="background:var(--accent)"></i>Real</span><span><i class="dash" style="border-color:var(--muted)"></i>Ideal</span><span><i class="dot" style="border-color:var(--accent)"></i>Proyección</span><span><i style="background:var(--amber)"></i>Alcance total</span><span><i class="bar" style="background:var(--blue)"></i>Puntos terminados por Sprint</span></div>`;
}
function projectCard(){
  return `<div class="card"><div class="row" style="justify-content:space-between;gap:10px;margin-bottom:6px"><div><h3 style="margin:0">Burndown del proyecto</h3><p class="hint" style="margin:2px 0 0">Puntos de historia pendientes de todo el Product Backlog · 7 Sprints · 01/09 al 15/12/2026</p></div>${pill('A tiempo: cierre estimado 27/11','ok')}</div>
   <div class="grid g4" style="margin:12px 0 4px">${[['38%','Avance del proyecto','29 de 76 pts'],['12','Velocidad promedio','pts por Sprint (S1–S2)'],['S6','Cierre estimado','27/11 · 2 semanas de holgura'],['+8','Cambio de alcance','PM-08 agregada en S3']].map(k=>`<div class="card kpi"><div class="l">${k[1]}</div><div class="v">${k[0]}</div><div class="hint">${k[2]}</div></div>`).join('')}</div>
   <div class="rb-wrap">${projectBurndown()}</div>
   <div class="tw" style="margin-top:12px"><table><thead><tr><th>Sprint</th><th>Fechas</th><th class="num">Comprometido</th><th class="num">Terminado</th><th class="num">Pendiente al cierre</th><th>Estado</th></tr></thead><tbody>
    ${[['Sprint 1','01/09 – 12/09','14','13','55','Cerrado','ok'],['Sprint 2','15/09 – 26/09','12','11','44','Cerrado','ok'],['Sprint 3','05/10 – 16/10','24','5 (en curso)','47 hoy','En curso','info'],['Sprint 4','19/10 – 30/10','—','—','16 (proyección)','Planificado','mut']].map(r=>`<tr><td><b>${r[0]}</b></td><td class="mono">${r[1]}</td><td class="num mono">${r[2]}</td><td class="num mono">${r[3]}</td><td class="num mono">${r[4]}</td><td>${pill(r[5],r[6])}</td></tr>`).join('')}
   </tbody></table></div></div>`;
}

function donut(){
  const parts=[[3,'var(--muted)'],[2,'var(--blue)'],[2,'var(--amber)'],[3,'var(--green)']];let a=0,s='';const R=46,C=2*Math.PI*R;
  parts.forEach(([n,c])=>{const l=C*n/10;s+=`<circle r="${R}" cx="60" cy="60" fill="none" stroke="${c}" stroke-width="16" stroke-dasharray="${l-2} ${C-l+2}" stroke-dashoffset="${-a}" transform="rotate(-90 60 60)"/>`;a+=l});
  return `<svg class="spin-in" viewBox="0 0 120 120" width="130" role="img" aria-label="10 tareas: 3 pendientes, 2 en progreso, 2 en revisión, 3 finalizadas">${s}<text x="60" y="58" text-anchor="middle" font-size="22" font-weight="800" fill="var(--fg)">10</text><text x="60" y="75" text-anchor="middle" font-size="10" fill="var(--muted)">tareas</text></svg>`;
}

/* ===== Navegación lateral por vista ===== */
const NAV={
 c:[['Mi espacio'],['hu10','Inicio',I.dash],['hu03','Mis proyectos',I.proj],['hu04','Product Backlog',I.back],['hu05','Sprint actual',I.spr],['hu06','Compromiso del Sprint',I.plan],['hu07','Mis tareas',I.task],['hu08','Tablero',I.board],['Equipo'],['hu13','Daily Scrum',I.daily],['hu14','Sprint Review',I.retro],['hu15','Refinamiento',I.back],['hu16','Planning Poker',I.poker],['hu09','Impedimentos',I.imp],['hu11','Retrospectiva',I.retro],['hu02','Mi perfil',I.user],['hu12','Vista móvil',I.dev]],
 a:[['Gestión'],['hu10','Dashboard',I.dash],['hu03','Proyectos',I.proj],['hu04','Product Backlog',I.back],['hu05','Sprints',I.spr],['hu06','Planificación',I.plan],['hu13','Daily Scrum',I.daily],['hu14','Sprint Review',I.retro],['hu15','Refinamiento',I.back],['hu16','Planning Poker',I.poker],['hu07','Tareas',I.task],['hu08','Tablero',I.board],['hu09','Impedimentos',I.imp],['hu11','Retrospectivas',I.retro],['Administración'],['hu02','Usuarios y roles',I.users],['hu01','Seguridad',I.lock],['hu12','Responsividad',I.dev]],
};
NAV.s=[['Cliente'],['hu14','Sprint Review',I.retro]];
const WHO={s:['AB','Andrés Brenes','Stakeholder'],c:['LV','Luis Vargas','Developer'],a:['DM','Diego Mora','Scrum Master · Admin']};

function shell(_view,hu,crumb,body){
  const v=NAVV;
  const nav=NAV[v].map(n=>n.length===1?`<div class="grp">${n[0]}</div>`:`<a href="${href(n[0])}" class="${n[0]===hu?'on':''}"${n[0]===hu?' aria-current="page"':''}>${n[2]}<span>${n[1]}</span></a>`).join('');
  const w=[initials(SESSION.nombre),SESSION.nombre||'Usuario',SESSION.rol||''];
  return `<div class="app"><aside class="side"><div class="brand">${LOGO}<span>Kadencia</span></div>${nav}
   <div class="who">${av(w[0],avc[w[0]])}<div><div style="color:#fff;font-weight:700">${w[1]}</div><div>${w[2]}</div></div></div><div class="ver" title="Si no ves esta versión, recarga con Ctrl + F5">Versión 10/12/2026 · ${IS_DEMO?'modo demo':'conectada a la API'}</div></aside>
   <div class="main"><header class="top"><button class="menu-btn" data-menu aria-label="Abrir menú"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><div class="crumb">${crumb}</div><div class="sp">${IS_DEMO?'<span class="pill p-warn demo-pill">Modo demo</span>':''}<button class="btn sm theme-btn" data-theme-toggle aria-label="Cambiar tema"><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.5a6.5 6.5 0 0 1 0 13z" fill="currentColor"/></svg></button><button class="btn sm logout">Cerrar sesión</button></div></header>
   <div class="screen">${ctxBar(hu)}${body}</div></div>${bnav(view,hu)}<div class="scrim" data-menu></div></div>`;
}

const BN={s:[['hu14','Review',I.retro]],c:[['hu10','Inicio',I.dash],['hu08','Tablero',I.board],['hu07','Tareas',I.task],['hu04','Backlog',I.back]],a:[['hu10','Dashboard',I.dash],['hu04','Backlog',I.back],['hu08','Tablero',I.board],['hu02','Usuarios',I.users]]};
function bnav(_view,hu){return `<nav class="bnav" aria-label="Navegación principal">${BN[NAVV].map(b=>`<a href="${href(b[0])}" class="${b[0]===hu?'on':''}">${b[2]}<span>${b[1]}</span></a>`).join('')}<a data-menu>${ico('<path d="M4 6h16M4 12h16M4 18h16"/>')}<span>Menú</span></a></nav>`}
/* ===== Pantallas ===== */
const S={};
S.hu01={t:'Autenticación y seguridad',hu:'Como usuario, quiero iniciar sesión para acceder de forma segura al sistema.',resp:'Estudiante 1',
c:()=>`<div class="login"><div class="art"><div class="brand" style="padding:0">${LOGO}<span>Kadencia</span></div>
  <div><h2>Tus Sprints, tu backlog y tu equipo en un solo lugar.</h2><p style="margin-top:12px">Gestión de proyectos SCRUM para equipos de desarrollo: backlog priorizado, tablero y burndown calculado con datos reales.</p></div>
  <svg class="bars" viewBox="0 0 320 120" width="320" style="max-width:100%;opacity:.6" aria-hidden="true">${[0,1,2,3,4,5,6,7,8,9].map(i=>`<rect style="animation-delay:${.2+i*.08}s" x="${i*32}" y="${20+i*9}" width="22" height="${100-i*9}" rx="3" fill="#3DBBA5"/>`).join('')}</svg><span class="orb o1"></span><span class="orb o2"></span></div>
 <div class="frm"><form onsubmit="return false"><div><h1 style="font-size:24px;font-weight:800">Iniciar sesión</h1><p class="muted" style="margin:4px 0 0">Ingresa con tu correo institucional.</p></div>
  <div class="alert bad">✕ <span>Correo o contraseña incorrectos. Te quedan <b>2 intentos</b> antes del bloqueo temporal de 30 minutos.</span></div>
  <div class="f"><label for="lmail">Correo</label><input id="lmail" class="in" value="luis.vargas@kadencia.cr"></div>
  <div class="f"><label for="lpass">Contraseña</label><input id="lpass" class="in err" type="password" value="xxxxxxxx"><span class="hint err">La contraseña no coincide.</span></div>
  <div class="row" style="justify-content:space-between"><label class="chk"><i class="on">✓</i>Recordarme</label><a href="#" class="muted" style="font-size:13px">¿Olvidaste tu contraseña?</a></div>
  <button class="btn pri" id="loginBtn" style="justify-content:center;padding:11px">Ingresar</button>
  <p class="hint" style="text-align:center">La sesión expira tras 30 minutos sin actividad.</p></form></div></div>`,
a:()=>shell('a','hu01','Administración / <b>Seguridad y sesiones</b>',`
 <div class="ph"><div><h1>Seguridad y sesiones</h1><p>Política de acceso, sesiones activas y bitácora de intentos de inicio de sesión.</p></div><button class="btn pri">Guardar política</button></div>
 <div class="grid g4">${[['14','Sesiones activas'],['3','Cuentas bloqueadas'],['27','Intentos fallidos (24 h)'],['30 min','Expiración por inactividad']].map(k=>`<div class="card kpi"><div class="v">${k[0]}</div><div class="l">${k[1]}</div></div>`).join('')}</div>
 <div class="grid g12"><div class="card"><h3>Política de acceso</h3><div class="fg">
  <div class="f"><label for="p1">Intentos fallidos antes del bloqueo</label><input id="p1" class="in" value="5"></div>
  <div class="f"><label for="p2">Minutos de bloqueo</label><input id="p2" class="in" value="30"></div>
  <div class="f"><label for="p3">Expiración de sesión (minutos)</label><input id="p3" class="in" value="30"></div>
  <label class="chk"><i class="on">✓</i>Contraseña mínima de 8 caracteres con número y mayúscula</label>
  <label class="chk"><i class="on">✓</i>Almacenar contraseñas con hash (bcrypt)</label>
  <label class="chk"><i class="on">✓</i>Redirigir al login las rutas protegidas sin sesión</label></div></div>
 <div class="tw"><table><thead><tr><th>Usuario</th><th>Evento</th><th>IP</th><th>Fecha y hora</th><th></th></tr></thead><tbody>
  ${[['Luis Vargas','LV','Intento fallido','190.10.8.21','14/10/2026 13:58','bad'],['Ana Solano','AS','Inicio de sesión','201.200.4.77','14/10/2026 13:41','ok'],['Marco Quesada','MQ','Cuenta bloqueada','190.10.8.40','14/10/2026 12:10','bad'],['Karla Jiménez','KJ','Cierre de sesión','186.15.2.9','14/10/2026 11:55','mut'],['Diego Mora','DM','Inicio de sesión','186.15.2.11','14/10/2026 08:02','ok']].map(r=>`<tr><td><div class="who-cell">${av(r[1],avc[r[1]])}${r[0]}</div></td><td>${pill(r[2],r[5])}</td><td class="mono">${r[3]}</td><td class="mono">${r[4]}</td><td>${r[2]==='Cuenta bloqueada'?'<button class="btn sm">Desbloquear</button>':'<button class="btn sm dan">Cerrar sesión</button>'}</td></tr>`).join('')}
 </tbody></table></div></div>
 <div class="grid g2">${[['🔒','Acceso denegado','Tu rol (Miembro del equipo) no tiene permiso para abrir «Usuarios y roles». Si lo necesitas, pídeselo al administrador.','Volver al inicio'],['⏱','Sesión expirada','Tu sesión se cerró tras 30 minutos sin actividad. Inicia sesión de nuevo para continuar.','Iniciar sesión']].map(c=>`<div class="card" style="text-align:center;display:flex;flex-direction:column;gap:8px;align-items:center"><div style="font-size:30px">${c[0]}</div><h3 style="margin:0">${c[1]}</h3><p class="muted" style="margin:0;max-width:38ch">${c[2]}</p><button class="btn pri">${c[3]}</button></div>`).join('')}</div>`),
nc:'Pantalla de inicio de sesión con validación de credenciales y mensaje de error claro. Muestra el contador de intentos antes del bloqueo y el aviso de expiración de sesión.',
na:'Panel del administrador para configurar la política de acceso (intentos, bloqueo, expiración) y revisar la bitácora de eventos de sesión. Permite cerrar sesiones activas o desbloquear cuentas.',
crit:['Credenciales válidas abren el dashboard según el rol.','Credenciales inválidas muestran un mensaje sin revelar cuál dato falló.','Tras 5 intentos fallidos la cuenta se bloquea 30 minutos.','Las rutas protegidas redirigen al login si no hay sesión.']};

const USERS=[['Ana Solano','AS','ana.solano@kadencia.cr','Product Owner, Administrador','Activo'],['Diego Mora','DM','diego.mora@kadencia.cr','Scrum Master','Activo'],['Luis Vargas','LV','luis.vargas@kadencia.cr','Miembro del equipo','Activo'],['Karla Jiménez','KJ','karla.jimenez@kadencia.cr','Miembro del equipo','Activo'],['Marco Quesada','MQ','marco.quesada@kadencia.cr','Miembro del equipo','Bloqueado'],['Sofía Rojas','SR','sofia.rojas@kadencia.cr','Administrador','Activo'],['Andrés Brenes','AB','andres.brenes@cliente.cr','Stakeholder','Inactivo']];
/* ===== HU-02 · Usuarios y roles (vista del Administrador) =====
   La pantalla se dibuja desde USR:
   - modo demo: datos de ejemplo y las acciones cambian solo la memoria;
   - con API: js/pages/usuarios.page.js llena USR y define USR_ACTIONS. */
const USR_ROLES_DEMO=[{id:1,nombre:'Administrador'},{id:2,nombre:'Product Owner'},{id:3,nombre:'Scrum Master'},{id:4,nombre:'Miembro del equipo'},{id:5,nombre:'Stakeholder'}];
function demoUsuarios(){
  return {live:false,roles:USR_ROLES_DEMO,usuarios:USERS.map((u,i)=>{const ids=u[3].split(',').map(r=>(USR_ROLES_DEMO.find(x=>x.nombre===r.trim())||{}).id).filter(Boolean);
    return {idUsuario:i+1,nombre:u[0],correo:u[2],activo:u[4]!=='Inactivo',bloqueado:u[4]==='Bloqueado',roles:u[3],idsRoles:ids}})};
}
let USR=IS_DEMO?demoUsuarios():{live:true,loading:true,usuarios:[],roles:[]};
let USR_ACTIONS=null;
const esYo=u=>String(u.idUsuario)===String(SESSION.id)||(SESSION.email&&u.correo===SESSION.email);
const rolPill=r=>pill(safe(r),/admin|super/i.test(r)?'bad':/owner/i.test(r)?'acc':/scrum/i.test(r)?'info':'mut');

function usuariosScreen(){
  if(USR.loading||USR.error)return shell('a','hu02','Administración / <b>Usuarios y roles</b>',`<div class="card denied"><div class="big">${USR.loading?'⏳':'⚠'}</div><h3 style="margin:0">${USR.loading?'Cargando…':'No se pudieron cargar los usuarios'}</h3><p class="muted" style="margin:0;max-width:52ch">${USR.loading?'':safe(USR.error)}</p></div>`);
  const us=USR.usuarios,activos=us.filter(u=>u.activo).length;
  const rows=us.map(u=>{const i=initials(u.nombre),yo=esYo(u);
    const est=!u.activo?pill('Inactivo','mut'):u.bloqueado?pill('Bloqueado','bad'):pill('Activo','ok');
    const roles=u.roles?u.roles.split(',').map(r=>rolPill(r.trim())).join(' '):'<span class="hint">Sin rol</span>';
    return `<tr><td><div class="who-cell">${av(i,avc[i]||'a')}<b>${safe(u.nombre)}</b>${yo?' <span class="hint">(tú)</span>':''}</div></td><td class="mono">${safe(u.correo)}</td><td><div class="row" style="gap:4px">${roles}</div></td><td>${est}</td>
     <td><div class="row" style="flex-wrap:nowrap"><button class="btn sm" data-api data-usr="editar" data-id="${u.idUsuario}">Editar</button>${yo?'':u.activo?`<button class="btn sm dan" data-api data-usr="desactivar" data-id="${u.idUsuario}">Desactivar</button>`:`<button class="btn sm" data-api data-usr="activar" data-id="${u.idUsuario}">Activar</button>`}</div></td></tr>`}).join('');
  return shell('a','hu02','Administración / <b>Usuarios y roles</b>',`
 <div class="ph"><div><h1>Usuarios y roles</h1><p>${us.length} usuarios · ${activos} activos. Roles: ${USR.roles.map(r=>safe(r.nombre)).join(', ')}. Un usuario puede tener más de un rol.</p></div><button class="btn pri" data-api data-usr="nuevo">+ Nuevo usuario</button></div>
 <div class="tw"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Roles</th><th>Estado</th><th></th></tr></thead><tbody>
 ${rows||'<tr><td colspan="5"><p class="hint" style="margin:6px 0">No hay usuarios registrados.</p></td></tr>'}</tbody></table></div>
 <div class="card" data-no-buscar><h3>Matriz de permisos por rol</h3><p class="hint" style="margin:0 0 10px">Lo que permite cada rol en el sistema (lo aplican las APIs).</p><div class="tw"><table><thead><tr><th>Permiso</th><th>Administrador</th><th>Product Owner</th><th>Scrum Master</th><th>Miembro</th></tr></thead><tbody>
 ${[['Gestionar usuarios y roles (HU-02)',1,0,0,0],['Crear, editar y cerrar proyectos (HU-03)',1,1,0,0],['Registrar, priorizar y aprobar historias (HU-04)',1,1,0,0],['Validar criterios y aceptar historias (HU-04)',1,1,0,0],['Planificar el Sprint y confirmar compromiso (HU-06)',1,1,1,0],['Marcar criterios cumplidos con evidencia (HU-04)',1,1,1,1],['Consultar backlog, proyectos y compromiso',1,1,1,1]].map(r=>`<tr><td>${r[0]}</td>${r.slice(1).map(v=>`<td>${v?'<span class="pill p-ok">✓ Sí</span>':'<span class="hint">—</span>'}</td>`).join('')}</tr>`).join('')}
 </tbody></table></div><p class="hint" style="margin:8px 0 0">SuperUsuario tiene los mismos permisos que Administrador.</p></div>`)}

function formUsuario(u){
  const v=u||{nombre:'',correo:'',idsRoles:[]};
  const half=h=>h.replace('class="f"','class="f half"');
  const body=`
   ${half(fld('nombre','Nombre completo',`<input id="bl_nombre" data-k="nombre" class="in" maxlength="150" value="${safe(v.nombre)}" placeholder="Ej.: María Fernández">`,1))}
   ${half(fld('correo','Correo institucional',`<input id="bl_correo" data-k="correo" class="in" type="email" maxlength="150" value="${safe(v.correo)}" placeholder="nombre@kadencia.cr">`,1))}
   ${u?'':fld('password','Contraseña temporal',`<input id="bl_password" data-k="password" class="in" type="password" autocomplete="new-password" placeholder="Mínimo 8 caracteres, con un número y una mayúscula">`,1)}
   <div class="f"><label>Roles <span class="req">*</span></label><div class="grid g3" style="gap:8px">${USR.roles.map(r=>`<label class="chk"><input type="checkbox" data-rol value="${r.id}"${v.idsRoles.includes(r.id)?' checked':''}> ${safe(r.nombre)}</label>`).join('')}</div><span class="hint err" data-err="roles" hidden></span></div>
   ${u&&esYo(u)?'<p class="hint">Estás editando tu propio usuario: no puedes quitarte el rol de Administrador.</p>':''}
   <p class="hint"><span class="req">*</span> Campos obligatorios${u?'':' · La contraseña se guarda encriptada (BCrypt)'}.</p>`;
  blModal(u?`Editar usuario · ${safe(u.nombre)}`:'Nuevo usuario',body,u?'Guardar usuario':'Crear usuario',{
    validate:f=>{const e={},g=k=>f.querySelector(`[data-k="${k}"]`)?.value.trim()??'';
      if(!g('nombre'))e.nombre='El nombre es obligatorio.';
      if(!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(g('correo')))e.correo='Escribe un correo válido, por ejemplo nombre@kadencia.cr.';
      else if(USR.usuarios.some(x=>x.correo.toLowerCase()===g('correo').toLowerCase()&&(!u||x.idUsuario!==u.idUsuario)))e.correo='Ya existe un usuario con ese correo.';
      if(!u){const p=f.querySelector('[data-k="password"]').value;if(p.length<8||!/\d/.test(p)||!/[A-Z]/.test(p))e.password='Usa al menos 8 caracteres, con un número y una mayúscula.'}
      const ids=[...f.querySelectorAll('[data-rol]:checked')].map(c=>+c.value);
      if(!ids.length)e.roles='Asigna al menos un rol.';
      else if(u&&esYo(u)&&!USR.roles.some(r=>ids.includes(r.id)&&/admin|super/i.test(r.nombre)))e.roles='No puedes quitarte el rol de Administrador.';
      return e},
    save:f=>{const g=k=>f.querySelector(`[data-k="${k}"]`)?.value.trim()??'';
      const datos={nombre:g('nombre'),correo:g('correo').toLowerCase(),idsRoles:[...f.querySelectorAll('[data-rol]:checked')].map(c=>+c.value)};
      if(!u)datos.password=f.querySelector('[data-k="password"]').value;
      return usrRun(u?'editar':'crear',u?{id:u.idUsuario,datos}:{datos})}});
}
async function usrRun(kind,p){
  try{
    const msg=USR_ACTIONS&&USR_ACTIONS[kind]?await USR_ACTIONS[kind](p):demoUSR(kind,p);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg)+(USR.live?'':' (demo)'),kind==='desactivar'?'info':'ok');
    return true;
  }catch(e){toast(esc(e.message),'warn');return false}
}
function demoUSR(kind,p){
  const nombresRoles=ids=>USR.roles.filter(r=>ids.includes(r.id)).map(r=>r.nombre).join(', ');
  if(kind==='crear'){USR.usuarios.push({idUsuario:Date.now(),nombre:p.datos.nombre,correo:p.datos.correo,activo:true,bloqueado:false,idsRoles:p.datos.idsRoles,roles:nombresRoles(p.datos.idsRoles)});return `Usuario ${p.datos.nombre} creado.`}
  const u=USR.usuarios.find(x=>x.idUsuario===+p.id);
  if(kind==='editar'){Object.assign(u,{nombre:p.datos.nombre,correo:p.datos.correo,idsRoles:p.datos.idsRoles,roles:nombresRoles(p.datos.idsRoles)});return `${u.nombre} actualizado.`}
  if(kind==='desactivar'){u.activo=false;return `${u.nombre} desactivado: ya no podrá iniciar sesión.`}
  if(kind==='activar'){u.activo=true;return `${u.nombre} activado.`}
}
async function usrClick(kind,id,el){
  if(kind==='nuevo')return formUsuario(null);
  const u=USR.usuarios.find(x=>String(x.idUsuario)===String(id));
  if(kind==='editar')return formUsuario(u);
  if(kind==='desactivar'&&!await askConfirm('Desactivar usuario',`${esc(u.nombre)} ya no podrá iniciar sesión. Sus datos y su historial se conservan, y se puede activar de nuevo.`,'Desactivar'))return;
  const prev=el?.innerHTML;if(el){el.disabled=true;el.innerHTML='<span class="spinner"></span>'}
  const ok=await usrRun(kind,{id});
  if(!ok&&el&&el.isConnected){el.disabled=false;el.innerHTML=prev}
}
document.getElementById('root').addEventListener('click',e=>{if(cur!=='hu02'||view!=='a')return;
  const b=e.target.closest('button[data-usr]');if(!b||b.disabled)return;e.preventDefault();e.stopPropagation();usrClick(b.dataset.usr,b.dataset.id,b)});

S.hu02={t:'Usuarios, roles y permisos',hu:'Como administrador, quiero gestionar usuarios y roles para controlar el acceso.',resp:'Estudiante 2',
c:()=>shell('c','hu02','Mi espacio / <b>Mi perfil</b>',`
 <div class="ph"><div><h1>Mi perfil</h1><p>Tus datos de cuenta y los permisos que te asignó el administrador.</p></div></div>
 <div class="grid g12"><div class="card" style="display:flex;flex-direction:column;gap:12px;align-items:flex-start"><span class="av b" style="width:64px;height:64px;font-size:20px">${initials(SESSION.nombre)}</span><div><div style="font-weight:800;font-size:17px">${safe(SESSION.nombre)}</div><div class="muted">${safe(SESSION.email||'')}</div></div>${pill(safe(SESSION.rol||'Sin rol'),'info')}<div class="hint">Último acceso: 14/10/2026 08:14</div></div>
 <div class="card"><h3>Datos personales</h3><div class="fg g2 grid"><div class="f"><label for="u1">Nombre completo</label><input id="u1" class="in" value="${safe(SESSION.nombre)}"></div><div class="f"><label for="u2">Teléfono</label><input id="u2" class="in" value="8812-4410"></div></div>
 <h3 style="margin-top:18px">Cambiar contraseña</h3><div class="grid g3"><div class="f"><label for="u3">Actual</label><input id="u3" class="in" type="password" value="xxxxxxxx"></div><div class="f"><label for="u4">Nueva</label><input id="u4" class="in" type="password" value="xxxxxxxxxx"></div><div class="f"><label for="u5">Confirmar</label><input id="u5" class="in" type="password" value="xxxxxxxxxx"></div></div>
 <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn">Cancelar</button><button class="btn pri">Guardar cambios</button></div></div></div>
 <div class="card"><h3>Lo que puedo hacer según mi rol</h3><div class="grid g3">${[['Consultar Product Backlog',1],['Crear y actualizar mis tareas',1],['Mover tareas en el tablero',1],['Reportar impedimentos',1],['Aportar a la retrospectiva',1],['Gestionar usuarios',0],['Priorizar historias',0],['Crear Sprints',0],['Cerrar proyectos',0]].map(p=>`<label class="chk"><i class="${p[1]?'on':''}">${p[1]?'✓':''}</i><span class="${p[1]?'':'muted'}">${p[0]}</span></label>`).join('')}</div></div>`),
a:()=>usuariosScreen(),
nc:'El miembro del equipo consulta y edita sus datos, cambia su contraseña y ve qué acciones le permite su rol. No puede modificar su propio rol.',
na:'El administrador lista, busca, crea, edita y desactiva usuarios, asigna uno o varios roles y define la matriz de permisos que controla el acceso a cada módulo.',
crit:['Solo el Administrador accede a esta pantalla.','El correo es único y se valida su formato.','Un usuario puede tener más de un rol.','Desactivar un usuario cierra sus sesiones y bloquea su acceso.']};

const PROJS=[['PRJ-001','Portal de Matrícula CUC','01/09/2026','15/12/2026','Activo',['AS','DM','LV','KJ','MQ'],38],['PRJ-002','App de Biblioteca','15/08/2026','30/11/2026','Activo',['SR','DM','KJ'],61],['PRJ-003','Inventario de equipo TI','01/10/2026','28/02/2027','En pausa',['AS','LV'],12],['PRJ-004','Sitio de Egresados','10/03/2026','30/07/2026','Cerrado',['AS','MQ','KJ'],100]];
const pst={Activo:'ok','En pausa':'warn',Cerrado:'mut'};
/* ===== HU-03 · Gestión de proyectos =====
   La pantalla se dibuja desde PRJ:
   - modo demo: datos de ejemplo y las acciones cambian solo la memoria;
   - con API: js/pages/proyectos.page.js llena PRJ y define PRJ_ACTIONS. */
const PRJ_ROLES_DEMO=['Product Owner','Scrum Master','Developer','Stakeholder'];
const isoDeDMY=t=>{const m=String(t).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}`:t};
function demoProyectos(){
  const usuarios=USERS.map(u=>({idUsuario:u[1],nombre:u[0],correo:u[2],roles:u[3]}));
  const nombre=i=>(USERS.find(u=>u[1]===i)||[i])[0];
  const proyectos=PROJS.map((p,k)=>{const miembros=p[5].map((i,j)=>({idUsuario:i,nombre:nombre(i),correo:'',rol:j===0?'Product Owner':j===1?'Scrum Master':'Developer'}));
    const yo=initials(SESSION.nombre);
    return {idProyecto:k+1,codigo:p[0],nombre:p[1],descripcion:k===0?'Sistema web para que los estudiantes del CUC consulten la oferta de cursos, matriculen en línea y reciban su comprobante.':null,
      fechaInicio:isoDeDMY(p[2]),fechaFin:isoDeDMY(p[3]),estado:p[4],productOwner:miembros[0]?.nombre||null,scrumMaster:miembros[1]?.nombre||null,
      cantidadMiembros:miembros.length,historias:10,historiasTerminadas:Math.round(p[6]/10),sprintActivo:k===0?'Sprint 3':null,
      miRol:(miembros.find(m=>m.idUsuario===yo)||{}).rol||null,miembros}});
  return {live:false,proyectos,usuarios,roles:PRJ_ROLES_DEMO};
}
let PRJ=IS_DEMO?demoProyectos():{live:true,loading:true,proyectos:[],usuarios:[],roles:[]};
let PRJ_ACTIONS=null;
let prjTab='Activo';

function prjEmpty(view,crumb){const [ic,ti,tx]=PRJ.loading?['⏳','Cargando…','']
  :PRJ.error?['⚠','No se pudieron cargar los proyectos',safe(PRJ.error)]:[];
  return ic?shell(view,'hu03',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`):null}
const avsMiembros=p=>`<div class="avs">${p.miembros.slice(0,6).map(m=>{const i=initials(m.nombre);return av(i,avc[i])}).join('')}${p.miembros.length>6?`<span class="hint">+${p.miembros.length-6}</span>`:''}</div>`;
const backlogLink=p=>`<a class="btn sm" href="backlog.html?proyecto=${p.idProyecto}" title="Ver el Product Backlog de este proyecto">Backlog</a>`;

S.hu03={t:'Gestión de proyectos',hu:'Como Product Owner, quiero crear proyectos para organizar el trabajo de cada iniciativa.',resp:'Estudiante 1',
c:()=>{const e=prjEmpty('c','Mi espacio / <b>Mis proyectos</b>');if(e)return e;
 const mios=PRJ.live?PRJ.proyectos:PRJ.proyectos.filter(p=>p.miRol); // con API ya llegan solo los míos
 const cuenta=s=>mios.filter(p=>p.estado===s).length;
 const lista=mios.filter(p=>p.estado===prjTab);
 const cards=lista.map(p=>{const pct=p.historias?Math.round(p.historiasTerminadas/p.historias*100):0;
   return `<div class="card" data-buscable style="display:flex;flex-direction:column;gap:10px"><div class="row" style="justify-content:space-between"><span class="mono muted">${safe(p.codigo)}</span>${pill(safe(p.estado),pst[p.estado]||'mut')}</div>
   <h3 style="margin:0">${safe(p.nombre)}</h3>${p.descripcion?`<p class="muted" style="margin:0">${safe(p.descripcion)}</p>`:''}
   <div class="hint">${fd(p.fechaInicio)} – ${fd(p.fechaFin)}${p.sprintActivo?` · ${safe(p.sprintActivo)} en curso`:''}</div>
   <div class="bar"><span style="width:${pct}%"></span></div><span class="hint">${p.historiasTerminadas} de ${p.historias} historias terminadas (${pct}%)</span>
   <div class="grid g2"><div><div class="hint">Product Owner</div><b>${safe(p.productOwner||'—')}</b></div><div><div class="hint">Scrum Master</div><b>${safe(p.scrumMaster||'—')}</b></div></div>
   <div class="row" style="justify-content:space-between">${p.miRol?pill('Mi rol: '+safe(p.miRol),'acc'):'<span></span>'}${avsMiembros(p)}</div>
   <div class="row" style="justify-content:flex-end">${backlogLink(p)}</div></div>`}).join('');
 return shell('c','hu03','Mi espacio / <b>Mis proyectos</b>',`
 <div class="ph"><div><h1>Mis proyectos</h1><p>Proyectos en los que participas.</p></div>
  <div class="tabs" style="border:0" role="tablist">${['Activo','En pausa','Cerrado'].map(s=>`<span role="tab" tabindex="0" data-prj-tab="${s}" class="${prjTab===s?'on':''}" aria-selected="${prjTab===s}">${s==='Activo'?'Activos':s==='Cerrado'?'Cerrados':s} (${cuenta(s)})</span>`).join('')}</div></div>
 <div class="grid g3">${cards||`<div class="card"><p class="hint" style="margin:0">${mios.length?'No tienes proyectos en este estado.':'Todavía no participas en ningún proyecto. El Product Owner o el Administrador te puede agregar.'}</p></div>`}</div>`)},
a:()=>{const e=prjEmpty('a','Gestión / <b>Proyectos</b>');if(e)return e;
 const rows=PRJ.proyectos.map(p=>{const acts=[];
   if(PUEDE_PO&&p.estado!=='Cerrado')acts.push(`<button class="btn sm" data-api data-prj="editar" data-id="${p.idProyecto}">Editar</button>`,`<button class="btn sm dan" data-api data-prj="cerrar" data-id="${p.idProyecto}">Cerrar</button>`);
   if(PUEDE_PO&&p.estado==='Cerrado')acts.push(`<button class="btn sm" data-api data-prj="reabrir" data-id="${p.idProyecto}">Reabrir</button>`);
   acts.push(backlogLink(p));
   return `<tr><td class="mono">${safe(p.codigo)}</td><td><b>${safe(p.nombre)}</b></td><td class="mono" style="white-space:nowrap">${fd(p.fechaInicio)}<br>${fd(p.fechaFin)}</td>
    <td>${safe(p.productOwner||'—')}</td><td>${safe(p.scrumMaster||'—')}</td><td>${avsMiembros(p)}</td><td>${pill(safe(p.estado),pst[p.estado]||'mut')}</td>
    <td><div class="row" style="flex-wrap:nowrap">${acts.join('')}</div></td></tr>`}).join('');
 return shell('a','hu03','Gestión / <b>Proyectos</b>',`
 <div class="ph"><div><h1>Proyectos</h1><p>${PUEDE_PO?'Crear, consultar, modificar y cerrar proyectos.':'Consulta de proyectos. Los crea y modifica el Product Owner o el Administrador.'} ${PRJ.proyectos.length} proyectos.</p></div>${PUEDE_PO?'<button class="btn pri" data-api data-prj="nuevo">+ Nuevo proyecto</button>':''}</div>
 <div class="tw"><table><thead><tr><th>Código</th><th>Proyecto</th><th>Inicio / fin</th><th>Product Owner</th><th>Scrum Master</th><th>Miembros</th><th>Estado</th><th></th></tr></thead><tbody>
 ${rows||`<tr><td colspan="8"><p class="hint" style="margin:6px 0">Todavía no hay proyectos. ${PUEDE_PO?'Crea el primero con “+ Nuevo proyecto”.':''}</p></td></tr>`}</tbody></table></div>
 <div class="alert info">ⓘ <span>Regla: el proyecto debe tener al menos un Product Owner y un Scrum Master. Un proyecto cerrado queda en solo lectura.</span></div>`)},
nc:'El miembro ve tarjetas con los proyectos donde participa, su estado, fechas, avance y equipo, y puede abrir su Product Backlog.',
na:'El PO/Administrador gestiona el CRUD de proyectos: nombre, descripción, fechas, estado y miembros con su rol. La acción “Cerrar” cambia el estado sin borrar el historial.',
crit:['Nombre, fechas y estado son obligatorios.','La fecha de fin no puede ser anterior a la de inicio.','No se guarda un proyecto sin PO ni Scrum Master.','Un proyecto cerrado queda en solo lectura.']};

/* ---------- Formulario de proyecto ---------- */
function miembroRow(m){
  const us=PRJ.usuarios,rs=PRJ.roles.length?PRJ.roles:PRJ_ROLES_DEMO;
  return `<div class="row"><select class="in" data-m-user aria-label="Persona"><option value="">Selecciona una persona…</option>${us.map(u=>`<option value="${safe(u.idUsuario)}"${String(u.idUsuario)===String(m?.idUsuario)?' selected':''}>${safe(u.nombre)}</option>`).join('')}</select>
   <select class="in" data-m-rol aria-label="Rol en el proyecto" style="max-width:170px">${rs.map(r=>`<option${r===(m?.rol||'Developer')?' selected':''}>${safe(r)}</option>`).join('')}</select>
   <button type="button" class="btn sm" data-m-x aria-label="Quitar miembro">✕</button></div>`}
function formProyecto(p){
  const hoy=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
  const v=p||{nombre:'',descripcion:'',fechaInicio:hoy,fechaFin:'',estado:'Activo',miembros:[]};
  const yo=PRJ.usuarios.find(u=>u.nombre===SESSION.nombre);
  const miembros=v.miembros.length?v.miembros:[{idUsuario:/product owner/i.test(SESSION.rol||'')&&yo?yo.idUsuario:'',rol:'Product Owner'},{idUsuario:'',rol:'Scrum Master'}];
  const half=h=>h.replace('class="f"','class="f half"');
  const body=`
   ${fld('nombre','Nombre del proyecto',`<input id="bl_nombre" data-k="nombre" class="in" maxlength="150" value="${safe(v.nombre)}" placeholder="Ej.: Portal de Becas CUC">`,1)}
   ${fld('descripcion','Descripción',`<textarea id="bl_descripcion" data-k="descripcion" class="in" placeholder="¿Qué problema resuelve este proyecto?">${safe(v.descripcion||'')}</textarea>`)}
   ${half(fld('fechaInicio','Fecha de inicio',`<input id="bl_fechaInicio" data-k="fechaInicio" class="in" type="date" value="${safe(v.fechaInicio)}">`,1))}
   ${half(fld('fechaFin','Fecha de fin',`<input id="bl_fechaFin" data-k="fechaFin" class="in" type="date" value="${safe(v.fechaFin)}">`,1))}
   ${fld('estado','Estado',`<select id="bl_estado" data-k="estado" class="in">${['Activo','En pausa'].map(s=>`<option${s===v.estado?' selected':''}>${s}</option>`).join('')}</select>`,1)}
   <div class="f"><label>Miembros y rol en el proyecto <span class="req">*</span></label><div class="bl-crit-list" id="prjMiembros">${miembros.map(miembroRow).join('')}</div>
    <button type="button" class="btn sm" id="prjAddMiembro" style="align-self:flex-start;margin-top:6px">+ Agregar miembro</button><span class="hint err" data-err="miembros" hidden></span></div>
   <div class="alert info" style="flex:1 1 100%">ⓘ <span>El proyecto debe tener al menos un Product Owner y un Scrum Master.</span></div>`;
  blModal(p?`Editar proyecto · ${safe(p.codigo)}`:'Nuevo proyecto',body,p?'Guardar proyecto':'Crear proyecto',{
    validate:f=>{const e={},g=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      if(!g('nombre'))e.nombre='El nombre del proyecto es obligatorio.';
      if(!g('fechaInicio'))e.fechaInicio='Indica la fecha de inicio.';
      if(!g('fechaFin'))e.fechaFin='Indica la fecha de fin.';
      else if(g('fechaInicio')&&g('fechaFin')<g('fechaInicio'))e.fechaFin='La fecha de fin no puede ser anterior a la de inicio.';
      const ms=[...f.querySelectorAll('#prjMiembros .row')].map(r=>({u:r.querySelector('[data-m-user]').value,r:r.querySelector('[data-m-rol]').value})).filter(m=>m.u);
      const ids=ms.map(m=>m.u);
      if(new Set(ids).size!==ids.length)e.miembros='Una persona solo puede aparecer una vez en el proyecto.';
      else if(!ms.some(m=>m.r==='Product Owner'))e.miembros='Falta asignar el Product Owner.';
      else if(!ms.some(m=>m.r==='Scrum Master'))e.miembros='Falta asignar el Scrum Master.';
      return e},
    save:f=>{const g=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      const miembros=[...f.querySelectorAll('#prjMiembros .row')].map(r=>({idUsuario:r.querySelector('[data-m-user]').value,rol:r.querySelector('[data-m-rol]').value})).filter(m=>m.idUsuario);
      const datos={nombre:g('nombre'),descripcion:g('descripcion')||null,fechaInicio:g('fechaInicio'),fechaFin:g('fechaFin'),estado:g('estado'),miembros};
      return prjRun(p?'editar':'crear',p?{id:p.idProyecto,datos}:{datos})}});
  const list=document.getElementById('prjMiembros');
  document.getElementById('prjAddMiembro').onclick=()=>{list.insertAdjacentHTML('beforeend',miembroRow(null));list.lastElementChild.querySelector('select').focus()};
  list.addEventListener('click',e=>{const x=e.target.closest('[data-m-x]');if(!x)return;if(list.children.length>1)x.parentElement.remove();else x.parentElement.querySelector('[data-m-user]').value=''});
}

/* ---------- Acciones ---------- */
async function prjRun(kind,p){
  try{
    const msg=PRJ_ACTIONS&&PRJ_ACTIONS[kind]?await PRJ_ACTIONS[kind](p):demoPRJ(kind,p);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg)+(PRJ.live?'':' (demo)'),kind==='cerrar'?'info':'ok');
    return true;
  }catch(e){toast(esc(e.message),'warn');return false}
}
function demoPRJ(kind,p){
  const resumen=x=>{const n=r=>(x.miembros.find(m=>m.rol===r)||{}).nombre||null;
    x.miembros=x.miembros.map(m=>({...m,nombre:m.nombre||(PRJ.usuarios.find(u=>String(u.idUsuario)===String(m.idUsuario))||{}).nombre||m.idUsuario}));
    return Object.assign(x,{productOwner:n('Product Owner'),scrumMaster:n('Scrum Master'),cantidadMiembros:x.miembros.length})};
  if(kind==='crear'){const n=Math.max(0,...PRJ.proyectos.map(x=>+String(x.codigo).replace(/\D/g,'')||0))+1,cod='PRJ-'+String(n).padStart(3,'0');
    if(PRJ.proyectos.some(x=>x.nombre.toLowerCase()===p.datos.nombre.toLowerCase()))throw new Error('Ya existe un proyecto con ese nombre.');
    PRJ.proyectos.unshift(resumen({idProyecto:Date.now(),codigo:cod,...p.datos,miembros:p.datos.miembros.map(m=>({...m})),historias:0,historiasTerminadas:0,sprintActivo:null,miRol:null}));
    return `Proyecto ${cod} "${p.datos.nombre}" creado.`}
  const x=PRJ.proyectos.find(y=>y.idProyecto===+p.id);
  if(kind==='editar'){Object.assign(x,p.datos,{miembros:p.datos.miembros.map(m=>({...m,nombre:null}))});resumen(x);return `Proyecto ${x.codigo} actualizado.`}
  if(kind==='cerrar'){if(x.sprintActivo)throw new Error(`${x.codigo} tiene un Sprint en curso; ciérralo antes de cerrar el proyecto.`);x.estado='Cerrado';return `Proyecto ${x.codigo} cerrado. Queda en solo lectura con todo su historial.`}
  if(kind==='reabrir'){x.estado='Activo';return `Proyecto ${x.codigo} reabierto.`}
}
async function prjClick(kind,id,el){
  if(kind==='nuevo')return formProyecto(null);
  const p=PRJ.proyectos.find(y=>String(y.idProyecto)===String(id));
  if(kind==='editar')return formProyecto(p);
  if(kind==='cerrar'&&!await askConfirm('Cerrar proyecto',`“${esc(p.nombre)}” quedará en solo lectura. Se conserva todo su historial y se puede reabrir después.`,'Cerrar proyecto'))return;
  const prev=el?.innerHTML;if(el){el.disabled=true;el.innerHTML='<span class="spinner"></span>'}
  const ok=await prjRun(kind,{id});
  if(!ok&&el&&el.isConnected){el.disabled=false;el.innerHTML=prev}
}
{const root=document.getElementById('root');
 root.addEventListener('click',e=>{if(cur!=='hu03')return;
   const b=e.target.closest('button[data-prj]');if(b){if(b.disabled)return;e.preventDefault();e.stopPropagation();prjClick(b.dataset.prj,b.dataset.id,b);return}
   const t=e.target.closest('[data-prj-tab]');if(t){prjTab=t.dataset.prjTab;window._quiet=true;render();window._quiet=false}});
 root.addEventListener('keydown',e=>{if(cur!=='hu03'||(e.key!=='Enter'&&e.key!==' '))return;const t=e.target.closest&&e.target.closest('[data-prj-tab]');if(t){e.preventDefault();t.click()}});
}

/* ===== HU-04 · Product Backlog =====
   La pantalla se dibuja desde BL:
   - modo demo: datos de ejemplo y las acciones cambian solo la memoria;
   - con API: js/pages/backlog.page.js llena BL y define BL_ACTIONS. */
const PUEDE_PO=/product owner|admin|superusuario|\bpo\b/i.test(String(SESSION.rol||'')); // registra, prioriza y aprueba
const aBadge={'Aprobada':'ok','Pendiente':'mut','En revisión':'info','Requiere ajustes':'warn'};
const FIB=[1,2,3,5,8,13];
const partesHist=t=>{const m=String(t).match(/^Como ([^,]+),\s*quiero (.+?)\s+para (.+?)\.?$/i);return m?{comoRol:m[1],quiero:m[2],paraBeneficio:m[3]}:{comoRol:'usuario',quiero:String(t),paraBeneficio:'—'}};
function demoBacklog(){
  const extra=[['PM-12','Como estudiante, quiero recibir recordatorios de fechas de matrícula para no olvidarlas.','Baja',null,'En refinamiento']];
  const hs=[...STORIES,...extra].map((s,i)=>{const p=partesHist(s[1]);
    const aprob=s[0]==='PM-12'?'Requiere ajustes':s[4]==='Nueva'?'Pendiente':'Aprobada';
    const crit=s[4]==='Nueva'?[]:[`Cumple el flujo principal: ${p.quiero}.`,'Muestra mensajes de error claros al usuario.','Funciona en escritorio y en móvil.'];
    return {idHistoria:s[0],codigo:s[0],...p,descripcion:null,prioridad:s[2],estimacion:s[3],estado:s[4],ordenBacklog:i+1,esCritica:i<2,
      aprobacion:aprob,observacionesAjuste:aprob==='Requiere ajustes'?'Falta estimar la historia y precisar cuántos días antes se envía el recordatorio.':null,
      aprobadoPor:aprob==='Aprobada'?'Ana Solano':null,aprobadoEn:aprob==='Aprobada'?'2026-10-01T10:00:00':null,
      nombreSprint:s[4]==='En Sprint'?'Sprint 3':null,
      criterios:crit.map((d,j)=>{const term=s[4]==='Terminada',ped=s[0]==='PM-02';
        const cum=term||(ped&&j<2),val=term||(ped&&j===0);
        return {idCriterio:`${s[0]}-${j+1}`,descripcion:d,aprobado:aprob==='Aprobada',cumplido:cum,evidenciaUrl:cum?'https://drive.google.com/evidencia-'+s[0].toLowerCase()+'-'+(j+1):null,validadoPor:val?'Ana Solano':null,validadoEn:val?'2026-10-12T15:30:00':null}})}});
  const pr={idProyecto:1,codigo:'PRJ-001',nombre:'Portal de Matrícula CUC',estado:'Activo'};
  return {live:false,proyectos:[pr,{idProyecto:2,codigo:'PRJ-002',nombre:'App de Biblioteca',estado:'Activo'}],proyecto:pr,historias:hs,sel:'PM-02'};
}
let BL=IS_DEMO?demoBacklog():{live:true,loading:true,proyectos:[],proyecto:null,historias:[]};
let BL_ACTIONS=null;
const blFiltro={q:'',estado:''};
const ordenados=()=>[...BL.historias].sort((a,b)=>a.ordenBacklog-b.ordenBacklog);
const selHist=()=>BL.historias.find(h=>String(h.idHistoria)===String(BL.sel))||ordenados()[0]||null;
const editableHist=h=>!['En Sprint','Terminada'].includes(h.estado);
const textoHist=h=>`Como ${h.comoRol}, quiero ${h.quiero}, para ${h.paraBeneficio}`;
const cap=t=>{t=String(t||'');return t?t[0].toUpperCase()+t.slice(1):''};

function blEmpty(view){const [ic,ti,tx]=BL.loading?['⏳','Cargando…','']
  :BL.error?['⚠','No se pudo cargar el Product Backlog',safe(BL.error)]
  :['📁','No hay proyectos activos','Crea un proyecto (HU-03) para registrar su Product Backlog.'];
  return shell(view,'hu04','Product Backlog',`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}

function critHTML(h,c){
  let estado,acts='';
  if(c.cumplido&&c.validadoPor)estado=pill('✓ Validado','ok');
  else if(c.cumplido)estado=pill('Cumplido · por validar','info');
  else estado=pill('Pendiente','mut');
  if(h.estado==='En Sprint'&&!c.cumplido)acts+=`<button class="btn sm" data-api data-bl="cumplido" data-id="${safe(c.idCriterio)}">Marcar cumplido</button>`;
  if(PUEDE_PO&&c.cumplido&&!c.validadoPor&&h.estado==='En Sprint')acts+=`<button class="btn sm pri" data-api data-bl="validar" data-id="${safe(c.idCriterio)}">Validar</button><button class="btn sm dan" data-api data-bl="rechazar" data-id="${safe(c.idCriterio)}">Rechazar</button>`;
  return `<div class="bl-crit"><div class="bl-crit-top"><span>${safe(c.descripcion)}</span>${estado}</div>
   ${c.evidenciaUrl?`<a class="hint" href="${safe(c.evidenciaUrl)}" target="_blank" rel="noopener">🔗 Ver evidencia</a>`:''}
   ${c.validadoPor?`<span class="hint">Validado por ${safe(c.validadoPor)} el ${fdh(c.validadoEn)}</span>`:''}
   ${acts?`<div class="bl-crit-acts">${acts}</div>`:''}</div>`}

function detalleHist(h){
  if(!h)return `<div class="card"><p class="hint" style="margin:0">Selecciona una historia para ver su detalle.</p></div>`;
  const total=h.criterios.length,validados=h.criterios.filter(c=>c.cumplido&&c.validadoPor).length;
  const acts=[];
  if(PUEDE_PO){
    if(editableHist(h))acts.push(`<button class="btn sm" data-api data-bl="editar" data-id="${safe(h.idHistoria)}">Editar</button>`);
    if(editableHist(h)&&h.aprobacion!=='Aprobada')acts.push(`<button class="btn sm pri" data-api data-bl="aprobar" data-id="${safe(h.idHistoria)}">Aprobar</button>`);
    if(editableHist(h))acts.push(`<button class="btn sm" data-api data-bl="ajustes" data-id="${safe(h.idHistoria)}">Pedir ajustes</button>`);
    if(h.estado==='En Sprint')acts.push(`<button class="btn sm pri" data-api data-bl="aceptar" data-id="${safe(h.idHistoria)}"${validados<total||!total?` disabled title="Faltan criterios por validar (${validados} de ${total})"`:''}>Aceptar historia</button>`);
    if(editableHist(h)&&!h.nombreSprint)acts.push(`<button class="btn sm dan" data-api data-bl="desactivar" data-id="${safe(h.idHistoria)}">Quitar del backlog</button>`);
  }
  return `<div class="card" id="blDetalle">
  <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><span class="mono muted">${safe(h.codigo)}${h.esCritica?' · ruta crítica':''}</span><div class="row" style="gap:6px">${pill(safe(h.estado),sBadge[h.estado]||'mut')}${pill(safe(h.aprobacion),aBadge[h.aprobacion]||'mut')}</div></div>
  <h3 style="margin-top:8px">${safe(cap(h.quiero))}</h3>
  <p style="margin:0 0 10px"><b>Como</b> ${safe(h.comoRol)}, <b>quiero</b> ${safe(h.quiero)}, <b>para</b> ${safe(h.paraBeneficio)}.</p>
  ${h.descripcion?`<p class="muted" style="margin:0 0 10px">${safe(h.descripcion)}</p>`:''}
  ${h.aprobacion==='Requiere ajustes'&&h.observacionesAjuste?`<div class="alert warn" style="margin-bottom:10px">! <span><b>Ajustes pedidos:</b> ${safe(h.observacionesAjuste)}</span></div>`:''}
  <div class="grid g3" style="margin-bottom:12px"><div><div class="hint">Estimación</div><b>${h.estimacion?h.estimacion+' puntos':'Sin estimar'}</b></div><div><div class="hint">Prioridad</div><b>${safe(h.prioridad)}</b></div><div><div class="hint">Sprint</div><b>${safe(h.nombreSprint||'—')}</b></div></div>
  <div class="row" style="justify-content:space-between"><span class="hint" style="font-weight:700">Criterios de aceptación</span>${h.estado==='En Sprint'||h.estado==='Terminada'?`<span class="hint">${validados} de ${total} validados</span>`:''}</div>
  <div>${total?h.criterios.map(c=>critHTML(h,c)).join(''):'<p class="hint" style="margin:6px 0">Sin criterios de aceptación.</p>'}</div>
  ${h.aprobadoPor?`<p class="hint" style="margin:10px 0 0">Aprobada por ${safe(h.aprobadoPor)} el ${fdh(h.aprobadoEn)}</p>`:''}
  ${acts.length?`<div class="bl-acts">${acts.join('')}</div>`:''}
  ${h.estado==='En Sprint'?'<p class="hint" style="margin:10px 0 0">El integrante marca cada criterio como cumplido con su evidencia; el Product Owner o el Administrador lo valida y al final acepta la historia.</p>':''}</div>`}

function backlogScreen(view){
  if(!BL.proyecto)return blEmpty(view);
  const hs=ordenados(),pts=hs.reduce((t,h)=>t+(h.estimacion||0),0),pend=hs.filter(h=>h.aprobacion!=='Aprobada'&&editableHist(h)).length;
  const estados=[...new Set(hs.map(h=>h.estado))];
  const visible=h=>(!blFiltro.estado||h.estado===blFiltro.estado)&&(!blFiltro.q||(h.codigo+' '+textoHist(h)).toLowerCase().includes(blFiltro.q.toLowerCase()));
  const nVis=hs.filter(visible).length;
  const rows=hs.map((h,i)=>`<tr class="bl-row${String(h.idHistoria)===String(selHist()?.idHistoria)?' sel':''}" tabindex="0" data-bl-sel="${safe(h.idHistoria)}" data-estado="${safe(h.estado)}" data-texto="${safe((h.codigo+' '+textoHist(h)).toLowerCase())}"${visible(h)?'':' style="display:none"'}>
    ${PUEDE_PO?`<td class="bl-move-cell"><div class="bl-move"><button class="btn sm" data-api data-bl="subir" data-id="${safe(h.idHistoria)}" aria-label="Subir ${safe(h.codigo)}" title="Subir prioridad"${i===0?' disabled':''}>↑</button><button class="btn sm" data-api data-bl="bajar" data-id="${safe(h.idHistoria)}" aria-label="Bajar ${safe(h.codigo)}" title="Bajar prioridad"${i===hs.length-1?' disabled':''}>↓</button></div></td>`:''}<td class="prio">${i+1}</td><td class="mono">${safe(h.codigo)}</td><td style="min-width:150px">${safe(cap(h.quiero))}${h.esCritica?' <span title="Ruta crítica">★</span>':''}</td>
    <td>${pill(safe(h.prioridad),prio[h.prioridad]||'mut')}</td><td class="num mono">${h.estimacion??'—'}</td><td>${pill(safe(h.estado),sBadge[h.estado]||'mut')}</td><td>${pill(safe(h.aprobacion),aBadge[h.aprobacion]||'mut')}</td>
    </tr>`).join('');
  const proySel=BL.proyectos.length>1?`<select class="in" data-bl-proy aria-label="Proyecto">${BL.proyectos.map(p=>`<option value="${p.idProyecto}"${p.idProyecto===BL.proyecto.idProyecto?' selected':''}>${safe(p.nombre)}</option>`).join('')}</select>`:'';
  return shell(view,'hu04',`${safe(BL.proyecto.nombre)} / <b>Product Backlog</b>`,`
  <div class="ph"><div><h1>Product Backlog</h1><p>${PUEDE_PO?'Usa ↑ ↓ para cambiar el orden de prioridad. ':'Vista de consulta: el orden lo define el Product Owner. '}${hs.length} historias · ${pts} puntos${PUEDE_PO&&pend?` · ${pend} por aprobar`:''}</p></div>
   <div class="row">${proySel}${PUEDE_PO?'<button class="btn pri" data-api data-bl="nueva">+ Nueva historia</button>':''}</div></div>
  <div class="bl-filtros"><select class="in" data-bl-filtro="estado" aria-label="Filtrar por estado"><option value="">Todos los estados</option>${estados.map(e=>`<option${blFiltro.estado===e?' selected':''}>${safe(e)}</option>`).join('')}</select>
   <input class="in" data-bl-filtro="q" style="min-width:220px" placeholder="Buscar historia" aria-label="Buscar historia" value="${safe(blFiltro.q)}"></div>
  <div class="grid g21 bl-grid"><div class="tw"><table><thead><tr>${PUEDE_PO?'<th><span class="sr-only">Mover</span></th>':''}<th>#</th><th>ID</th><th>Historia</th><th>Prioridad</th><th class="num">Pts</th><th>Estado</th><th>Aprobación</th></tr></thead><tbody>
   ${rows||`<tr><td colspan="${PUEDE_PO?8:7}"><p class="hint" style="margin:6px 0">Todavía no hay historias en este proyecto.</p></td></tr>`}</tbody></table>
   <p class="hint" id="blSinRes" style="display:${hs.length&&!nVis?'block':'none'};padding:10px">Ninguna historia coincide con la búsqueda.</p></div>
  ${detalleHist(selHist())}</div>`)}

S.hu04={t:'Product Backlog',hu:'Como Product Owner, quiero registrar y priorizar historias de usuario para mantener el Product Backlog.',resp:'Estudiante 1',
c:()=>backlogScreen('c'),a:()=>backlogScreen('a'),
nc:'El equipo consulta el backlog ordenado por prioridad, filtra y busca, abre el detalle de una historia y marca los criterios que terminó con su evidencia.',
na:'El PO registra historias con el formato “Como / quiero / para”, prioridad, estimación y criterios; las reordena, las aprueba o pide ajustes, valida los criterios cumplidos y acepta la historia terminada.',
crit:['La historia exige rol, funcionalidad y beneficio.','Debe tener al menos un criterio de aceptación.','La estimación usa la escala Fibonacci (1, 2, 3, 5, 8, 13).','Solo las historias aprobadas pueden entrar a un Sprint.']};

/* ---------- Formularios (modal) ---------- */
function blModal(title,body,ok,submit,sm){const m=document.getElementById('fmodal');
  m.innerHTML=`<div class="fm-bg" data-x></div><form class="fm-card${sm?' sm':''}" novalidate><header><b>${title}</b><button type="button" class="fm-x" data-x aria-label="Cerrar">✕</button></header><div class="fm-body">${body}</div><footer><button type="button" class="btn" data-x>Cancelar</button><button type="submit" class="btn pri">${ok}</button></footer></form>`;
  m.classList.add('open');document.body.classList.add('fm-lock');
  m.querySelectorAll('[data-x]').forEach(x=>x.onclick=closeForm);
  setTimeout(()=>m.querySelector('input,textarea,select')?.focus(),60);
  const form=m.querySelector('form');
  form.onsubmit=async e=>{e.preventDefault();
    const errs=submit.validate(form)||{};
    form.querySelectorAll('.hint.err').forEach(h=>{h.hidden=true;h.style.display='none'});form.querySelectorAll('.in.err').forEach(i=>i.classList.remove('err'));
    const keys=Object.keys(errs);
    if(keys.length){keys.forEach(k=>{const h=form.querySelector(`[data-err="${k}"]`),i=form.querySelector(`[data-k="${k}"]`);if(h){h.textContent=errs[k];h.hidden=false;h.style.display='block'}if(i)i.classList.add('err')});
      const c=form.closest('.fm-card')||form;c.classList.remove('shake');void c.offsetWidth;c.classList.add('shake');form.querySelector(`[data-k="${keys[0]}"]`)?.focus();return}
    const btn=form.querySelector('button[type=submit]'),prev=btn.innerHTML;btn.disabled=true;btn.innerHTML='<span class="spinner"></span> Guardando…';
    const ok2=await submit.save(form);
    if(ok2)closeForm();else{btn.disabled=false;btn.innerHTML=prev}};
}
const fld=(k,label,input,req)=>`<div class="f" data-f="${k}"><label for="bl_${k}">${label}${req?' <span class="req">*</span>':''}</label>${input}<span class="hint err" data-err="${k}" hidden></span></div>`;
function critRow(v){return `<div class="row"><input class="in" data-crit value="${safe(v||'')}" placeholder="Ej.: El PDF incluye cursos, grupos y horario." aria-label="Criterio de aceptación"><button type="button" class="btn sm" data-crit-x aria-label="Quitar criterio">✕</button></div>`}
function formHistoria(h){
  const v=h||{comoRol:'',quiero:'',paraBeneficio:'',descripcion:'',prioridad:'Media',estimacion:null,esCritica:false,criterios:[]};
  const crits=(v.criterios.length?v.criterios.map(c=>c.descripcion):['']);
  const body=`
   ${fld('comoRol','Como (rol)',`<input id="bl_comoRol" data-k="comoRol" class="in" maxlength="80" value="${safe(v.comoRol)}" placeholder="estudiante">`,1).replace('class="f"','class="f half"')}
   ${fld('prioridad','Prioridad',`<select id="bl_prioridad" data-k="prioridad" class="in">${['Alta','Media','Baja'].map(p=>`<option${p===v.prioridad?' selected':''}>${p}</option>`).join('')}</select>`,1).replace('class="f"','class="f half"')}
   ${fld('quiero','Quiero (funcionalidad)',`<input id="bl_quiero" data-k="quiero" class="in" maxlength="250" value="${safe(v.quiero)}" placeholder="descargar mi horario en PDF">`,1)}
   ${fld('paraBeneficio','Para (beneficio)',`<input id="bl_paraBeneficio" data-k="paraBeneficio" class="in" maxlength="250" value="${safe(v.paraBeneficio)}" placeholder="tenerlo a mano sin conexión">`,1)}
   ${fld('estimacion','Estimación (puntos)',`<select id="bl_estimacion" data-k="estimacion" class="in"><option value="">Sin estimar</option>${FIB.map(n=>`<option${n===v.estimacion?' selected':''}>${n}</option>`).join('')}</select>`).replace('class="f"','class="f half"')}
   <div class="f half" style="justify-content:flex-end"><label class="chk" style="margin-top:24px"><input type="checkbox" data-k="esCritica"${v.esCritica?' checked':''}> Ruta crítica</label></div>
   ${fld('descripcion','Notas (opcional)',`<textarea id="bl_descripcion" data-k="descripcion" class="in" placeholder="Detalles o aclaraciones para el equipo">${safe(v.descripcion||'')}</textarea>`)}
   <div class="f"><label>Criterios de aceptación <span class="req">*</span></label><div class="bl-crit-list" id="blCrits">${crits.map(critRow).join('')}</div>
    <button type="button" class="btn sm" id="blAddCrit" style="align-self:flex-start;margin-top:6px">+ Agregar criterio</button><span class="hint err" data-err="criterios" hidden></span></div>
   ${h&&h.aprobacion==='Aprobada'?'<p class="hint">Esta historia ya está aprobada: si la editas, vuelve a quedar pendiente de aprobación.</p>':''}
   <p class="hint"><span class="req">*</span> Campos obligatorios · Formato: Como [rol], quiero [funcionalidad], para [beneficio].</p>`;
  blModal(h?`Editar ${safe(h.codigo)}`:'Nueva historia de usuario',body,h?'Guardar cambios':'Guardar historia',{
    validate:f=>{const e={},g=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      if(!g('comoRol'))e.comoRol='Indica el rol (Como…).';
      if(!g('quiero'))e.quiero='Indica la funcionalidad (quiero…).';
      if(!g('paraBeneficio'))e.paraBeneficio='Indica el beneficio para completar el formato de la historia.';
      if(![...f.querySelectorAll('[data-crit]')].some(i=>i.value.trim()))e.criterios='Agrega al menos un criterio de aceptación.';
      return e},
    save:f=>{const g=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      const datos={comoRol:g('comoRol'),quiero:g('quiero'),paraBeneficio:g('paraBeneficio'),descripcion:g('descripcion')||null,prioridad:g('prioridad'),
        estimacion:g('estimacion')?+g('estimacion'):null,esCritica:f.querySelector('[data-k="esCritica"]').checked,
        criterios:[...f.querySelectorAll('[data-crit]')].map(i=>i.value.trim()).filter(Boolean)};
      return blRun(h?'editar':'crear',h?{id:h.idHistoria,datos}:{datos})}});
  const list=document.getElementById('blCrits');
  document.getElementById('blAddCrit').onclick=()=>{list.insertAdjacentHTML('beforeend',critRow(''));list.lastElementChild.querySelector('input').focus()};
  list.addEventListener('click',e=>{const x=e.target.closest('[data-crit-x]');if(!x)return;if(list.children.length>1)x.parentElement.remove();else x.parentElement.querySelector('input').value=''});
}
function formTexto(title,label,ok,ph,req,kind,payload,isUrl){
  const input=isUrl?`<input type="url" id="bl_t" data-k="t" class="in" maxlength="500" placeholder="${ph}">`
                   :`<textarea id="bl_t" data-k="t" class="in" placeholder="${ph}"></textarea>`;
  blModal(title,fld('t',label,input,req),ok,{
    validate:f=>{const t=f.querySelector('[data-k="t"]').value.trim(),e={};
      if(req&&!t)e.t='Este campo es obligatorio.';
      else if(isUrl&&t&&!/^https?:\/\/\S+$/i.test(t))e.t='Escribe un enlace válido que empiece con http:// o https://';
      return e},
    save:f=>blRun(kind,{...payload,texto:f.querySelector('[data-k="t"]').value.trim()})},true);
}

/* ---------- Acciones ---------- */
function blFind(id){return BL.historias.find(h=>String(h.idHistoria)===String(id))}
function blFindCrit(id){for(const h of BL.historias){const c=h.criterios.find(x=>String(x.idCriterio)===String(id));if(c)return [h,c]}return [null,null]}
// Ejecuta una acción (API o demo); devuelve true si salió bien
async function blRun(kind,p){
  try{
    const msg=BL_ACTIONS&&BL_ACTIONS[kind]?await BL_ACTIONS[kind](p):demoBL(kind,p);
    window._irASeleccion=['crear','subir','bajar'].includes(kind);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg)+(BL.live?'':' (demo)'),['desactivar','rechazar','ajustes'].includes(kind)?'info':'ok');
    return true;
  }catch(e){toast(esc(e.message),'warn');return false}
}
function demoBL(kind,p){
  const err=m=>{throw new Error(m)};
  if(kind==='proyecto'){if(+p.id!==1){BL={...BL,proyecto:BL.proyectos.find(x=>x.idProyecto===+p.id),historias:[],sel:null}}else{BL=demoBacklog()}return null}
  if(kind==='crear'){const n=Math.max(0,...BL.historias.map(h=>+String(h.codigo).replace(/\D/g,'')||0))+1,cod='PM-'+String(n).padStart(2,'0');
    BL.historias.push({idHistoria:cod,codigo:cod,...p.datos,estado:'Nueva',ordenBacklog:Math.max(0,...BL.historias.map(h=>h.ordenBacklog))+1,aprobacion:'Pendiente',observacionesAjuste:null,aprobadoPor:null,aprobadoEn:null,nombreSprint:null,
      criterios:p.datos.criterios.map((d,j)=>({idCriterio:cod+'-'+(j+1),descripcion:d,aprobado:false,cumplido:false,evidenciaUrl:null,validadoPor:null,validadoEn:null}))});
    BL.sel=cod;return `${cod} agregada al Product Backlog.`}
  const h=p.id!==undefined?blFind(p.id):null;
  if(kind==='editar'){if(!editableHist(h))err(`${h.codigo} está "${h.estado}" y ya no se puede editar.`);const era=h.aprobacion;
    Object.assign(h,p.datos,{criterios:p.datos.criterios.map((d,j)=>({idCriterio:h.codigo+'-e'+Date.now()+j,descripcion:d,aprobado:false,cumplido:false,evidenciaUrl:null,validadoPor:null,validadoEn:null}))});
    if(era==='Aprobada'){h.aprobacion='Pendiente';h.aprobadoPor=null;h.aprobadoEn=null;if(!['Nueva','En refinamiento'].includes(h.estado))h.estado='En refinamiento'}
    else if(era==='Requiere ajustes')h.aprobacion='En revisión';
    return era==='Aprobada'?`${h.codigo} actualizada. Como cambió su definición, debe aprobarse de nuevo.`:`${h.codigo} actualizada.`}
  if(kind==='desactivar'){BL.historias=BL.historias.filter(x=>x!==h);BL.sel=null;return `${h.codigo} se quitó del Product Backlog.`}
  if(kind==='subir'||kind==='bajar'){const o=ordenados(),i=o.indexOf(h),j=i+(kind==='subir'?-1:1);if(j<0||j>=o.length)err('No se puede mover más.');
    [o[i].ordenBacklog,o[j].ordenBacklog]=[o[j].ordenBacklog,o[i].ordenBacklog];return `${h.codigo} ahora está en la posición ${j+1}.`}
  if(kind==='aprobar'){if(!h.estimacion)err(`${h.codigo} no tiene estimación; estímala antes de aprobarla.`);if(!h.criterios.length)err(`${h.codigo} no tiene criterios de aceptación.`);
    Object.assign(h,{aprobacion:'Aprobada',aprobadoPor:SESSION.nombre,aprobadoEn:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString(),observacionesAjuste:null});
    if(['Nueva','En refinamiento'].includes(h.estado))h.estado='Lista';h.criterios.forEach(c=>c.aprobado=true);return `${h.codigo} aprobada. Ya puede incluirse en un Sprint.`}
  if(kind==='ajustes'){Object.assign(h,{aprobacion:'Requiere ajustes',observacionesAjuste:p.texto,aprobadoPor:null,aprobadoEn:null,estado:h.estado==='Nueva'?'Nueva':'En refinamiento'});h.criterios.forEach(c=>c.aprobado=false);return `${h.codigo} devuelta con observaciones para ajustar.`}
  if(kind==='aceptar'){const t=h.criterios.length,v=h.criterios.filter(c=>c.cumplido&&c.validadoPor).length;if(!t||v<t)err(`${h.codigo}: faltan criterios por validar (${v} de ${t}).`);h.estado='Terminada';return `${h.codigo} aceptada y marcada como Terminada.`}
  const [hc,c]=blFindCrit(p.idCriterio);
  if(kind==='cumplido'){Object.assign(c,{cumplido:true,evidenciaUrl:p.texto,validadoPor:null,validadoEn:null});return `Criterio de ${hc.codigo} marcado como cumplido. Falta que el PO lo valide.`}
  if(kind==='validar'){Object.assign(c,{validadoPor:SESSION.nombre,validadoEn:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString()});return `Criterio de ${hc.codigo} validado.`}
  if(kind==='rechazar'){Object.assign(c,{cumplido:false,validadoPor:null,validadoEn:null});return `Evidencia rechazada: el criterio de ${hc.codigo} vuelve a pendiente.`}
}
async function blClick(kind,id,el){
  if(kind==='nueva')return formHistoria(null);
  if(kind==='editar')return formHistoria(blFind(id));
  if(kind==='ajustes')return formTexto(`Pedir ajustes · ${esc(blFind(id).codigo)}`,'¿Qué debe ajustarse?','Devolver con observaciones','Ej.: falta precisar el beneficio o los criterios.',true,'ajustes',{id});
  if(kind==='cumplido'){const [h]=blFindCrit(id);return formTexto(`Criterio cumplido · ${esc(h.codigo)}`,'Enlace a la evidencia (captura, video o documento)','Marcar cumplido','https://drive.google.com/…',true,'cumplido',{idCriterio:id},true)}
  if(kind==='rechazar'){const [h]=blFindCrit(id);return formTexto(`Rechazar evidencia · ${esc(h.codigo)}`,'Motivo (opcional)','Rechazar evidencia','Ej.: la captura no muestra el mensaje de error.',false,'rechazar',{idCriterio:id})}
  if(kind==='desactivar'){const h=blFind(id);if(!await askConfirm('Quitar del backlog',`Se quitará ${esc(h.codigo)} del Product Backlog. Queda guardada en la base, pero ya no se mostrará.`,'Quitar del backlog'))return}
  if(kind==='aprobar'){const h=blFind(id);if(!await askConfirm('Aprobar historia',`${esc(h.codigo)} y sus ${h.criterios.length} criterios quedarán aprobados y la historia podrá entrar a un Sprint.`,'Aprobar'))return}
  if(kind==='aceptar'){const h=blFind(id);if(!await askConfirm('Aceptar historia',`${esc(h.codigo)} pasará a “Terminada”. Todos sus criterios están validados.`,'Aceptar historia'))return}
  const prev=el?.innerHTML;if(el){el.disabled=true;el.innerHTML='<span class="spinner"></span>'}
  const payload=kind==='validar'?{idCriterio:id}:{id};
  const ok=await blRun(kind,payload);
  if(!ok&&el&&el.isConnected){el.disabled=false;el.innerHTML=prev}
}
function blAplicarFiltro(){const root=document.getElementById('root');let vis=0;
  root.querySelectorAll('tr.bl-row').forEach(tr=>{const ok=(!blFiltro.estado||tr.dataset.estado===blFiltro.estado)&&(!blFiltro.q||tr.dataset.texto.includes(blFiltro.q.toLowerCase()));tr.style.display=ok?'':'none';if(ok)vis++});
  const n=document.getElementById('blSinRes');if(n)n.style.display=vis||!root.querySelector('tr.bl-row')?'none':'block';
  paginar(true)}
{const root=document.getElementById('root');
 root.addEventListener('click',e=>{if(cur!=='hu04')return;
   const b=e.target.closest('button[data-bl]');if(b){if(b.disabled)return;e.preventDefault();e.stopPropagation();blClick(b.dataset.bl,b.dataset.id,b);return}
   const tr=e.target.closest('tr[data-bl-sel]');if(tr){BL.sel=tr.dataset.blSel;window._quiet=true;render();window._quiet=false;blAplicarFiltro();
     if(matchMedia('(max-width:900px)').matches)document.getElementById('blDetalle')?.scrollIntoView({behavior:'smooth',block:'start'})}});
 root.addEventListener('keydown',e=>{if(cur!=='hu04'||(e.key!=='Enter'&&e.key!==' '))return;const tr=e.target.closest&&e.target.closest('tr[data-bl-sel]');if(tr&&e.target===tr){e.preventDefault();tr.click()}});
 root.addEventListener('input',e=>{if(cur!=='hu04')return;const f=e.target.closest('[data-bl-filtro]');if(!f)return;blFiltro[f.dataset.blFiltro]=f.value;blAplicarFiltro()});
 root.addEventListener('change',e=>{if(cur!=='hu04')return;const f=e.target.closest('[data-bl-filtro]');if(f){blFiltro[f.dataset.blFiltro]=f.value;blAplicarFiltro();return}
   const p=e.target.closest('[data-bl-proy]');if(p){blFiltro.q='';blFiltro.estado='';blRun('proyecto',{id:p.value})}});
}

S.hu05={t:'Gestión de Sprints',hu:'Como Scrum Master, quiero crear Sprints para organizar iteraciones de trabajo.',resp:'Estudiante 2',
c:()=>shell('c','hu05','Portal de Matrícula CUC / <b>Sprint actual</b>',`
 <div class="ph"><div><h1>Sprint 3 · Matrícula en línea</h1><p>05/10/2026 – 16/10/2026 · 10 días hábiles</p></div>${pill('En curso','info')}</div>
 <div class="card" style="background:var(--accent-soft);border-color:transparent"><div class="hint" style="color:var(--accent);font-weight:700">OBJETIVO DEL SPRINT</div><div style="font-size:17px;font-weight:700;margin-top:4px">Que un estudiante pueda matricular cursos en línea y recibir su comprobante.</div></div>
 <div class="grid g4">${[['8','Días transcurridos de 10'],['24 / 26','Puntos comprometidos / capacidad'],['5','Historias del Sprint'],['10','Tareas']].map(k=>`<div class="card kpi"><div class="v">${k[0]}</div><div class="l">${k[1]}</div></div>`).join('')}</div>
 <div class="card"><h3>Línea de tiempo de Sprints</h3><div class="list">${[['Sprint 1','Base del proyecto','01/09 – 12/09','Cerrado','ok'],['Sprint 2','Catálogo y modelo de datos','15/09 – 26/09','Cerrado','ok'],['Sprint 3','Matrícula en línea','05/10 – 16/10','En curso','info'],['Sprint 4','Pagos y reportes','19/10 – 30/10','Planificado','mut']].map(s=>`<div><b style="width:72px">${s[0]}</b><span style="flex:1">${s[1]}</span><span class="mono muted">${s[2]}</span>${pill(s[3],s[4])}</div>`).join('')}</div></div>`),
a:()=>shell('a','hu05','Portal de Matrícula CUC / <b>Sprints</b>',`
 <div class="ph"><div><h1>Sprints</h1><p>Crear y administrar las iteraciones del proyecto.</p></div><button class="btn pri">+ Nuevo Sprint</button></div>
 <div class="grid g2"><div class="tw"><table><thead><tr><th>Sprint</th><th>Fechas</th><th class="num">Capacidad</th><th>Estado</th><th></th></tr></thead><tbody>
 ${[['Sprint 1','01/09 – 12/09','24 pts','Cerrado','ok'],['Sprint 2','15/09 – 26/09','24 pts','Cerrado','ok'],['Sprint 3','05/10 – 16/10','26 pts','En curso','info'],['Sprint 4','19/10 – 30/10','26 pts','Planificado','mut']].map(s=>`<tr><td><b>${s[0]}</b></td><td class="mono">${s[1]}</td><td class="num mono">${s[2]}</td><td>${pill(s[3],s[4])}</td><td><button class="btn sm">${s[3]==='En curso'?'Cerrar Sprint':'Editar'}</button></td></tr>`).join('')}</tbody></table></div>
 <div class="card"><h3>Nuevo Sprint</h3><div class="fg">
  <div class="f"><label for="s1">Nombre</label><input id="s1" class="in" value="Sprint 4"></div>
  <div class="f"><label for="s2">Objetivo</label><textarea id="s2" class="in">Que el estudiante pueda pagar la matrícula en línea y la coordinación consulte reportes de cupos.</textarea></div>
  <div class="grid g2"><div class="f"><label for="s3">Fecha de inicio</label><input id="s3" class="in" value="19/10/2026"></div><div class="f"><label for="s4">Fecha de fin</label><input id="s4" class="in err" value="16/10/2026"><span class="hint err">La fecha de fin debe ser posterior al inicio.</span></div></div>
  <div class="grid g2"><div class="f"><label for="s5">Capacidad (puntos)</label><input id="s5" class="in" value="26"></div><div class="f"><label for="s6">Estado</label><select id="s6" class="in"><option>Planificado</option></select></div></div>
  <div class="alert info">ⓘ <span>Solo puede haber un Sprint “En curso” por proyecto.</span></div>
  <div class="row" style="justify-content:flex-end"><button class="btn">Cancelar</button><button class="btn pri">Crear Sprint</button></div></div></div></div>`),
nc:'El equipo ve el Sprint en curso: objetivo destacado, fechas, capacidad, número de historias y tareas, y la línea de tiempo de Sprints del proyecto.',
na:'El Scrum Master crea y edita Sprints con nombre, objetivo, fechas, capacidad y estado, y cierra el Sprint en curso. Se muestra la validación de fechas.',
crit:['Objetivo, fecha de inicio y fecha de fin son obligatorios.','La fecha de fin es posterior a la de inicio.','Solo un Sprint en curso por proyecto.','Al cerrar, las historias no terminadas vuelven al backlog.']};

/* ===== HU-06 · Sprint Backlog =====
   La pantalla se dibuja desde PLAN:
   - modo demo: datos de ejemplo (demoPlan), las acciones cambian solo la memoria;
   - con API: js/pages/sprint-planning.page.js llena PLAN y define PLAN_ACTIONS. */
const DEMO_EXTRA=[['PM-10','Como estudiante, quiero recuperar mi contraseña por correo para no depender de soporte.','Media',3,'Lista'],['PM-11','Como coordinador, quiero ver estadísticas de matrícula por carrera para planificar la oferta.','Baja',8,'Lista']];
const DEMO_SPRINTS=[
 {idSprint:4,nombre:'Sprint 4',nombreProyecto:'Portal de Matrícula CUC',objetivo:'Habilitar el pago en línea y la administración de periodos.',fechaInicio:'2026-10-19',fechaFin:'2026-10-30',capacidad:26,estado:'Planificado',compromisoConfirmado:false,fechaCompromiso:null,codigos:['PM-07','PM-04','PM-09']},
 {idSprint:3,nombre:'Sprint 3',nombreProyecto:'Portal de Matrícula CUC',objetivo:'Que el estudiante pueda matricular en línea y recibir su comprobante.',fechaInicio:'2026-10-05',fechaFin:'2026-10-16',capacidad:26,estado:'En curso',compromisoConfirmado:true,fechaCompromiso:'2026-10-05T09:40:00',codigos:['PM-01','PM-02','PM-05','PM-03','PM-06']}];
const motivoHist=h=>!h.prioridad?'Sin prioridad':!h.estimacion?'Sin estimación':!h.cantidadCriterios?'Sin criterios':h.estado!=='Lista'?'Estado: '+h.estado:null;
function demoPlan(id){
  const sp=DEMO_SPRINTS.find(s=>s.idSprint===id)||DEMO_SPRINTS[0];
  const enActivo=new Set(DEMO_SPRINTS.filter(s=>s.estado!=='Cerrado').flatMap(s=>s.codigos));
  const all=[...STORIES,...DEMO_EXTRA].map(s=>({idHistoria:s[0],codigo:s[0],descripcion:s[1],prioridad:s[2],estimacion:s[3],
    estado:s[4]==='Terminada'?'Terminada':enActivo.has(s[0])?'En Sprint':s[4]==='En Sprint'?'Lista':s[4],cantidadCriterios:s[4]==='Nueva'?0:3}));
  const seleccionadas=sp.codigos.map(c=>all.find(h=>h.codigo===c)).filter(Boolean).map(h=>({...h,seleccionable:true,motivo:null}));
  const disponibles=all.filter(h=>h.estado!=='Terminada'&&!enActivo.has(h.codigo)).map(h=>{const m=motivoHist(h);return {...h,seleccionable:!m,motivo:m}})
    .sort((a,b)=>(a.seleccionable===b.seleccionable?0:a.seleccionable?-1:1));
  const resumen=s=>{const pts=s.codigos.reduce((t,c)=>t+((all.find(h=>h.codigo===c)||{}).estimacion||0),0);return {...s,puntosComprometidos:pts,cantidadHistorias:s.codigos.length}};
  return {live:false,sprints:DEMO_SPRINTS.map(resumen),sprint:resumen(sp),seleccionadas,disponibles};
}
let PLAN=IS_DEMO?demoPlan(ROLE_VIEW==='a'?4:3):{live:true,loading:true,sprints:[],sprint:null,seleccionadas:[],disponibles:[]};
let PLAN_ACTIONS=null;
const sumPts=l=>l.reduce((t,h)=>t+(h.estimacion||0),0);
// Se puede planificar un Sprint que todavía no inició ni se cerró (igual que en los SP)
const sinIniciar=sp=>!['En curso','Cerrado'].includes(sp.estado);
// Fechas de la API ("2026-10-19T00:00:00-06:00") -> "19/10/2026"; fdh agrega la hora
const fd=iso=>{const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}/${m[2]}/${m[1]}`:'—'};
const fdh=iso=>{const m=String(iso||'').match(/T(\d{2}):(\d{2})/);return fd(iso)+(m?` ${m[1]}:${m[2]}`:'')};
// "Como estudiante, quiero pagar la matrícula en línea para..." -> "Pagar la matrícula en línea"
const tituloHist=d=>{const t=String(d||'').replace(/^Como [^,]+,\s*quiero\s+/i,'').replace(/,?\s+para\s+.*$/i,'');return t?t[0].toUpperCase()+t.slice(1):''};
function sprintSelect(){const P=PLAN;if(P.sprints.length<2)return '';
  return `<select class="in" data-plan="sprint" aria-label="Sprint" style="width:auto">${P.sprints.map(s=>`<option value="${s.idSprint}"${s.idSprint===P.sprint?.idSprint?' selected':''}>${safe(s.nombre)} · ${safe(s.estado)}${s.compromisoConfirmado?' ✓':''}</option>`).join('')}</select>`}
function planEmpty(view,crumb){const P=PLAN;
  const [ic,ti,tx]=P.loading?['⏳','Cargando…','']
    :P.error?['⚠','No se pudo cargar la planificación',safe(P.error)]
    :['🗓','Todavía no hay Sprints','Crea un Sprint en la pantalla Sprints (HU-05) para poder seleccionar sus historias.'];
  return shell(view,'hu06',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}
function capacidadCard(sp,pts){const pct=Math.min(100,Math.round(pts/sp.capacidad*100)),sobra=sp.capacidad-pts;
  return `<div class="card"><div class="row" style="justify-content:space-between;gap:10px"><b>Objetivo del Sprint</b><span class="mono muted">${fd(sp.fechaInicio)} → ${fd(sp.fechaFin)}</span></div>
  <p style="margin:6px 0 14px">${safe(sp.objetivo)||'<span class="muted">Sin objetivo registrado</span>'}</p>
  <div class="row" style="justify-content:space-between"><b>Capacidad del Sprint</b><span class="mono"><b>${pts}</b> / ${sp.capacidad} pts</span></div>
  <div class="bar" style="height:12px;margin-top:8px"><span style="width:${pct}%"></span></div>
  <p class="hint" style="margin:6px 0 0">${sobra>0?`Quedan ${sobra} puntos disponibles.`:'Capacidad completa.'}</p></div>`}

S.hu06={t:'Sprint Backlog',hu:'Como equipo, quiero seleccionar historias para el Sprint para definir el compromiso de la iteración.',resp:'Estudiante 1',
c:()=>{const P=PLAN,sp=P.sprint;if(!sp)return planEmpty('c','Mi espacio / <b>Compromiso del Sprint</b>');
 const pts=sumPts(P.seleccionadas);
 const cards=P.seleccionadas.map(s=>{
   let foot;
   if(!P.live){const ts=TASKS.filter(t=>t[2]===s.codigo),d=ts.filter(t=>t[5]==='Finalizado').length;
     foot=`<div class="row" style="justify-content:space-between"><span class="hint">${d} de ${ts.length} tareas finalizadas</span><div class="avs">${[...new Set(ts.map(t=>t[3]))].map(i=>av(i,avc[i])).join('')}</div></div><div class="bar"><span style="width:${ts.length?d/ts.length*100:0}%"></span></div>`}
   else foot=`<span class="hint">${s.cantidadCriterios} criterio${s.cantidadCriterios===1?'':'s'} de aceptación · prioridad ${safe(s.prioridad||'—')}</span>`;
   return `<div class="card" data-buscable style="display:flex;flex-direction:column;gap:8px"><div class="row" style="justify-content:space-between"><span class="mono muted">${safe(s.codigo)} · ${s.estimacion??'—'} pts</span>${pill(safe(s.estado),sBadge[s.estado]||'mut')}</div><div style="font-weight:600">${safe(s.descripcion)}</div>${foot}</div>`}).join('');
 return shell('c','hu06',`${safe(sp.nombre)} / <b>Compromiso del Sprint</b>`,`
 <div class="ph"><div><h1>Compromiso del ${safe(sp.nombre)}</h1><p>Historias que el equipo se comprometió a terminar en esta iteración.</p></div><div class="row">${sprintSelect()}${pill(`${pts} de ${sp.capacidad} puntos`,'acc')}</div></div>
 ${sp.compromisoConfirmado?`<div class="alert info">ⓘ <span>Compromiso confirmado el ${fdh(sp.fechaCompromiso)}. Una historia se da por concluida solo cuando todas sus tareas están finalizadas, sus criterios de aceptación tienen evidencia y cumple la Definition of Done.</span></div>`
   :`<div class="alert warn">! <span>El Scrum Master todavía no ha confirmado el compromiso de este Sprint; las historias pueden cambiar.</span></div>`}
 ${capacidadCard(sp,pts)}
 <div class="grid g2">${cards||'<div class="card"><p class="hint" style="margin:0">Este Sprint todavía no tiene historias seleccionadas.</p></div>'}</div>`)},
a:()=>{const P=PLAN,sp=P.sprint;if(!sp)return planEmpty('a','Gestión / <b>Planificación</b>');
 const pts=sumPts(P.seleccionadas),editable=sinIniciar(sp)&&!sp.compromisoConfirmado;
 const disp=P.disponibles.map(h=>{let act='';
   if(editable){
     if(!h.seleccionable)act=`<span title="No cumple la definición de Lista">${pill(safe(h.motivo||'No está lista'),'warn')}</span>`;
     else if(pts+(h.estimacion||0)>sp.capacidad)act=`<button class="btn sm" data-api disabled title="Quedaría en ${pts+(h.estimacion||0)} de ${sp.capacidad} puntos">Supera capacidad</button>`;
     else act=`<button class="btn sm" data-api data-plan="add" data-id="${safe(h.idHistoria)}">Agregar →</button>`}
   return `<div data-buscable><span class="mono muted">${safe(h.codigo)}</span><span style="flex:1" title="${safe(h.descripcion)}">${safe(tituloHist(h.descripcion))}</span><span class="mono">${h.estimacion??'—'} pts</span>${act}</div>`}).join('');
 const sel=P.seleccionadas.map(h=>`<div data-buscable><span class="mono muted">${safe(h.codigo)}</span><span style="flex:1" title="${safe(h.descripcion)}">${safe(tituloHist(h.descripcion))}</span><span class="mono">${h.estimacion??'—'} pts</span>${editable?`<button class="btn sm" data-api data-plan="remove" data-id="${safe(h.idHistoria)}" aria-label="Quitar ${safe(h.codigo)} del Sprint" title="Regresar al Product Backlog">✕</button>`:''}</div>`).join('');
 const estado=sp.compromisoConfirmado?`Compromiso confirmado el ${fdh(sp.fechaCompromiso)}. El Sprint Backlog ya no se puede modificar.`
   :!sinIniciar(sp)?`El Sprint está “${safe(sp.estado)}”: solo se planifican Sprints que todavía no han iniciado.`
   :'Selecciona historias “Listas” del backlog hasta completar la capacidad.';
 return shell('a','hu06',`${safe(sp.nombre)} / <b>Planificación</b>`,`
 <div class="ph"><div><h1>Sprint Planning · ${safe(sp.nombre)}</h1><p>${estado}</p></div><div class="row">${sprintSelect()}${editable?`<button class="btn pri" data-api data-plan="confirm"${P.seleccionadas.length?'':' disabled title="Agrega al menos una historia"'}>Confirmar compromiso</button>`:pill(sp.compromisoConfirmado?'✓ Compromiso confirmado':safe(sp.estado),'ok')}</div></div>
 ${capacidadCard(sp,pts)}
 <div class="grid g2"><div class="card"><h3>Product Backlog · disponibles</h3><div class="list">${disp||'<p class="hint" style="margin:0">No hay historias disponibles en el backlog de este proyecto.</p>'}</div><p class="hint" style="margin-top:10px">Solo entran historias “Listas”: priorizadas, estimadas y con criterios de aceptación.</p></div>
 <div class="card"><h3>Sprint Backlog · seleccionadas (${P.seleccionadas.length})</h3><div class="list">${sel||'<p class="hint" style="margin:0">Todavía no hay historias seleccionadas.</p>'}</div></div></div>`)},
nc:'El equipo ve las historias comprometidas en el Sprint, sus puntos, avance por tareas y responsables, frente a la capacidad del Sprint.',
na:'En la planificación, el Scrum Master y el equipo pasan historias del Product Backlog al Sprint Backlog. La barra de capacidad se actualiza y se bloquean las historias que no están listas.',
crit:['Solo historias priorizadas, estimadas y con criterios pueden entrar.','La suma de puntos no debe superar la capacidad.','Una historia solo puede estar en un Sprint activo a la vez.','El compromiso queda registrado con usuario y fecha.']};

/* Acciones de la planificación (botones con data-plan) */
function askConfirm(title,text,ok){return new Promise(res=>{const m=document.getElementById('fmodal');
  m.innerHTML=`<div class="fm-bg" data-x></div><div class="fm-card sm"><header><b>${title}</b><button type="button" class="fm-x" data-x aria-label="Cerrar">✕</button></header><div class="fm-body"><p style="margin:0">${text}</p></div><footer><button class="btn" data-x>Cancelar</button><button class="btn pri" id="fmOk">${ok}</button></footer></div>`;
  m.classList.add('open');document.body.classList.add('fm-lock');
  m.querySelectorAll('[data-x]').forEach(x=>x.onclick=()=>{closeForm();res(false)});
  m.querySelector('#fmOk').onclick=()=>{closeForm();res(true)};setTimeout(()=>m.querySelector('#fmOk').focus(),60)})}
function demoAction(kind,arg){const sp=DEMO_SPRINTS.find(s=>s.idSprint===PLAN.sprint.idSprint);
  if(kind==='sprint'){PLAN=demoPlan(+arg);return null}
  if(kind==='add'){sp.codigos.push(arg);PLAN=demoPlan(sp.idSprint);return `${arg} agregada al ${sp.nombre} · ${PLAN.sprint.puntosComprometidos} de ${sp.capacidad} pts`}
  if(kind==='remove'){sp.codigos=sp.codigos.filter(c=>c!==arg);PLAN=demoPlan(sp.idSprint);return `${arg} regresó al Product Backlog`}
  if(kind==='confirm'){sp.compromisoConfirmado=true;{const n=new Date();sp.fechaCompromiso=new Date(n-n.getTimezoneOffset()*6e4).toISOString()}PLAN=demoPlan(sp.idSprint);return `Compromiso del ${sp.nombre} confirmado: ${sp.codigos.length} historias, ${PLAN.sprint.puntosComprometidos} de ${sp.capacidad} puntos`}}
async function planAction(kind,arg,el){
  const P=PLAN,sp=P.sprint;if(!sp&&kind!=='sprint')return;
  // Validaciones en el cliente (la API vuelve a validar todo)
  if(kind==='add'){const h=P.disponibles.find(x=>String(x.idHistoria)===String(arg));if(!h)return;
    if(!h.seleccionable)return toast(h.motivo||'La historia no está lista','warn');
    const total=sumPts(P.seleccionadas)+(h.estimacion||0);if(total>sp.capacidad)return toast(`Supera la capacidad del Sprint: quedaría en ${total} de ${sp.capacidad} puntos`,'warn')}
  if(kind==='confirm'){if(!P.seleccionadas.length)return toast('Agrega al menos una historia antes de confirmar','warn');
    const ok=await askConfirm('Confirmar compromiso',`Se comprometerán ${P.seleccionadas.length} historias (${sumPts(P.seleccionadas)} de ${sp.capacidad} puntos) en el ${esc(sp.nombre)}. Después de confirmar ya no se podrá modificar el Sprint Backlog.`,'Confirmar compromiso');
    if(!ok)return}
  const prev=el&&el.tagName==='BUTTON'?el.innerHTML:null;
  if(el){el.disabled=true;if(prev!==null)el.innerHTML='<span class="spinner"></span>'}
  try{
    const msg=PLAN_ACTIONS&&PLAN_ACTIONS[kind]?await PLAN_ACTIONS[kind](arg):demoAction(kind,arg);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg)+(PLAN.live?'':' (demo)'),kind==='remove'?'info':'ok');
  }catch(e){
    toast(esc(e.message),'warn');
    if(el&&el.isConnected){el.disabled=false;if(prev!==null)el.innerHTML=prev}
  }
}
document.getElementById('root').addEventListener('click',e=>{const b=e.target.closest('button[data-plan]');if(!b||b.disabled||cur!=='hu06')return;e.preventDefault();planAction(b.dataset.plan,b.dataset.id,b)});
document.getElementById('root').addEventListener('change',e=>{const s=e.target.closest('select[data-plan="sprint"]');if(!s||cur!=='hu06')return;planAction('sprint',s.value,s)});

S.hu07={t:'Gestión de tareas',hu:'Como integrante, quiero crear y actualizar tareas para reflejar mi trabajo.',resp:'Estudiante 2',
c:()=>shell('c','hu07','Sprint 3 / <b>Mis tareas</b>',`
 <div class="ph"><div><h1>Mis tareas</h1><p>4 tareas asignadas a ti en el Sprint 3 · 14 h estimadas</p></div><button class="btn pri">+ Nueva tarea</button></div>
 <div class="tw"><table><thead><tr><th>ID</th><th>Tarea</th><th>Historia</th><th class="num">Estim.</th><th class="num">Restante</th><th class="num">Real</th><th>Entrega</th><th>Estado</th></tr></thead><tbody>
 ${TK().filter(t=>t[3]==='LV').map((t,i)=>`<tr><td class="mono">${t[0]}</td><td><b>${t[1]}</b></td><td class="mono">${t[2]}</td><td class="num mono">${t[4]} h</td><td class="num mono">${t[5]==='Finalizado'?0:t[5]==='En progreso'?3:t[5]==='En revisión'?1:t[4]} h</td><td class="num mono">${t[6]} h</td><td class="mono">${t[7]}<div class="hint ${dueSt(t)[1]==='bad'?'late':''}">${dueSt(t)[0]}</div></td><td><select class="in" style="width:auto;padding:4px 8px" aria-label="Estado"><option>${t[5]}</option></select></td></tr>`).join('')}
 </tbody></table></div>
 <div class="card"><h3>Actualizar avance · T-32 Endpoint para registrar matrícula</h3><div class="grid g4"><div class="f"><label for="t1">Estado</label><select id="t1" class="in"><option>En progreso</option></select></div><div class="f"><label for="t2">Horas restantes</label><input id="t2" class="in" value="3"></div><div class="f"><label for="t2b">Horas reales acumuladas</label><input id="t2b" class="in" value="4"></div><div class="f"><label for="t3">Evidencia (enlace a commit)</label><input id="t3" class="in" value="github.com/equipo/kadencia/commit/9f2c1e"></div></div>
 <div class="f" style="margin-top:12px"><label for="t4">Comentario</label><textarea id="t4" class="in">Validación de cupo lista; falta manejar el choque con otro grupo del mismo curso.</textarea></div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri">Guardar avance</button></div></div>${noticeCard(false)}`),
a:()=>shell('a','hu07','Sprint 3 / <b>Tareas</b>',`
 <div class="ph"><div><h1>Tareas del Sprint 3</h1><p>10 tareas · 43 h estimadas · derivadas de 5 historias</p></div><div class="row"><select class="in" style="width:auto" aria-label="Responsable"><option>Todos los responsables</option></select><button class="btn pri">+ Nueva tarea</button></div></div>
 <div class="tw"><table><thead><tr><th>ID</th><th>Tarea</th><th>Historia</th><th>Responsable</th><th class="num">Estim.</th><th class="num">Real</th><th>Entrega</th><th>Aviso</th><th>Estado</th><th></th></tr></thead><tbody>
 ${TK().map(t=>`<tr><td class="mono">${t[0]}</td><td>${t[1]}</td><td class="mono">${t[2]}</td><td>${av(t[3],avc[t[3]])}</td><td class="num mono">${t[4]} h</td><td class="num mono">${t[6]} h</td><td class="mono">${t[7]}</td><td>${pill(dueSt(t)[0],dueSt(t)[1])}</td><td>${pill(t[5],st[t[5]])}</td><td><div class="row" style="flex-wrap:nowrap"><button class="btn sm">Editar</button><button class="btn sm dan">Eliminar</button></div></td></tr>`).join('')}
 </tbody></table></div>
 ${noticeCard(true)}${histCard()}
 <div class="modal-back"><div class="modal" role="dialog" aria-label="Nueva tarea"><header><b>Nueva tarea</b><span class="muted">✕</span></header><div class="bd fg">
  <div class="f"><label for="nt1">Historia de usuario</label><select id="nt1" class="in"><option>PM-03 · Recibir comprobante por correo</option></select><span class="hint">Solo se listan historias incluidas en el Sprint 3.</span></div>
  <div class="f"><label for="nt2">Título de la tarea</label><input id="nt2" class="in" value="Configurar envío SMTP del comprobante"></div>
  <div class="grid g3"><div class="f"><label for="nt3">Responsable</label><select id="nt3" class="in"><option>Luis Vargas</option></select></div><div class="f"><label for="nt4">Estimación (h)</label><input id="nt4" class="in" value="2"></div><div class="f"><label for="nt5">Estado</label><select id="nt5" class="in"><option>Pendiente</option></select></div></div>
  <div class="grid g2"><div class="f"><label for="nt6">Fecha y hora de entrega</label><input id="nt6" class="in" value="15/10/2026 17:00"></div><div class="f"><label for="nt7">Preaviso por correo</label><select id="nt7" class="in"><option>24 horas antes</option></select></div></div>
 </div><footer><button class="btn">Cancelar</button><button class="btn pri">Crear tarea</button></footer></div></div>`),
nc:'El integrante ve sus tareas del Sprint, actualiza estado y horas restantes, y registra un comentario y la evidencia del avance (enlace a commit).',
na:'El Scrum Master gestiona el CRUD de tareas del Sprint: las vincula a una historia del Sprint, asigna responsable, estima en horas y cambia el estado.',
crit:['Toda tarea pertenece a una historia incluida en el Sprint.','Responsable y estimación son obligatorios.','Las horas restantes no pueden ser negativas.','Cada cambio de estado guarda el usuario y la fecha.']};

/* =====================================================================
   HU-05 · Gestión de Sprints y HU-07 · Gestión de tareas (con la API)
   - En modo demo se conservan las pantallas de ejemplo de arriba (d5 / d7).
   - Con API: sprints.page.js y tareas.page.js llenan SPR / TAR y definen
     SPR_ACTIONS / TAR_ACTIONS; aquí solo se dibuja y se validan los formularios.
   ===================================================================== */
const PUEDE_SM=/scrum|admin|superusuario/i.test(String(SESSION.rol||'')); // crea y administra Sprints; gestiona todas las tareas
const hoyISO=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const sprBadge={'Planificado':'mut','En curso':'info','Cerrado':'ok'};
const num=v=>Number(String(v).replace(',','.'));

/* ---------- HU-05 · Sprints ---------- */
let SPR={live:true,loading:true,proyectos:[],idProyecto:null,sprints:[]};
let SPR_ACTIONS=null;
function sprProyecto(){return SPR.proyectos.find(p=>p.idProyecto===SPR.idProyecto)}
function sprSelect(){if(SPR.proyectos.length<2)return '';
  return `<select class="in" data-spr-proy aria-label="Proyecto" style="width:auto">${SPR.proyectos.map(p=>`<option value="${p.idProyecto}"${p.idProyecto===SPR.idProyecto?' selected':''}>${safe(p.codigo)} · ${safe(p.nombre)}</option>`).join('')}</select>`}
function sprEmpty(view,crumb){
  const [ic,ti,tx]=SPR.loading?['⏳','Cargando…','']
    :SPR.error?['⚠','No se pudieron cargar los Sprints',safe(SPR.error)]
    :['🗓','Todavía no hay proyectos','Crea un proyecto en la pantalla Proyectos (HU-03) para poder crear Sprints.'];
  return shell(view,'hu05',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}
const sprPct=(a,b)=>b>0?Math.min(100,Math.round(a/b*100)):0;
function sprActual(){const l=SPR.sprints;return l.find(s=>s.estado==='En curso')||[...l].filter(s=>s.estado==='Planificado').sort((a,b)=>a.fechaInicio.localeCompare(b.fechaInicio))[0]||null}
function sprC(){
  if(!SPR.idProyecto)return sprEmpty('c','Mi espacio / <b>Sprint actual</b>');
  const sp=sprActual(),pr=sprProyecto();
  const kpis=s=>[[`${s.diasTranscurridos} de ${s.diasTotales}`,'Días del Sprint'],[`${s.puntosComprometidos} / ${s.capacidad}`,'Puntos comprometidos'],[`${s.historiasTerminadas} de ${s.cantidadHistorias}`,'Historias terminadas'],[`${s.cantidadTareas}`,`Tareas · ${s.horasEstimadas} h`]]
    .map(k=>`<div class="card kpi"><div class="l">${k[1]}</div><div class="v">${k[0]}</div></div>`).join('');
  const hist=SPR.sprints.map(s=>`<tr><td><b>${safe(s.nombre)}</b></td><td class="mono" style="white-space:nowrap">${fd(s.fechaInicio)} → ${fd(s.fechaFin)}</td><td>${pill(safe(s.estado),sprBadge[s.estado]||'mut')}</td><td class="num mono">${s.puntosComprometidos} / ${s.capacidad} pts</td></tr>`).join('');
  return shell('c','hu05',`${safe(pr?.nombre||'')} / <b>Sprint actual</b>`,`
  <div class="ph"><div><h1>${sp?safe(sp.nombre):'Sprint actual'}</h1><p>${sp?(sp.estado==='En curso'?'Sprint en curso del equipo.':'Próximo Sprint: todavía no ha iniciado.'):'No hay un Sprint en curso ni planificado en este proyecto.'}</p></div><div class="row">${sprSelect()}${sp?pill(safe(sp.estado),sprBadge[sp.estado]||'mut'):''}</div></div>
  ${sp?`<div class="card"><div class="row" style="justify-content:space-between;gap:10px"><b>Objetivo del Sprint</b><span class="mono muted">${fd(sp.fechaInicio)} → ${fd(sp.fechaFin)}</span></div><p style="margin:6px 0 12px">${safe(sp.objetivo)}</p>
   <div class="bar" style="height:10px"><span style="width:${sprPct(sp.diasTranscurridos,sp.diasTotales)}%"></span></div></div>
   <div class="grid g4" style="margin:12px 0">${kpis(sp)}</div>`
  :`<div class="card"><p class="hint" style="margin:0">Cuando el Scrum Master cree un Sprint lo verás aquí.</p></div>`}
  ${hist?`<h3 style="margin:18px 0 8px">Sprints del proyecto</h3><div class="tw"><table><thead><tr><th>Sprint</th><th>Fechas</th><th>Estado</th><th class="num">Compromiso</th></tr></thead><tbody>${hist}</tbody></table></div>`:''}`)}
function sprA(){
  if(!SPR.idProyecto)return sprEmpty('a','Gestión / <b>Sprints</b>');
  const pr=sprProyecto(),cerrado=pr&&pr.estado==='Cerrado';
  const rows=SPR.sprints.map(s=>{const acts=[];
    if(PUEDE_SM&&s.estado!=='Cerrado')acts.push(`<button class="btn sm" data-api data-spr="editar" data-id="${s.idSprint}">Editar</button>`);
    if(PUEDE_SM&&s.estado==='Planificado')acts.push(`<button class="btn sm pri" data-api data-spr="iniciar" data-id="${s.idSprint}">Iniciar</button>`);
    if(PUEDE_SM&&s.estado==='En curso')acts.push(`<button class="btn sm dan" data-api data-spr="cerrar" data-id="${s.idSprint}">Cerrar Sprint</button>`);
    acts.push(`<a class="btn sm" href="sprint-planning.html?sprint=${s.idSprint}">Planificar</a>`);
    return `<tr><td><b>${safe(s.nombre)}</b><div class="hint" style="margin:2px 0 0;max-width:34ch">${safe(s.objetivo)}</div></td>
     <td class="mono" style="white-space:nowrap">${fd(s.fechaInicio)}<br>${fd(s.fechaFin)}</td>
     <td>${pill(safe(s.estado),sprBadge[s.estado]||'mut')}${s.estado==='Planificado'&&s.compromisoConfirmado?'<div class="hint" style="margin:4px 0 0">Compromiso confirmado ✓</div>':''}</td>
     <td class="num mono">${s.puntosComprometidos} / ${s.capacidad} pts<div class="bar" style="margin-top:4px"><span style="width:${sprPct(s.puntosComprometidos,s.capacidad)}%"></span></div></td>
     <td class="num mono">${s.historiasTerminadas} / ${s.cantidadHistorias}</td><td class="num mono">${s.cantidadTareas}</td>
     <td><div class="row" style="flex-wrap:nowrap">${acts.join('')}</div></td></tr>`}).join('');
  return shell('a','hu05',`${safe(pr?.nombre||'')} / <b>Sprints</b>`,`
  <div class="ph"><div><h1>Sprints</h1><p>${PUEDE_SM?'Crear Sprints, definir su objetivo y fechas, iniciarlos y cerrarlos.':'Consulta de Sprints. Los administra el Scrum Master.'} ${SPR.sprints.length} Sprint${SPR.sprints.length===1?'':'s'}.</p></div>
   <div class="row">${sprSelect()}${PUEDE_SM&&!cerrado?'<button class="btn pri" data-api data-spr="nuevo">+ Nuevo Sprint</button>':''}</div></div>
  <div class="tw"><table><thead><tr><th>Sprint</th><th>Fechas</th><th>Estado</th><th class="num">Compromiso</th><th class="num">Historias</th><th class="num">Tareas</th><th></th></tr></thead><tbody>
  ${rows||`<tr><td colspan="7"><p class="hint" style="margin:6px 0">Este proyecto todavía no tiene Sprints. ${PUEDE_SM?'Crea el primero con “+ Nuevo Sprint”.':''}</p></td></tr>`}</tbody></table></div>
  <div class="alert info">ⓘ <span>Reglas: el Sprint nace “Planificado”; solo puede haber uno “En curso” por proyecto y, para iniciarlo, el equipo debe confirmar el compromiso (Planificación). Al cerrarlo, las historias no terminadas regresan al Product Backlog.${cerrado?' Este proyecto está cerrado: no admite Sprints nuevos.':''}</span></div>`)}
function formSprint(s){
  const v=s||{nombre:'',objetivo:'',fechaInicio:hoyISO(),fechaFin:'',capacidad:''};
  const enCurso=s&&s.estado==='En curso';
  const body=`
   ${fld('nombre','Nombre',`<input id="bl_nombre" data-k="nombre" class="in" maxlength="80" value="${safe(v.nombre)}" placeholder="${s?'':'Si lo dejas vacío: Sprint '+(SPR.sprints.reduce((m,x)=>Math.max(m,x.numero),0)+1)}">`)}
   ${fld('objetivo','Objetivo del Sprint',`<textarea id="bl_objetivo" data-k="objetivo" class="in" placeholder="¿Qué quiere lograr el equipo en esta iteración?">${safe(v.objetivo)}</textarea>`,1)}
   ${fld('fechaInicio','Fecha de inicio',`<input id="bl_fechaInicio" data-k="fechaInicio" type="date" class="in" value="${safe(v.fechaInicio)}"${enCurso?' disabled':''}>`,1).replace('class="f"','class="f half"')}
   ${fld('fechaFin','Fecha de fin',`<input id="bl_fechaFin" data-k="fechaFin" type="date" class="in" value="${safe(v.fechaFin)}">`,1).replace('class="f"','class="f half"')}
   ${fld('capacidad','Capacidad (puntos)',`<input id="bl_capacidad" data-k="capacidad" type="number" min="1" max="999" class="in" value="${safe(v.capacidad)}" placeholder="Ej.: 20">`,1)}
   ${s&&s.puntosComprometidos?`<p class="hint">Ya hay ${s.puntosComprometidos} puntos comprometidos: la capacidad no puede ser menor.</p>`:''}
   <p class="hint"><span class="req">*</span> Campos obligatorios · La fecha de fin debe ser posterior a la de inicio.</p>`;
  blModal(s?`Editar ${safe(s.nombre)}`:'Nuevo Sprint',body,s?'Guardar cambios':'Crear Sprint',{
    validate:f=>{const e={},g=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      if(!g('objetivo'))e.objetivo='El objetivo del Sprint es obligatorio.';
      if(!g('fechaInicio'))e.fechaInicio='Indica la fecha de inicio.';
      if(!g('fechaFin'))e.fechaFin='Indica la fecha de fin.';
      else if(g('fechaInicio')&&g('fechaFin')<=g('fechaInicio'))e.fechaFin='Debe ser posterior a la fecha de inicio.';
      const c=num(g('capacidad'));if(!Number.isInteger(c)||c<=0)e.capacidad='Indica una capacidad entera mayor que 0.';
      else if(s&&c<s.puntosComprometidos)e.capacidad=`No puede ser menor que los ${s.puntosComprometidos} puntos comprometidos.`;
      return e},
    save:f=>{const g=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      const datos={nombre:g('nombre'),objetivo:g('objetivo'),fechaInicio:enCurso?s.fechaInicio:g('fechaInicio'),fechaFin:g('fechaFin'),capacidad:num(g('capacidad'))};
      return sprRun(s?'editar':'crear',s?{id:s.idSprint,datos}:{datos})}});
}
async function sprRun(kind,p){
  try{
    const msg=await SPR_ACTIONS[kind](p);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg),kind==='cerrar'?'info':'ok');
    return true;
  }catch(e){toast(esc(e.message),'warn');return false}
}
document.getElementById('root').addEventListener('click',async e=>{const b=e.target.closest('button[data-spr]');if(!b||b.disabled||cur!=='hu05'||!SPR_ACTIONS)return;e.preventDefault();
  const k=b.dataset.spr,s=SPR.sprints.find(x=>String(x.idSprint)===b.dataset.id);
  if(k==='nuevo')return formSprint(null);
  if(!s)return;
  if(k==='editar')return formSprint(s);
  if(k==='iniciar'){if(!await askConfirm('Iniciar Sprint',`El ${esc(s.nombre)} pasará a “En curso”. Debe tener el compromiso confirmado en la planificación y no puede haber otro Sprint en curso en el proyecto.`,'Iniciar Sprint'))return}
  if(k==='cerrar'){if(!await askConfirm('Cerrar Sprint',`Se cerrará el ${esc(s.nombre)}: ${s.historiasTerminadas} de ${s.cantidadHistorias} historias terminadas. Las historias no terminadas regresarán al Product Backlog y el Sprint quedará en solo lectura.`,'Cerrar Sprint'))return}
  b.disabled=true;const prev=b.innerHTML;b.innerHTML='<span class="spinner"></span>';
  if(!await sprRun(k,{id:s.idSprint})&&b.isConnected){b.disabled=false;b.innerHTML=prev}});
document.getElementById('root').addEventListener('change',async e=>{const s=e.target.closest('select[data-spr-proy]');if(!s||cur!=='hu05'||!SPR_ACTIONS)return;
  s.disabled=true;await sprRun('proyecto',{id:s.value});});

{const d5=S.hu05;
 S.hu05={...d5,c:()=>IS_DEMO?d5.c():sprC(),a:()=>IS_DEMO?d5.a():sprA(),
  crit:['Nombre, objetivo, fecha de inicio y fecha de fin son obligatorios.','La fecha de fin es posterior a la de inicio y la capacidad es mayor que 0.','Un Sprint nace “Planificado”; solo puede haber uno “En curso” por proyecto.','Al cerrar un Sprint, las historias no terminadas regresan al Product Backlog.']};}

/* ---------- HU-07 · Tareas ---------- */
let TAR={live:true,loading:true,sprints:[],idSprint:null,tareas:[],historias:[],responsables:[],historial:[]};
let TAR_ACTIONS=null,tarFiltro='';
const tarBadge={'Pendiente':'mut','En progreso':'info','En revisión':'warn','Finalizado':'ok'};
const tarSit={'A tiempo':'mut','Por vencer':'warn','Vencida':'bad','Entregada':'ok','Entregada tarde':'warn','Sin fecha':'mut'};
const horas=n=>{const x=Number(n);return (Number.isInteger(x)?x:x.toFixed(1))+' h'};
function tarSprint(){return TAR.sprints.find(s=>s.idSprint===TAR.idSprint)}
function tarSelect(){if(TAR.sprints.length<2)return '';
  return `<select class="in" data-tar-sprint aria-label="Sprint" style="width:auto">${TAR.sprints.map(s=>`<option value="${s.idSprint}"${s.idSprint===TAR.idSprint?' selected':''}>${safe(s.nombreProyecto)} · ${safe(s.nombre)} · ${safe(s.estado)}</option>`).join('')}</select>`}
function tarEmpty(view,crumb){
  const [ic,ti,tx]=TAR.loading?['⏳','Cargando…','']
    :TAR.error?['⚠','No se pudieron cargar las tareas',safe(TAR.error)]
    :['🧩','Todavía no hay Sprints','El Scrum Master debe crear un Sprint (HU-05) y planificarlo (HU-06) para poder crear tareas.'];
  return shell(view,'hu07',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}
function tarFila(t,gestor){const sp=tarSprint(),cerrado=sp&&sp.estado==='Cerrado',mia=String(t.idResponsable)===String(SESSION.id),acts=[];
  if(!cerrado&&(gestor||mia)){acts.push(`<button class="btn sm pri" data-api data-tar="avance" data-id="${t.idTarea}">Avance</button>`,`<button class="btn sm" data-api data-tar="editar" data-id="${t.idTarea}">Editar</button>`)}
  if(!cerrado&&gestor)acts.push(`<button class="btn sm dan" data-api data-tar="eliminar" data-id="${t.idTarea}">Eliminar</button>`);
  const pct=t.estado==='Finalizado'?100:sprPct(Math.max(0,t.estimacionHoras-t.horasRestantes),t.estimacionHoras);
  return `<tr><td class="mono">${safe(t.codigo)}</td><td><b>${safe(t.titulo)}</b>${t.bloqueada?' '+pill('Bloqueada','bad'):''}<div class="hint" style="margin:2px 0 0">${safe(t.codigoHistoria)}</div></td>
   <td>${t.responsable?`<div class="who-cell">${av(initials(t.responsable))}${safe(t.responsable)}</div>`:'—'}</td>
   <td>${pill(safe(t.estado),tarBadge[t.estado]||'mut')}<div class="bar" style="margin-top:6px"><span style="width:${pct}%"></span></div></td>
   <td class="num mono">${t.estimacionHoras} h</td><td class="num mono">${horas(t.horasReales)}</td><td class="num mono">${horas(t.horasRestantes)}</td>
   <td class="mono" style="white-space:nowrap">${t.fechaEntrega?fdh(t.fechaEntrega):'—'}<div style="margin-top:4px">${pill(safe(t.situacionEntrega),tarSit[t.situacionEntrega]||'mut')}</div></td>
   <td><div class="row" style="flex-wrap:nowrap">${acts.join('')}</div></td></tr>`}
function tarHistorial(){if(!TAR.historial.length)return '';
  return `<div class="card" style="margin-top:14px"><b>Historial de cambios</b><div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">${TAR.historial.map(h=>`<div class="row" style="gap:10px;align-items:baseline"><span class="mono muted" style="white-space:nowrap">${fdh(h.fecha)}</span><span><b>${safe(h.usuario)}</b> · ${safe(h.accion)} <span class="muted">${safe(h.detalle)}</span></span></div>`).join('')}</div></div>`}
function tarVista(view){
  const crumb=view==='c'?'Mi espacio / <b>Mis tareas</b>':'Gestión / <b>Tareas</b>';
  if(!TAR.idSprint)return tarEmpty(view,crumb);
  const sp=tarSprint(),gestor=PUEDE_SM&&view==='a',cerrado=sp.estado==='Cerrado';
  let lista=TAR.tareas;if(view==='a'&&tarFiltro)lista=lista.filter(t=>String(t.idResponsable)===tarFiltro);
  const fin=lista.filter(t=>t.estado==='Finalizado').length,pend=lista.reduce((a,t)=>a+Number(t.horasRestantes),0);
  const resp=view==='a'?`<select class="in" data-tar-resp aria-label="Responsable" style="width:auto"><option value="">Todos los responsables</option>${TAR.responsables.map(r=>`<option value="${r.idUsuario}"${String(r.idUsuario)===tarFiltro?' selected':''}>${safe(r.nombre)}</option>`).join('')}</select>`:'';
  const rows=lista.map(t=>tarFila(t,gestor)).join('');
  return shell(view,'hu07',`${safe(sp.nombreProyecto)} / <b>${view==='c'?'Mis tareas':'Tareas'}</b>`,`
  <div class="ph"><div><h1>${view==='c'?'Mis tareas':'Tareas del '+safe(sp.nombre)}</h1><p>${view==='c'?'Tus tareas del Sprint: actualiza tu avance para reflejar tu trabajo.':(PUEDE_SM?'CRUD de tareas, responsables, estimaciones y estados.':'Consulta de las tareas del Sprint.')}</p></div>
   <div class="row">${tarSelect()}${resp}${cerrado?pill('Sprint cerrado','ok'):(gestor||view==='c'?'<button class="btn pri" data-api data-tar="nueva">+ Nueva tarea</button>':'')}</div></div>
  <div class="grid g4" style="margin-bottom:12px">${[[`${lista.length}`,'Tareas'],[`${fin} de ${lista.length}`,'Finalizadas'],[horas(pend),'Horas restantes'],[horas(lista.reduce((a,t)=>a+t.estimacionHoras,0)),'Horas estimadas']].map(k=>`<div class="card kpi"><div class="l">${k[1]}</div><div class="v">${k[0]}</div></div>`).join('')}</div>
  <div class="tw"><table><thead><tr><th>Código</th><th>Tarea</th><th>Responsable</th><th>Estado</th><th class="num">Estim.</th><th class="num">Reales</th><th class="num">Restan</th><th>Entrega</th><th></th></tr></thead><tbody>
  ${rows||`<tr><td colspan="9"><p class="hint" style="margin:6px 0">${TAR.historias.length?'No hay tareas para mostrar. Crea la primera con “+ Nueva tarea”.':'Este Sprint todavía no tiene historias: selecciónalas en la Planificación (HU-06) y luego crea sus tareas.'}</p></td></tr>`}</tbody></table></div>
  <div class="alert info">ⓘ <span>Reglas: la tarea pertenece a una historia del Sprint; responsable y estimación (1 a 16 h) son obligatorios; las horas restantes no pueden ser negativas; con un impedimento sin resolver no se puede finalizar. Cada cambio guarda quién y cuándo.</span></div>
  ${tarHistorial()}`)}
function formTarea(t){
  const gestor=PUEDE_SM,yo=String(SESSION.id);
  const resp=TAR.responsables.filter(r=>gestor||String(r.idUsuario)===yo);
  const v=t||{idHistoria:'',titulo:'',idResponsable:gestor?'':yo,estimacionHoras:'',estado:'Pendiente',fechaEntrega:'',preavisoHoras:24};
  const opt=(val,txt,sel)=>`<option value="${safe(val)}"${String(val)===String(sel)?' selected':''}>${safe(txt)}</option>`;
  const body=`
   ${t?'':fld('idHistoria','Historia del Sprint',`<select id="bl_idHistoria" data-k="idHistoria" class="in"><option value="">Selecciona una historia…</option>${TAR.historias.map(h=>opt(h.idHistoria,h.codigo+' · '+h.descripcion.slice(0,70),v.idHistoria)).join('')}</select>`,1)}
   ${fld('titulo','Título de la tarea',`<input id="bl_titulo" data-k="titulo" class="in" maxlength="200" value="${safe(v.titulo)}" placeholder="Ej.: Crear la pantalla de login">`,1)}
   ${fld('idResponsable','Responsable',`<select id="bl_idResponsable" data-k="idResponsable" class="in"${!gestor?' disabled':''}><option value="">Selecciona una persona…</option>${resp.map(r=>opt(r.idUsuario,r.nombre,v.idResponsable)).join('')}</select>`,1).replace('class="f"','class="f half"')}
   ${fld('estimacionHoras','Estimación (horas)',`<input id="bl_estimacionHoras" data-k="estimacionHoras" type="number" min="1" max="16" class="in" value="${safe(v.estimacionHoras)}" placeholder="1 a 16">`,1).replace('class="f"','class="f half"')}
   ${t?'':fld('estado','Estado inicial',`<select id="bl_estado" data-k="estado" class="in">${['Pendiente','En progreso'].map(x=>opt(x,x,v.estado)).join('')}</select>`).replace('class="f"','class="f half"')}
   ${fld('fechaEntrega','Fecha y hora de entrega',`<input id="bl_fechaEntrega" data-k="fechaEntrega" type="datetime-local" class="in" value="${safe(v.fechaEntrega||'')}">`).replace('class="f"','class="f half"')}
   ${fld('preavisoHoras','Avisar antes de vencer',`<select id="bl_preavisoHoras" data-k="preavisoHoras" class="in">${[[0,'Sin aviso'],[2,'2 horas antes'],[12,'12 horas antes'],[24,'24 horas antes'],[48,'48 horas antes']].map(o=>opt(o[0],o[1],v.preavisoHoras)).join('')}</select>`).replace('class="f"','class="f half"')}
   ${!gestor?'<p class="hint">Como integrante del equipo, la tarea queda asignada a ti.</p>':''}
   <p class="hint"><span class="req">*</span> Campos obligatorios · Si la tarea es de más de 16 horas, divídela en tareas más pequeñas.</p>`;
  blModal(t?`Editar ${safe(t.codigo)}`:'Nueva tarea',body,t?'Guardar cambios':'Crear tarea',{
    validate:f=>{const e={},g=k=>f.querySelector(`[data-k="${k}"]`)?.value.trim()||'';
      if(!t&&!g('idHistoria'))e.idHistoria='Selecciona la historia del Sprint a la que pertenece.';
      if(!g('titulo'))e.titulo='El título de la tarea es obligatorio.';
      if(!gestor?false:!g('idResponsable'))e.idResponsable='Selecciona al responsable.';
      const h=num(g('estimacionHoras'));if(!Number.isInteger(h)||h<1||h>16)e.estimacionHoras='Debe ser un número entero entre 1 y 16 horas.';
      if(g('fechaEntrega')&&g('fechaEntrega').slice(0,10)<hoyISO()&&g('fechaEntrega')!==(t?.fechaEntrega||''))e.fechaEntrega='La fecha de entrega no puede estar en el pasado.';
      return e},
    save:f=>{const g=k=>f.querySelector(`[data-k="${k}"]`)?.value.trim()||'';
      const datos={titulo:g('titulo'),idResponsable:gestor?g('idResponsable'):yo,estimacionHoras:num(g('estimacionHoras')),fechaEntrega:g('fechaEntrega')||null,preavisoHoras:g('preavisoHoras')};
      if(!t){datos.idHistoria=g('idHistoria');datos.estado=g('estado')||'Pendiente'}
      return tarRun(t?'editar':'crear',t?{id:t.idTarea,datos}:{datos})}});
}
function formAvance(t){
  const body=`
   <p class="hint" style="margin:0 0 4px"><b>${safe(t.codigo)}</b> · ${safe(t.titulo)} · estimada en ${t.estimacionHoras} h</p>
   ${fld('estado','Estado',`<select id="bl_estado" data-k="estado" class="in">${['Pendiente','En progreso','En revisión','Finalizado'].map(x=>`<option${x===t.estado?' selected':''}>${x}</option>`).join('')}</select>`,1)}
   ${fld('horasRestantes','Horas restantes',`<input id="bl_horasRestantes" data-k="horasRestantes" type="number" min="0" step="0.5" class="in" value="${safe(t.horasRestantes)}">`,1).replace('class="f"','class="f half"')}
   ${fld('horasReales','Horas reales (acumuladas)',`<input id="bl_horasReales" data-k="horasReales" type="number" min="0" step="0.5" class="in" value="${safe(t.horasReales)}">`,1).replace('class="f"','class="f half"')}
   ${fld('evidenciaUrl','Evidencia (enlace al commit)',`<input id="bl_evidenciaUrl" data-k="evidenciaUrl" class="in" maxlength="300" placeholder="https://github.com/equipo/repo/commit/…">`)}
   ${fld('comentario','Comentario',`<textarea id="bl_comentario" data-k="comentario" class="in" maxlength="300" placeholder="¿Qué avanzaste o qué falta?"></textarea>`)}
   ${t.bloqueada?'<p class="hint">Esta tarea tiene un impedimento sin resolver: no se podrá finalizar.</p>':''}
   <p class="hint">Al finalizar, las horas restantes quedan en 0 y se guarda la fecha real de entrega.</p>`;
  blModal(`Actualizar avance · ${safe(t.codigo)}`,body,'Guardar avance',{
    validate:f=>{const e={},g=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      const r=num(g('horasRestantes')),a=num(g('horasReales'));
      if(g('horasRestantes')===''||!(r>=0))e.horasRestantes='No puede ser negativa.';
      if(g('horasReales')===''||!(a>=0))e.horasReales='No puede ser negativa.';
      else if(a<Number(t.horasReales))e.horasReales=`Son horas acumuladas: ya hay ${horas(t.horasReales)} registradas.`;
      if(g('evidenciaUrl')&&!/^https?:\/\//i.test(g('evidenciaUrl')))e.evidenciaUrl='Debe ser un enlace que empiece con http:// o https://';
      return e},
    save:f=>{const g=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      return tarRun('avance',{id:t.idTarea,datos:{estado:g('estado'),horasRestantes:num(g('horasRestantes')),horasReales:num(g('horasReales')),evidenciaUrl:g('evidenciaUrl')||null,comentario:g('comentario')||null}})}});
}
async function tarRun(kind,p){
  try{
    const msg=await TAR_ACTIONS[kind](p);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg),kind==='eliminar'?'info':'ok');
    return true;
  }catch(e){toast(esc(e.message),'warn');return false}
}
document.getElementById('root').addEventListener('click',async e=>{const b=e.target.closest('button[data-tar]');if(!b||b.disabled||cur!=='hu07'||!TAR_ACTIONS)return;e.preventDefault();
  const k=b.dataset.tar,t=TAR.tareas.find(x=>String(x.idTarea)===b.dataset.id);
  if(k==='nueva')return formTarea(null);
  if(!t)return;
  if(k==='editar')return formTarea(t);
  if(k==='avance')return formAvance(t);
  if(k==='eliminar'){if(!await askConfirm('Eliminar tarea',`Se eliminará ${esc(t.codigo)} · ${esc(t.titulo)}. Solo se puede si no tiene horas registradas ni impedimentos.`,'Eliminar'))return;
    b.disabled=true;const prev=b.innerHTML;b.innerHTML='<span class="spinner"></span>';
    if(!await tarRun('eliminar',{id:t.idTarea})&&b.isConnected){b.disabled=false;b.innerHTML=prev}}});
document.getElementById('root').addEventListener('change',async e=>{if(cur!=='hu07'||!TAR_ACTIONS)return;
  const s=e.target.closest('select[data-tar-sprint]');if(s){s.disabled=true;await tarRun('sprint',{id:s.value});return}
  const r=e.target.closest('select[data-tar-resp]');if(r){tarFiltro=r.value;window._quiet=true;render();window._quiet=false}});

{const d7=S.hu07;
 S.hu07={...d7,c:()=>IS_DEMO?d7.c():tarVista('c'),a:()=>IS_DEMO?d7.a():tarVista('a')};}

S.hu08={t:'Tablero SCRUM/Kanban',hu:'Como equipo, quiero visualizar un tablero por estados para conocer el flujo del Sprint.',resp:'Estudiante 1',
c:()=>shell('c','hu08','Sprint 3 / <b>Tablero</b>',`
 <div class="ph"><div><h1>Tablero del Sprint 3</h1><p>Arrastra una tarjeta para cambiar su estado o selecciónala para editarla.</p></div><label class="chk"><i class="on">✓</i>Solo mis tareas</label></div>
 <div class="kan">${['Pendiente','En progreso','En revisión','Finalizado'].map(c=>{const ts=TK().filter(t=>t[5]===c);return `<div class="col"><h4>${c}<span class="mono">${ts.length}</span></h4>${ts.map(t=>task(t,t[0]==='T-35'?'drag':'')).join('')}${c==='En progreso'?'<div class="drop">Mover T-35 aquí</div>':''}</div>`}).join('')}</div>${projectCard()}`),
a:()=>shell('a','hu08','Sprint 3 / <b>Tablero</b>',`
 <div class="ph"><div><h1>Tablero del Sprint 3</h1><p>Vista completa del equipo agrupada por historia.</p></div><div class="row"><select class="in" style="width:auto" aria-label="Responsable"><option>Todos</option></select><select class="in" style="width:auto" aria-label="Agrupar"><option>Agrupar por historia</option></select><button class="btn">Configurar columnas</button></div></div>
 <div class="tw"><table><thead><tr><th style="min-width:170px">Historia</th>${['Pendiente','En progreso','En revisión','Finalizado'].map(c=>`<th style="min-width:200px">${c} <span class="mono">(${TASKS.filter(t=>t[5]===c).length})</span></th>`).join('')}</tr></thead><tbody>
 ${['PM-01','PM-02','PM-05','PM-03','PM-06'].filter(h=>!CTX.hu||h===CTX.hu).map(h=>{const s=STORIES.find(x=>x[0]===h);return `<tr><td style="vertical-align:top"><span class="mono muted">${h}</span><div style="font-weight:600;font-size:12.5px">${s[1].replace(/^Como [^,]+, quiero /,'').replace(/ para .*/,'')}</div></td>${['Pendiente','En progreso','En revisión','Finalizado'].map(c=>`<td style="vertical-align:top;background:var(--surface-2)"><div style="display:flex;flex-direction:column;gap:8px">${TASKS.filter(t=>t[2]===h&&t[5]===c).map(t=>task(t)).join('')}</div></td>`).join('')}</tr>`}).join('')}
 </tbody></table></div>
 <div class="alert info">ⓘ <span>Límite WIP configurado: máximo 3 tareas “En progreso” por persona.</span></div>${projectCard()}`),
nc:'El miembro ve el tablero Kanban con las cuatro columnas del flujo y arrastra sus tarjetas entre estados (se muestra una tarjeta en movimiento y la zona de destino).',
na:'El Scrum Master ve el tablero completo agrupado por historia (swimlanes), filtra por responsable y configura el límite de trabajo en progreso.',
crit:['Las columnas son Pendiente, En progreso, En revisión y Finalizado.','Mover una tarjeta actualiza el estado de la tarea en la base de datos.','Un miembro solo mueve sus propias tareas; el SM puede mover todas.','El conteo por columna se actualiza al mover.']};

const IMPS=[['IMP-07','Servidor de pruebas en Plesk sin certificado SSL','LV','DM','Alta','Abierto','14/10/2026','PM-02'],['IMP-06','Falta definir la regla de cupos para grupos compartidos','MQ','AS','Media','En atención','13/10/2026','PM-06'],['IMP-05','Licencia de SQL Server vencida en el laboratorio','KJ','DM','Alta','Resuelto','07/10/2026','PM-02']];
const ist={Abierto:'bad','En atención':'warn',Resuelto:'ok'};
S.hu09={t:'Impedimentos',hu:'Como Scrum Master, quiero registrar impedimentos para dar seguimiento a bloqueos.',resp:'Estudiante 2',
c:()=>shell('c','hu09','Sprint 3 / <b>Impedimentos</b>',`
 <div class="ph"><div><h1>Reportar un impedimento</h1><p>Avísale al Scrum Master cuando algo te impida avanzar.</p></div></div>
 <div class="grid g2"><div class="card"><div class="fg">
  <div class="f"><label for="i1">¿Qué te está bloqueando?</label><input id="i1" class="in" value="No tengo acceso al servidor SMTP del CUC"></div>
  <div class="f"><label for="i2">Detalle</label><textarea id="i2" class="in">El servidor rechaza las pruebas de envío. Sin acceso no puedo terminar la plantilla del correo de T-35.</textarea></div>
  <div class="grid g3"><div class="f"><label for="i5">Historia afectada</label><select id="i5" class="in"><option>PM-03 · Comprobante por correo</option></select></div><div class="f"><label for="i3">Tarea afectada</label><select id="i3" class="in"><option>T-35 · Plantilla de correo del comprobante</option></select></div><div class="f"><label for="i4">Urgencia</label><select id="i4" class="in"><option>Alta</option></select></div></div>
  <p class="hint" style="margin:0">Queda ligado a Portal de Matrícula CUC · Sprint 3 · historia · tarea, para que aparezca en la Daily y en la retrospectiva.</p><div class="row" style="justify-content:flex-end"><button class="btn pri">Enviar al Scrum Master</button></div></div></div>
 <div class="card"><h3>Mis impedimentos</h3><div class="list">${IMPS.map(i=>`<div style="align-items:flex-start"><span class="mono muted">${i[0]}</span><div style="flex:1"><div style="font-weight:600">${i[1]}</div><div class="hint">Historia ${i[7]} · Atiende: ${i[3]} · ${i[6]}</div></div>${pill(i[5],ist[i[5]])}</div>`).join('')}</div></div></div>`),
a:()=>shell('a','hu09','Sprint 3 / <b>Impedimentos</b>',`
 <div class="ph"><div><h1>Impedimentos</h1><p>Registro, seguimiento y solución de bloqueos del equipo.</p></div><button class="btn pri">+ Registrar impedimento</button></div>
 <div class="grid g3">${[['1','Abiertos','bad'],['1','En atención','warn'],['1','Resueltos este Sprint','ok']].map(k=>`<div class="card kpi"><div class="v">${k[0]}</div><div class="l">${pill(k[1],k[2])}</div></div>`).join('')}</div>
 <div class="tw"><table><thead><tr><th>ID</th><th>Impedimento</th><th>Historia</th><th>Reportó</th><th>Atiende</th><th>Prioridad</th><th>Estado</th><th>Fecha</th></tr></thead><tbody>
 ${IMPS.map(i=>`<tr><td class="mono">${i[0]}</td><td><b>${i[1]}</b></td><td class="mono">${i[7]}</td><td>${av(i[2],avc[i[2]])}</td><td>${av(i[3],avc[i[3]])}</td><td>${pill(i[4],prio[i[4]])}</td><td>${pill(i[5],ist[i[5]])}</td><td class="mono">${i[6]}</td></tr>`).join('')}</tbody></table></div>
 <div class="card"><h3>IMP-06 · Atender impedimento</h3><div class="grid g3"><div class="f"><label for="ia1">Responsable de atención</label><select id="ia1" class="in"><option>Ana Solano (PO)</option></select></div><div class="f"><label for="ia2">Estado</label><select id="ia2" class="in"><option>Resuelto</option></select></div><div class="f"><label for="ia3">Fecha de solución</label><input id="ia3" class="in" value="14/10/2026"></div></div>
 <div class="f" style="margin-top:12px"><label for="ia4">Solución aplicada</label><textarea id="ia4" class="in">El PO definió que los grupos compartidos descuentan cupo del grupo de origen. Se agregó el criterio a PM-06.</textarea></div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri">Guardar solución</button></div></div>`),
nc:'El miembro reporta un impedimento con descripción, tarea afectada y urgencia, y sigue el estado de los impedimentos que reportó.',
na:'El Scrum Master ve todos los impedimentos con conteo por estado, asigna un responsable de atención, cambia el estado y registra la solución aplicada.',
crit:['Descripción y prioridad son obligatorias.','Un impedimento resuelto exige solución y fecha.','Se guarda quién reportó y quién atendió.','Los impedimentos abiertos aparecen en el dashboard.']};

S.hu10={t:'Dashboard e indicadores',hu:'Como Product Owner, quiero visualizar indicadores del Sprint para evaluar el avance.',resp:'Estudiante 2',
c:()=>shell('c','hu10','Mi espacio / <b>Inicio</b>',`
 <div class="ph"><div><h1>${hola()}</h1><p>Sprint 3 · día 8 de 10. Tienes 3 tareas abiertas.</p></div></div>
 <div class="grid g3"><div class="card kpi"><div class="l">Avance del Sprint</div><div class="v">26%</div><div class="bar" style="margin-top:8px"><span style="width:26%"></span></div><div class="hint" style="margin-top:6px">11 de 43 h finalizadas</div></div>
 <div class="card kpi"><div class="l">Mis tareas abiertas</div><div class="v">3</div><div class="hint">1 en progreso · 1 en revisión · 1 pendiente</div></div>
 <div class="card kpi"><div class="l">Impedimentos abiertos</div><div class="v" style="color:var(--red)">2</div><div class="hint">1 reportado por ti</div></div></div>
 <div class="grid g21"><div class="card"><div class="row" style="justify-content:space-between;gap:10px;margin-bottom:10px"><h3 style="margin:0">Burndown</h3><div class="seg2 bd-tabs" role="tablist"><button class="on" data-bd="s" role="tab" aria-selected="true">Sprint 3</button><button data-bd="p" role="tab" aria-selected="false">Proyecto</button></div></div><div class="bd-s">${burndown()}</div><div class="bd-p" style="display:none"><p class="hint" style="margin:0 0 6px">Quedan <b>47 de 76 puntos</b> del proyecto. A este ritmo terminamos en el Sprint 6 (27/11).</p>${projectBurndown(520,230,true)}</div></div><div class="card"><h3>Próximas tareas</h3><div class="list">${TASKS.filter(t=>t[3]==='LV'&&t[5]!=='Finalizado').map(t=>`<div><span class="mono muted">${t[0]}</span><span style="flex:1">${t[1]}</span>${pill(t[5],st[t[5]])}</div>`).join('')}</div></div></div>`),
a:()=>shell('a','hu10','Gestión / <b>Dashboard</b>',`
 <div class="ph"><div><h1>${hola()}</h1><p>Dashboard · Portal de Matrícula CUC. Indicadores calculados con los datos registrados del Sprint 3.</p></div><div class="row"><select class="in" style="width:auto" aria-label="Sprint"><option>Sprint 3</option></select></div></div>
 <div class="grid g4">${[['26%','Avance del Sprint','11 de 43 h'],['1 / 5','Historias terminadas','5 de 24 pts'],['8 / 10','Días del Sprint','Termina 16/10'],['2','Impedimentos abiertos','1 alta prioridad']].map(k=>`<div class="card kpi"><div class="l">${k[1]}</div><div class="v">${k[0]}</div><div class="hint">${k[2]}</div></div>`).join('')}</div>
 <div class="grid g21"><div class="card"><div class="row" style="justify-content:space-between"><h3>Burndown (horas restantes)</h3>${pill('6 h por encima de lo ideal','warn')}</div>${burndown()}</div>
 <div class="card"><h3>Tareas por estado</h3><div class="row" style="flex-wrap:nowrap;gap:16px">${donut()}<div class="list" style="flex:1">${[['Pendiente',3,'var(--muted)'],['En progreso',2,'var(--blue)'],['En revisión',2,'var(--amber)'],['Finalizado',3,'var(--green)']].map(s=>`<div style="padding:6px 0"><span style="width:10px;height:10px;border-radius:2px;background:${s[2]}"></span><span style="flex:1">${s[0]}</span><b class="mono">${s[1]}</b></div>`).join('')}</div></div></div></div>
 ${projectCard()}
 <div class="grid g2"><div class="card"><h3>Carga por integrante (horas)</h3>${[['Karla Jiménez','KJ',15,9],['Luis Vargas','LV',14,2],['Marco Quesada','MQ',14,0]].map(p=>`<div class="row" style="flex-wrap:nowrap;margin-bottom:10px">${av(p[1],avc[p[1]])}<span style="width:120px">${p[0]}</span><div class="bar" style="flex:1"><span style="width:${p[3]/p[2]*100}%"></span></div><span class="mono hint">${p[3]}/${p[2]} h</span></div>`).join('')}</div>
 <div class="card"><h3>Avance por historia</h3>${STORIES.slice(0,5).map(s=>{const ts=TASKS.filter(t=>t[2]===s[0]);const d=ts.filter(t=>t[5]==='Finalizado').reduce((a,t)=>a+t[4],0),tot=ts.reduce((a,t)=>a+t[4],0);return `<div class="row" style="flex-wrap:nowrap;margin-bottom:10px"><span class="mono" style="width:50px">${s[0]}</span><div class="bar" style="flex:1"><span style="width:${d/tot*100}%"></span></div><span class="mono hint" style="width:60px;text-align:right">${Math.round(d/tot*100)}%</span></div>`}).join('')}</div></div>`),
nc:'El miembro ve un resumen personal: avance del Sprint, sus tareas abiertas, impedimentos y el burndown.',
na:'El PO ve el dashboard completo: avance calculado por horas, historias terminadas, días del Sprint, impedimentos, burndown real contra ideal, tareas por estado, carga por integrante y avance por historia.',
crit:['Los indicadores se calculan con datos registrados, nunca digitados.','El burndown muestra la línea ideal y la real por día.','El conteo por estado coincide con el tablero.','Se puede consultar el dashboard de Sprints anteriores.']};

S.hu11={t:'Retrospectiva',hu:'Como equipo, quiero registrar la retrospectiva para documentar mejoras.',resp:'Estudiante 1',
c:()=>shell('c','hu11','Sprint 2 / <b>Retrospectiva</b>',`
 <div class="ph"><div><h1>Retrospectiva · Sprint 2</h1><p>Agrega tus aportes. Son visibles para el equipo.</p></div>${pill('Abierta hasta 27/09','acc')}</div>
 ${retroSummary(false)}
 <div class="grid g3">${[['Qué salió bien','sn-g',['Las dailies se hicieron a tiempo todos los días.','Buena coordinación con el PO para aclarar criterios.']],['Qué podemos mejorar','sn-a',['Estimamos de menos las tareas de base de datos.','Los pull requests esperaron más de un día por revisión.']],['Ideas de acción','sn-b',['Revisar PRs antes del almuerzo.']]].map(c=>`<div class="card" style="display:flex;flex-direction:column;gap:10px"><h3 style="margin:0">${c[0]}</h3>${c[2].map(n=>`<div class="sticky-note ${c[1]}">${n}</div>`).join('')}<textarea class="in" placeholder="Escribe un aporte…" aria-label="Nuevo aporte"></textarea><button class="btn sm" style="align-self:flex-start">Agregar</button></div>`).join('')}</div>`),
a:()=>shell('a','hu11','Sprint 2 / <b>Retrospectivas</b>',`
 <div class="ph"><div><h1>Retrospectiva · Sprint 2</h1><p>Consolidación de aportes y acciones acordadas. Facilita: Diego Mora (SM)</p></div><div class="row"><button class="btn">Exportar</button><button class="btn pri">Cerrar retrospectiva</button></div></div>
 ${retroSummary(true)}
 <div class="grid g2"><div class="card"><h3>Aspectos positivos (4)</h3><div class="list">${['Las dailies se hicieron a tiempo todos los días.','Buena coordinación con el PO.','Se cumplió el objetivo del Sprint.','Repositorio ordenado por ramas.'].map(t=>`<div>${pill('+','ok')}<span>${t}</span></div>`).join('')}</div></div>
 <div class="card"><h3>Oportunidades de mejora (3)</h3><div class="list">${['Estimación baja en tareas de base de datos.','PRs esperaron más de un día por revisión.','Faltaron datos de prueba para la oferta.'].map(t=>`<div>${pill('!','warn')}<span>${t}</span></div>`).join('')}</div></div></div>
 <div class="tw"><table><thead><tr><th>Acción acordada</th><th>Responsable</th><th>Fecha límite</th><th>Estado</th></tr></thead><tbody>
 ${[['Revisar pull requests antes de las 12:00','Diego Mora','DM','10/10/2026','Cumplida','ok'],['Agregar 20% de margen a tareas de base de datos','Karla Jiménez','KJ','05/10/2026','Cumplida','ok'],['Cargar 50 registros de prueba de cursos','Marco Quesada','MQ','16/10/2026','En curso','info']].map(a=>`<tr><td><b>${a[0]}</b></td><td><div class="who-cell">${av(a[2],avc[a[2]])}${a[1]}</div></td><td class="mono">${a[3]}</td><td>${pill(a[4],a[5])}</td></tr>`).join('')}
 </tbody></table></div><button class="btn" style="align-self:flex-start">+ Agregar acción</button>`),
nc:'Cada miembro agrega aportes en tres columnas: qué salió bien, qué mejorar e ideas de acción, mientras la retrospectiva está abierta.',
na:'El Scrum Master consolida los aportes, registra las acciones acordadas con responsable y fecha, da seguimiento a su estado y cierra la retrospectiva.',
crit:['Una retrospectiva pertenece a un Sprint cerrado o por cerrar.','Cada acción tiene responsable y fecha límite.','Al cerrarla queda en solo lectura.','Se puede consultar el historial de retrospectivas.']};

S.hu12={t:'Responsividad',hu:'Como usuario, quiero consultar el sistema desde dispositivos móviles para trabajar de forma responsiva.',resp:'Estudiante 2',
c:()=>shell('c','hu12','Mi espacio / <b>Vista móvil</b>',`
 <div class="ph"><div><h1>Kadencia en el teléfono</h1><p>Las mismas funciones del miembro adaptadas a 360 px de ancho.</p></div></div>
 <div class="devices">
 <div><div class="phone"><div class="notch"></div><div class="scr"><div class="mtop"><span>Inicio</span><span>☰</span></div><div class="mbody"><b style="font-size:14px">${hola()}</b><div class="card kpi" style="padding:10px"><div class="l">Avance del Sprint</div><div class="v" style="font-size:22px">26%</div><div class="bar"><span style="width:26%"></span></div></div><div class="card" style="padding:10px">${burndown(300,160)}</div></div><div class="mnav"><span class="on">Inicio</span><span>Tablero</span><span>Tareas</span><span>Más</span></div></div></div><div class="dev-cap">Dashboard · 360 px</div></div>
 <div><div class="phone"><div class="notch"></div><div class="scr"><div class="mtop"><span>Tablero</span><span>⚲</span></div><div class="tabs" style="font-size:11px;background:var(--surface)"><span>Pend. 3</span><span class="on">En prog. 2</span><span>Rev. 2</span><span>Fin. 3</span></div><div class="mbody">${TASKS.filter(t=>t[5]==='En progreso').map(t=>task(t)).join('')}<div class="hint" style="text-align:center">Desliza ← → para cambiar de columna</div></div><div class="mnav"><span>Inicio</span><span class="on">Tablero</span><span>Tareas</span><span>Más</span></div></div></div><div class="dev-cap">Tablero por pestañas · 360 px</div></div>
 <div><div class="phone"><div class="notch"></div><div class="scr"><div class="mtop"><span>Mis tareas</span><span>+</span></div><div class="mbody">${TASKS.filter(t=>t[3]==='LV').map(t=>`<div class="card" style="padding:10px;display:flex;flex-direction:column;gap:4px"><span class="mono muted">${t[0]} · ${t[4]} h</span><b>${t[1]}</b>${pill(t[5],st[t[5]])}</div>`).join('')}</div><div class="mnav"><span>Inicio</span><span>Tablero</span><span class="on">Tareas</span><span>Más</span></div></div></div><div class="dev-cap">Mis tareas · 360 px</div></div>
 <div><div class="phone"><div class="notch"></div><div class="scr"><div class="mtop"><span>T-32 · Avance</span><span>✕</span></div><div class="mbody"><b>Endpoint para registrar matrícula</b><div class="f"><label>Estado</label><select class="in"><option>En progreso</option></select></div><div class="f"><label>Horas reales</label><input class="in" value="4"></div><div class="f"><label>Comentario</label><textarea class="in" placeholder="¿Qué avanzaste?"></textarea></div><button class="btn pri" style="justify-content:center">Guardar avance</button></div><div class="mnav"><span>Inicio</span><span>Tablero</span><span class="on">Tareas</span><span>Más</span></div></div></div><div class="dev-cap">Registrar avance · 360 px</div></div>
 </div>`),
a:()=>shell('a','hu12','Administración / <b>Responsividad</b>',`
 <div class="ph"><div><h1>Validación responsiva</h1><p>Puntos de quiebre estándar (992, 768 y 360 px) y comportamiento de cada módulo. La implementación usará un framework CSS (Bootstrap) desde el Proyecto 2.</p></div></div>
 <div class="grid g2"><div style="display:flex;flex-direction:column;align-items:center"><div class="tablet"><div style="display:flex;flex-direction:column"><div class="mtop"><span>${LOGO.replace('width="26" height="26"','width="18" height="18"')} Dashboard</span><span>☰ Menú</span></div><div class="mbody" style="font-size:12px"><div class="grid g2" style="gap:8px">${[['26%','Avance'],['1 / 5','Historias'],['8 / 10','Días'],['2','Impedimentos']].map(k=>`<div class="card kpi" style="padding:10px"><div class="l">${k[1]}</div><div class="v" style="font-size:20px">${k[0]}</div></div>`).join('')}</div><div class="card" style="padding:10px">${burndown(480,170)}</div></div></div></div><div class="dev-cap">Dashboard administrativo en tableta · 768 px (menú colapsado)</div></div>
 <div class="card"><h3>Matriz de validación por dispositivo</h3><div class="tw"><table><thead><tr><th>Módulo</th><th>Escritorio ≥ 992</th><th>Tableta 768</th><th>Móvil 360</th></tr></thead><tbody>
 ${[['Login','ok','ok','ok'],['Usuarios y roles','ok','ok','warn'],['Proyectos','ok','ok','ok'],['Product Backlog','ok','ok','warn'],['Tablero','ok','ok','ok'],['Dashboard','ok','ok','ok'],['Retrospectiva','ok','ok','ok']].map(r=>`<tr><td>${r[0]}</td>${r.slice(1).map(v=>`<td>${v==='ok'?pill('Validado','ok'):pill('Tabla con scroll','warn')}</td>`).join('')}</tr>`).join('')}
 </tbody></table></div><p class="hint" style="margin-top:10px">Las tablas anchas se desplazan dentro de su contenedor; la página nunca se desplaza en horizontal.</p></div></div>`),
nc:'Tres pantallas del miembro en un teléfono de 360 px: dashboard con burndown, tablero dividido en pestañas por estado y lista de tareas en tarjetas, con navegación inferior.',
na:'El dashboard administrativo en tableta con menú colapsado y la matriz de validación de cada módulo en escritorio, tableta y móvil según los puntos de quiebre estándar (992, 768 y 360 px).',
crit:['Sin desplazamiento horizontal de la página en 360 px.','El menú lateral se colapsa por debajo de 992 px.','Botones y enlaces de al menos 44 px de alto en móvil.','Se valida cada módulo en Chrome DevTools y en un teléfono real.']};

/* ===== HU-13 · Daily Scrum ===== */
const DAILY={frec:'Diaria',plan:'A',hora:'8:30 a. m.',dur:15,dias:'Lunes a viernes',fac:'Diego Mora',rec:'10 minutos antes',lugar:'Laboratorio 3 · CUC',todayDone:false,live:false,sent:false};
const PLANS={
 A:{n:'Plan A',t:'Presencial',ic:'🏫',d:'De pie frente al tablero en el Laboratorio 3 del CUC, a la hora de siempre.',when:'Día normal de clases y todo el equipo en el campus.',how:'Llegar 5 minutos antes · tablero proyectado'},
 B:{n:'Plan B',t:'Virtual',ic:'💻',d:'Videollamada en Microsoft Teams con el enlace fijo del equipo y el tablero compartido en pantalla.',when:'Alguien no puede llegar, no hay clases presenciales o se cambia de aula.',how:'Enlace fijo en el calendario · cámara opcional'},
 C:{n:'Plan C',t:'Asincrónica',ic:'📝',d:'Cada integrante responde las tres preguntas en Kadencia antes de las 10:00 a. m.; el Scrum Master revisa y escala impedimentos.',when:'Choque de horarios, feriado, examen o falla de conexión.',how:'Plazo 10:00 a. m. · SM revisa a las 10:15'},
};
const TEAM_UPD=[
 ['KJ','Karla Jiménez','Terminé la pantalla del carrito (T-34) y la subí a revisión.','Corregir estilos del carrito en móvil y empezar pruebas de PM-02.','Ninguno','ok'],
 ['MQ','Marco Quesada','Validé el choque de horario (T-33); está en revisión.','Generar el PDF del comprobante (T-36).','Necesito la plantilla del correo de Luis.','warn'],
 ['DM','Diego Mora','Di seguimiento a la licencia de SQL Server (IMP-05, resuelto).','Revisar el certificado SSL del servidor de pruebas (IMP-07).','Ninguno','ok'],
];
const DAYS=[['L 05/10','A','ok'],['M 06/10','A','ok'],['Mi 07/10','A','ok'],['J 08/10','B','ok'],['V 09/10','A','ok'],['L 12/10','C','ok'],['M 13/10','A','ok'],['Mi 14/10','A','hoy'],['J 15/10','A','prog'],['V 16/10','A','prog']];
const planPill=p=>`<span class="pill p-${p==='A'?'acc':p==='B'?'info':'warn'}">${PLANS[p].n} · ${PLANS[p].t}</span>`;
function dayStrip(){return `<div class="days">${DAYS.map((d,i)=>{const st=i===7&&DAILY.todayDone?'ok':d[2];const p=i===7?DAILY.plan:d[1];
  return `<div class="day ${st}"><span class="dd">${d[0]}</span><b>${st==='ok'?'✓':st==='hoy'?'Hoy':'·'}</b><span class="dp p${p}">${PLANS[p].n.replace('Plan ','')}</span></div>`}).join('')}</div>
  <div class="row hint" style="gap:14px;margin-top:8px"><span><b style="color:var(--accent)">A</b> Presencial</span><span><b style="color:var(--blue)">B</b> Virtual</span><span><b style="color:var(--amber)">C</b> Asincrónica</span></div>`}
function luisUpd(){return DAILY.sent?['LV','Luis Vargas',DAILY.sent[0],DAILY.sent[1],DAILY.sent[2]||'Ninguno',DAILY.sent[2]?'warn':'ok']:null}
function updList(){const rows=[luisUpd(),...TEAM_UPD].filter(Boolean);
  return `<div class="upd">${rows.map(r=>`<div class="upd-i"><div class="row" style="gap:8px">${av(r[0],avc[r[0]])}<b style="flex:1">${r[1]}</b>${pill(r[4]==='Ninguno'?'Sin impedimentos':'Con impedimento',r[5])}</div>
   <dl><dt>Desde la última Daily</dt><dd>${esc(r[2])}</dd><dt>Hoy</dt><dd>${esc(r[3])}</dd>${r[4]!=='Ninguno'?`<dt>Impedimento</dt><dd>${esc(r[4])}</dd>`:''}</dl></div>`).join('')}
   ${DAILY.sent?'':`<div class="upd-i pend"><div class="row" style="gap:8px">${av('LV','b')}<b style="flex:1">Luis Vargas</b>${pill('Pendiente','mut')}</div><p class="hint" style="margin:6px 0 0">Aún no envías tu actualización de hoy.</p></div>`}
   <div class="upd-i pend"><div class="row" style="gap:8px">${av('AS')}<b style="flex:1">Ana Solano · PO</b>${pill('Opcional','mut')}</div><p class="hint" style="margin:6px 0 0">El Product Owner puede asistir como oyente.</p></div></div>`}
function planCards(admin){return `<div class="plans">${Object.entries(PLANS).map(([k,p])=>`<div class="plan ${DAILY.plan===k?'on':''}" data-k="${k}">
  <div class="row" style="justify-content:space-between;gap:8px"><span class="plan-tag p${k}">${p.n}</span>${DAILY.plan===k?pill('Activo','ok'):''}</div>
  <h4>${p.ic} ${p.t}</h4><p>${p.d}</p><div class="hint"><b>Cuándo:</b> ${p.when}</div><div class="hint"><b>Cómo:</b> ${p.how}</div>
  ${admin?(DAILY.plan===k?'<button class="btn sm" disabled>Plan en uso hoy</button>':`<button class="btn sm" data-act="plan" data-p="${k}">Activar ${p.n}</button>`):''}</div>`).join('')}</div>`}

S.hu13={t:'Daily Scrum',hu:'Como equipo, quiero planificar y registrar la reunión diaria (Daily Scrum) con planes alternativos para dar seguimiento al avance y detectar bloqueos a tiempo.',resp:'Equipo · requerimiento adicional',
c:()=>shell('c','hu13','Equipo / <b>Daily Scrum</b>',`
 <div class="ph"><div><h1>Daily Scrum de hoy</h1><p>Miércoles 14/10/2026 · día 8 de 10 · ${DAILY.hora} · ${DAILY.dur} minutos · facilita ${DAILY.fac}</p></div>${planPill(DAILY.plan)}</div>
 <div class="alert info">📣 <span><b>Comunicado del Scrum Master:</b> ${commText()}</span></div>
 <div class="grid g21">
  <div class="card"><h3>Mi actualización</h3>${DAILY.sent?`<div class="alert ok">✓ <span>Enviaste tu actualización. Puedes editarla hasta que inicie la reunión.</span></div>`:''}
   <div class="fg" style="margin-top:${DAILY.sent?'12px':'0'}">
    <div class="f"><label for="d1">1. ¿Qué terminé desde la última Daily?</label><textarea id="d1" class="in" placeholder="Ej.: Terminé el endpoint de matrícula (T-32)">${DAILY.sent?esc(DAILY.sent[0]):'Avancé el endpoint para registrar matrícula (T-32): ya valida el cupo.'}</textarea><span class="hint err" style="display:none">Cuéntale al equipo qué avanzaste.</span></div>
    <div class="f"><label for="d2">2. ¿Qué haré hoy?</label><textarea id="d2" class="in" placeholder="Ej.: Terminar la plantilla del correo (T-35)">${DAILY.sent?esc(DAILY.sent[1]):''}</textarea><span class="hint err" style="display:none">Indica en qué vas a trabajar hoy.</span></div>
    <div class="f"><label for="d3">3. ¿Tengo algún impedimento?</label><textarea id="d3" class="in" placeholder="Escribe «Ninguno» o describe el bloqueo">${DAILY.sent&&DAILY.sent[2]?esc(DAILY.sent[2]):''}</textarea><span class="hint">Si escribes un bloqueo, se crea un impedimento para el Scrum Master.</span></div>
    <div class="row" style="justify-content:flex-end"><button class="btn pri" data-act="send">${DAILY.sent?'Actualizar':'Enviar actualización'}</button></div></div></div>
  <div class="card" style="display:flex;flex-direction:column;gap:12px"><h3 style="margin:0">Próxima reunión</h3>
   <div class="count"><span class="mono" id="countdown">${DAILY.todayDone?'Realizada':'00:42:10'}</span><span class="hint">${DAILY.todayDone?'La Daily de hoy ya terminó':'para que empiece la Daily'}</span></div>
   <div class="plan on mini"><span class="plan-tag p${DAILY.plan}">${PLANS[DAILY.plan].n}</span><h4>${PLANS[DAILY.plan].ic} ${PLANS[DAILY.plan].t}</h4><p>${PLANS[DAILY.plan].d}</p></div>
   <div class="hint"><b>Reglas:</b> máximo ${DAILY.dur} minutos, misma hora todos los días y los problemas largos se conversan después.</div></div>
 </div>
 <div class="card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h3 style="margin:0">Actualizaciones del equipo</h3><span class="hint">${(DAILY.sent?4:3)} de 4 integrantes</span></div>${updList()}</div>
 <div class="card"><h3>Dailies de este Sprint</h3>${dayStrip()}</div>`),
a:()=>shell('a','hu13','Gestión / <b>Daily Scrum</b>',`
 <div class="ph"><div><h1>Planificación de la Daily Scrum</h1><p>Sprint 3 · reunión diaria de ${DAILY.dur} minutos facilitada por el Scrum Master.</p></div><div class="row"><button class="btn" data-act="cfg">Planificar Daily</button><button class="btn pri" data-act="start"${DAILY.todayDone?' disabled':''}>${DAILY.todayDone?'Daily de hoy realizada':'▶ Iniciar Daily de hoy'}</button></div></div>
 <div id="dailyLive"></div>
 <div class="grid g12">
  <div class="card"><h3>Configuración</h3><div class="cfg">
   ${[['Hora',DAILY.hora],['Duración máxima',DAILY.dur+' minutos'],['Frecuencia',DAILY.frec],['Días',DAILY.dias],['Facilitador',DAILY.fac],['Lugar (Plan A)',DAILY.lugar],['Recordatorio',DAILY.rec]].map(r=>`<div><span class="hint">${r[0]}</span><b>${r[1]}</b></div>`).join('')}
   </div><div class="alert info" style="margin-top:12px">ⓘ <span>Las tres preguntas: ¿qué terminé?, ¿qué haré hoy? y ¿qué me bloquea? Los bloqueos pasan a Impedimentos (HU-09).</span></div></div>
  <div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px"><h3 style="margin:0">Planes A, B y C</h3><span class="hint">Si el Plan A no se puede, se activa el siguiente</span></div>${planCards(true)}</div>
 </div>
 <div class="grid g2"><div class="card"><h3>Insumos de la reunión</h3><p class="hint" style="margin:0 0 8px">Debe estar listo antes de iniciar: es lo que se revisa en la Daily.</p><div class="list">
  ${[['Impedimentos abiertos','IMP-07 · servidor de pruebas sin SSL (PM-02) · IMP-06 · regla de cupos (PM-06)'],['Tareas vencidas o por vencer','T-34 vencida · T-32, T-33 y T-35 por vencer'],['Historias por programar','PM-02 y PM-03 con tareas pendientes'],['Actualizaciones recibidas','3 de 4 integrantes ya respondieron']].map(r=>`<div style="align-items:flex-start"><b style="width:170px;flex:none">${r[0]}</b><span class="muted">${r[1]}</span></div>`).join('')}</div></div>
 <div class="card"><h3>Comunicado a los asistentes</h3><div class="sticky-note sn-b">${commText()}</div><div class="row" style="margin-top:10px;justify-content:space-between"><div class="avs">${['LV','KJ','MQ','DM','AS'].map(i=>av(i,avc[i])).join('')}</div><button class="btn pri" data-act="notify">Enviar comunicado</button></div><p class="hint" style="margin:10px 0 0">Al activar el plan del día se avisa solo al equipo. Solo el Scrum Master configura la reunión y registra la minuta.</p></div></div>
 <div class="card"><h3>Calendario del Sprint 3</h3>${dayStrip()}</div>
 <div class="tw"><table><thead><tr><th>Fecha</th><th>Plan</th><th>Asistencia</th><th class="num">Duración</th><th>Impedimentos nuevos</th><th>Minuta</th></tr></thead><tbody>
  ${[['13/10/2026','A','5 de 5','14 min','IMP-06 · regla de cupos'],['12/10/2026','C','5 de 5 (escrito · feriado)','—','Ninguno'],['09/10/2026','A','4 de 5','12 min','Ninguno'],['08/10/2026','B','5 de 5','15 min','Ninguno'],['07/10/2026','A','5 de 5','13 min','IMP-05 · licencia SQL Server']].map(r=>`<tr><td class="mono">${r[0]}</td><td>${planPill(r[1])}</td><td>${r[2]}</td><td class="num mono">${r[3]}</td><td>${r[4]}</td><td><button class="btn sm">Ver minuta</button></td></tr>`).join('')}
 </tbody></table></div>`),
nc:'El miembro ve la Daily de hoy con el plan activo (A, B o C), responde las tres preguntas antes de la reunión, consulta las actualizaciones del equipo y el calendario de dailies del Sprint.',
na:'El Scrum Master configura hora, duración, días y lugar de la Daily, define los planes A (presencial), B (virtual) y C (asincrónica), activa el plan del día, conduce la reunión con cronómetro y asistencia, y consulta el historial de minutas.',
crit:['La Daily dura como máximo 15 minutos y se programa a la misma hora.','Siempre hay un plan activo (A, B o C) visible para el equipo.','Cada integrante responde las tres preguntas; un bloqueo crea un impedimento.','Al finalizar se guarda la minuta con asistencia, duración e impedimentos.']};
/* ---------- HU-08 · Tablero SCRUM/Kanban (conectado a la API) ----------
   - modo demo: se usan las pantallas de ejemplo de arriba;
   - con API: js/pages/kanban.page.js llena KB y define KB_ACTIONS.
   Cuatro columnas (Pendiente, En progreso, En revisión, Finalizado). Arrastrar una
   tarjeta (o usar sus flechas) cambia el estado de la tarea en la base. Un miembro
   solo mueve sus tareas; el Scrum Master mueve todas. Límite WIP: 3 "En progreso" por persona. */
let KB={live:true,loading:true,sprints:[],idSprint:null,tareas:[],soloMias:null,resp:'',hist:'',agrupar:false};
let KB_ACTIONS=null;
const KB_COLS=['Pendiente','En progreso','En revisión','Finalizado'],KB_WIP=3;
const KB_GESTOR=/scrum|admin|superusuario/i.test(String(SESSION.rol||''));
const kbSprint=()=>KB.sprints.find(s=>s.idSprint===KB.idSprint);
const kbPuede=t=>kbSprint()?.estado==='En curso'&&(KB_GESTOR||t.idResponsable===Number(SESSION.id));
const kbSit={'A tiempo':'ok','Por vencer':'warn','Vencida':'bad','Sin fecha':'mut','Entregada':'ok'};
const kbH=n=>(Math.round(Number(n||0)*10)/10).toString();
function kbFiltradas(view){const yo=Number(SESSION.id),mias=KB.soloMias??(view==='c');
  return KB.tareas.filter(t=>(!mias||t.idResponsable===yo)&&(!KB.resp||String(t.idResponsable)===KB.resp)&&(!KB.hist||String(t.idHistoria)===KB.hist))}
function kbEmpty(view,crumb){
  const [ic,ti,tx]=KB.loading?['⏳','Cargando…','']
    :KB.error?['⚠','No se pudo cargar el tablero',safe(KB.error)]
    :['🗂','Todavía no hay Sprints','Cuando el Scrum Master cree un Sprint (HU-05) y el equipo registre tareas (HU-07), aquí se ven por estado.'];
  return shell(view,'hu08',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}
function kbCard(t){
  const puede=kbPuede(t),i=KB_COLS.indexOf(t.estado);
  const flechas=puede?`<span class="row" style="gap:4px">${i>0?`<button class="btn sm" data-api data-kb-mover="${t.idTarea}" data-estado="${KB_COLS[i-1]}" title="Mover a ${KB_COLS[i-1]}" aria-label="Mover ${safe(t.codigo)} a ${KB_COLS[i-1]}">◀</button>`:''}${i<KB_COLS.length-1?`<button class="btn sm" data-api data-kb-mover="${t.idTarea}" data-estado="${KB_COLS[i+1]}" title="Mover a ${KB_COLS[i+1]}" aria-label="Mover ${safe(t.codigo)} a ${KB_COLS[i+1]}">▶</button>`:''}</span>`:'';
  return `<div class="tk" data-kb-id="${t.idTarea}" data-buscable${puede?' draggable="true"':''} aria-label="${safe(t.codigo)}: ${safe(t.titulo)}">
   <div class="m"><span class="mono">${safe(t.codigo)} · ${safe(t.codigoHistoria)}</span><span class="mono" title="Horas reales / estimadas">${kbH(t.horasReales)}/${kbH(t.estimacionHoras)} h</span></div>
   <div style="font-weight:600">${safe(t.titulo)}</div>
   <div class="m"><span class="row" style="gap:6px">${t.responsable?av(initials(t.responsable)):''}<span>${safe(t.responsable||'Sin responsable')}</span></span>${t.bloqueada?pill('Bloqueada','bad'):''}</div>
   <div class="m"><span class="hint" style="margin:0">${t.fechaEntrega?'Entrega '+fd(t.fechaEntrega.slice(0,10)):''}</span>${pill(safe(t.situacionEntrega),kbSit[t.situacionEntrega]||'mut')}</div>
   ${flechas?`<div class="row" style="justify-content:flex-end">${flechas}</div>`:''}</div>`}
function kbColumnas(ts){
  return `<div class="kan" data-kb>${KB_COLS.map(c=>{const xs=ts.filter(t=>t.estado===c);
    return `<div class="col" data-kb-col="${c}"><h4>${c}<span class="mono">${xs.length}</span></h4>${xs.map(kbCard).join('')||'<p class="hint" style="margin:4px">Sin tareas</p>'}</div>`}).join('')}</div>`}
function kbCarriles(ts){
  const hs=[...new Map(ts.map(t=>[t.idHistoria,t])).values()].sort((a,b)=>a.ordenBacklog-b.ordenBacklog);
  return hs.map(h=>{const xs=ts.filter(t=>t.idHistoria===h.idHistoria);
    return `<div class="card" style="padding:12px"><div class="row" style="justify-content:space-between;margin-bottom:8px"><b><span class="mono muted">${safe(h.codigoHistoria)}</span> ${safe(h.tituloHistoria)}</b><span class="hint">${xs.filter(t=>t.estado==='Finalizado').length} de ${xs.length} finalizadas</span></div>${kbColumnas(xs)}</div>`}).join('')}
function kbWip(){const m={};KB.tareas.filter(t=>t.estado==='En progreso'&&t.idResponsable).forEach(t=>{m[t.responsable]=(m[t.responsable]||0)+1});
  const llenos=Object.entries(m).filter(([,n])=>n>=KB_WIP);
  return llenos.length?`<div class="alert warn">⚠ <span>Límite WIP alcanzado: ${llenos.map(([n,c])=>`<b>${safe(n)}</b> (${c})`).join(', ')}. Para empezar otra tarea, primero hay que terminar una.</span></div>`:''}
function kbV(view){
  const crumb=view==='a'?'Gestión / <b>Tablero</b>':'Sprint actual / <b>Tablero</b>';
  if(!KB.idSprint)return kbEmpty(view,crumb);
  const sp=kbSprint(),ts=kbFiltradas(view),mias=KB.soloMias??(view==='c'),enCurso=sp.estado==='En curso';
  const resp=[...new Map(KB.tareas.filter(t=>t.idResponsable).map(t=>[t.idResponsable,t.responsable])).entries()];
  const hist=[...new Map(KB.tareas.map(t=>[t.idHistoria,t.codigoHistoria])).entries()];
  const total=KB.tareas.length,fin=KB.tareas.filter(t=>t.estado==='Finalizado').length;
  return shell(view,'hu08',`${safe(sp.nombreProyecto)} / <b>Tablero</b>`,`
  <div class="ph"><div><h1>Tablero · ${safe(sp.nombre)}</h1><p>${fd(sp.fechaInicio)} → ${fd(sp.fechaFin)} · ${safe(sp.estado)} · ${fin} de ${total} tareas finalizadas. ${enCurso?'Arrastra una tarjeta o usa sus flechas para cambiar su estado.':'El Sprint no está en curso: el tablero es de solo lectura.'}</p></div>
   ${KB.sprints.length>1?`<select class="in" data-kb-sprint aria-label="Sprint" style="width:auto">${KB.sprints.map(s=>`<option value="${s.idSprint}"${s.idSprint===KB.idSprint?' selected':''}>${safe(s.nombreProyecto)} · ${safe(s.nombre)} (${safe(s.estado)})</option>`).join('')}</select>`:''}</div>
  <div class="row" style="gap:12px;flex-wrap:wrap">
   <label class="row" style="gap:6px;cursor:pointer"><input type="checkbox" data-kb-f="mias"${mias?' checked':''}> Solo mis tareas</label>
   <select class="in" data-kb-f="resp" aria-label="Responsable" style="width:auto"${mias?' disabled':''}><option value="">Todos los responsables</option>${resp.map(([id,n])=>`<option value="${id}"${String(id)===KB.resp?' selected':''}>${safe(n)}</option>`).join('')}</select>
   <select class="in" data-kb-f="hist" aria-label="Historia" style="width:auto"><option value="">Todas las historias</option>${hist.map(([id,c])=>`<option value="${id}"${String(id)===KB.hist?' selected':''}>${safe(c)}</option>`).join('')}</select>
   <label class="row" style="gap:6px;cursor:pointer"><input type="checkbox" data-kb-f="agrupar"${KB.agrupar?' checked':''}> Agrupar por historia</label>
  </div>
  ${kbWip()}
  ${!KB.tareas.length?`<div class="card"><p class="hint" style="margin:0">Este Sprint todavía no tiene tareas. Se crean en la pantalla Tareas (HU-07).</p></div>`
    :!ts.length?`<div class="card"><p class="hint" style="margin:0">No hay tareas con estos filtros.</p></div>`
    :KB.agrupar?kbCarriles(ts):kbColumnas(ts)}
  <div class="alert info">ⓘ <span>Reglas: las columnas son Pendiente, En progreso, En revisión y Finalizado; mover una tarjeta cambia el estado de la tarea en la base; un miembro solo mueve sus propias tareas y el Scrum Master todas; máximo ${KB_WIP} tareas “En progreso” por persona; una tarea con impedimento sin resolver no se puede finalizar.</span></div>`)}
async function kbMover(id,estado){
  const t=KB.tareas.find(x=>x.idTarea===Number(id));if(!t||t.estado===estado)return;
  try{const msg=await KB_ACTIONS.mover({id:t.idTarea,estado});window._quiet=true;render();window._quiet=false;
    const c=document.querySelector(`#root .tk[data-kb-id="${t.idTarea}"]`);if(c){c.classList.add('landed');setTimeout(()=>c.classList.remove('landed'),500)}
    if(msg)toast(esc(msg),'ok')}
  catch(e){toast(esc(e.message),'warn');window._quiet=true;render();window._quiet=false}}
/* Arrastrar y soltar (solo tarjetas que el usuario puede mover) */
document.getElementById('root').addEventListener('dragstart',e=>{const t=e.target.closest&&e.target.closest('.tk[data-kb-id]');if(!t||cur!=='hu08'||!KB_ACTIONS)return;
  e.dataTransfer.setData('text/plain',t.dataset.kbId);e.dataTransfer.effectAllowed='move';t.classList.add('dragging')});
document.getElementById('root').addEventListener('dragend',e=>{const t=e.target.closest&&e.target.closest('.tk[data-kb-id]');if(t)t.classList.remove('dragging');
  document.querySelectorAll('#root [data-kb-col].over').forEach(c=>c.classList.remove('over'))});
document.getElementById('root').addEventListener('dragover',e=>{const c=e.target.closest&&e.target.closest('[data-kb-col]');if(!c||cur!=='hu08'||!KB_ACTIONS)return;e.preventDefault();c.classList.add('over')});
document.getElementById('root').addEventListener('dragleave',e=>{const c=e.target.closest&&e.target.closest('[data-kb-col]');if(c&&!c.contains(e.relatedTarget))c.classList.remove('over')});
document.getElementById('root').addEventListener('drop',e=>{const c=e.target.closest&&e.target.closest('[data-kb-col]');if(!c||cur!=='hu08'||!KB_ACTIONS)return;e.preventDefault();c.classList.remove('over');
  const id=e.dataTransfer.getData('text/plain');if(id)kbMover(id,c.dataset.kbCol)});
document.getElementById('root').addEventListener('click',e=>{const b=e.target.closest('button[data-kb-mover]');if(!b||b.disabled||cur!=='hu08'||!KB_ACTIONS)return;e.preventDefault();
  b.disabled=true;kbMover(b.dataset.kbMover,b.dataset.estado)});
document.getElementById('root').addEventListener('change',async e=>{if(cur!=='hu08'||!KB_ACTIONS)return;
  const s=e.target.closest('select[data-kb-sprint]');if(s){s.disabled=true;try{await KB_ACTIONS.sprint({id:s.value})}catch(err){toast(esc(err.message),'warn')}render();return}
  const f=e.target.closest('[data-kb-f]');if(!f)return;const k=f.dataset.kbF;
  if(k==='mias')KB.soloMias=f.checked;else if(k==='agrupar')KB.agrupar=f.checked;else KB[k]=f.value;
  window._quiet=true;render();window._quiet=false});
{const d8=S.hu08;
 S.hu08={...d8,c:()=>IS_DEMO?d8.c():kbV('c'),a:()=>IS_DEMO?d8.a():kbV('a')};}

/* ---------- HU-11 · Retrospectiva (conectada a la API) ----------
   - modo demo: se usan las pantallas de ejemplo de arriba;
   - con API: js/pages/retrospectiva.page.js llena RT y define RT_ACTIONS.
   El Scrum Master abre la retrospectiva de un Sprint en curso o cerrado; el equipo
   agrega aportes (qué salió bien, qué mejorar, ideas de acción); se acuerdan acciones
   con responsable y fecha límite; al cerrarla queda en solo lectura y se consulta el historial. */
let RT={live:true,loading:true,sprints:[],idSprint:null,items:[],acciones:[],anteriores:[],resumen:[]};
let RT_ACTIONS=null;
const RT_GESTION=/scrum|product owner|admin|superusuario/i.test(String(SESSION.rol||''));
const RT_COLS=[['positivo','Qué salió bien','sn-g','Ej.: Las dailies se hicieron a tiempo'],['mejora','Qué podemos mejorar','sn-a','Ej.: Estimamos de menos las tareas de base de datos'],['accion','Ideas de acción','sn-b','Ej.: Revisar los pull requests antes del almuerzo']];
const rtEst={Pendiente:'mut','En curso':'info',Cumplida:'ok'};
const rtSprint=()=>RT.sprints.find(s=>s.idSprint===RT.idSprint);
const rtH=n=>(Math.round(Number(n||0)*10)/10).toString();
function rtEmpty(view,crumb){
  const [ic,ti,tx]=RT.loading?['⏳','Cargando…','']
    :RT.error?['⚠','No se pudo cargar la retrospectiva',safe(RT.error)]
    :['🔁','Todavía no hay Sprints para retrospectiva','La retrospectiva se hace al final de un Sprint: aparece aquí cuando un Sprint está en curso o cerrado (HU-05).'];
  return shell(view,'hu11',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}
function rtResumen(){
  const P=RT.resumen.reduce((a,r)=>a+Number(r.horasPlanificadas),0),R=RT.resumen.reduce((a,r)=>a+Number(r.horasReales),0);
  const T=RT.resumen.reduce((a,r)=>a+r.tareas,0),F=RT.resumen.reduce((a,r)=>a+r.tareasFinalizadas,0),d=R-P;
  return `<div class="card"><div class="row" style="justify-content:space-between;gap:10px"><h3 style="margin:0">Resumen automático del Sprint</h3>${pill('Calculado por el sistema','acc')}</div>
  <p class="hint" style="margin:6px 0 12px">Sale de las tareas del Sprint (HU-07): nadie lo digita. El equipo solo explica las desviaciones.</p>
  <div class="grid g4" style="margin-bottom:12px">${[[rtH(P)+' h','Planificadas'],[rtH(R)+' h','Reales'],[(d>0?'+':'')+rtH(d)+' h','Desvío total'],[`${F} de ${T}`,'Tareas finalizadas']].map(k=>`<div class="card kpi"><div class="l">${k[1]}</div><div class="v">${k[0]}</div></div>`).join('')}</div>
  <div class="tw"><table><thead><tr><th>Integrante</th><th class="num">Planificadas</th><th class="num">Reales</th><th class="num">Desvío</th><th class="num">Tareas</th><th class="num">Impedimentos</th></tr></thead><tbody>
  ${RT.resumen.map(r=>{const dv=Number(r.horasReales)-Number(r.horasPlanificadas);return `<tr><td><div class="who-cell">${av(initials(r.nombre))}<span>${safe(r.nombre)} <span class="hint">· ${safe(r.rolProyecto)}</span></span></div></td><td class="num mono">${rtH(r.horasPlanificadas)} h</td><td class="num mono">${rtH(r.horasReales)} h</td><td class="num mono"${dv>0?' style="color:var(--amber);font-weight:700"':''}>${dv>0?'+':''}${rtH(dv)} h</td><td class="num mono">${r.tareasFinalizadas} / ${r.tareas}</td><td class="num mono">${r.impedimentos}</td></tr>`}).join('')||'<tr><td colspan="6"><p class="hint" style="margin:6px 0">El proyecto no tiene integrantes.</p></td></tr>'}
  </tbody></table></div></div>`}
function rtPuedeEstado(a){return PUEDE_SM||a.idResponsable===Number(SESSION.id)}
function rtEstadoCtl(a){return rtPuedeEstado(a)?`<select class="in" data-rt-estado="${a.idAccion}" aria-label="Estado de la acción" style="width:auto">${['Pendiente','En curso','Cumplida'].map(e=>`<option${e===a.estado?' selected':''}>${e}</option>`).join('')}</select>`:pill(safe(a.estado),rtEst[a.estado]||'mut')}
function rtAcciones(abierta){
  return `<div class="tw"><table><thead><tr><th>Acción acordada</th><th>Responsable</th><th>Fecha límite</th><th>Estado</th>${abierta&&PUEDE_SM?'<th></th>':''}</tr></thead><tbody>
  ${RT.acciones.map(a=>`<tr data-buscable><td><b>${safe(a.descripcion)}</b></td><td><div class="who-cell">${a.responsable?av(initials(a.responsable)):''}${safe(a.responsable||'—')}</div></td>
   <td class="mono"${a.vencida?' style="color:var(--red);font-weight:700"':''}>${fd(a.fechaLimite)}${a.vencida?' · vencida':''}</td><td>${rtEstadoCtl(a)}</td>
   ${abierta&&PUEDE_SM?`<td><button class="btn sm dan" data-api data-rt="quitarAccion" data-id="${a.idAccion}" aria-label="Eliminar acción">Eliminar</button></td>`:''}</tr>`).join('')
   ||`<tr><td colspan="5"><p class="hint" style="margin:6px 0">Todavía no hay acciones acordadas.${abierta&&PUEDE_SM?' Agrega al menos una antes de cerrar la retrospectiva.':''}</p></td></tr>`}
  </tbody></table></div>`}
function rtAnteriores(){if(!RT.anteriores.length)return '';
  return `<div class="card"><h3 style="margin:0 0 6px">Seguimiento de acciones anteriores</h3><p class="hint" style="margin:0 0 10px">Acciones de retrospectivas pasadas del proyecto que todavía no se cumplen.</p>
  <div class="tw"><table><thead><tr><th>Acción</th><th>Sprint</th><th>Responsable</th><th>Fecha límite</th><th>Estado</th></tr></thead><tbody>
  ${RT.anteriores.map(a=>`<tr><td>${safe(a.descripcion)}</td><td>${safe(a.nombreSprint)}</td><td>${safe(a.responsable||'—')}</td><td class="mono"${a.vencida?' style="color:var(--red);font-weight:700"':''}>${fd(a.fechaLimite)}</td><td>${rtEstadoCtl(a)}</td></tr>`).join('')}
  </tbody></table></div></div>`}
function rtNotas(abierta,puedeAportar){const yo=Number(SESSION.id);
  return `<div class="grid g3">${RT_COLS.map(([k,t,cls,ph])=>{const xs=RT.items.filter(i=>i.categoria===k);
   return `<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${t}</h3><span class="mono hint">${xs.length}</span></div>
    ${xs.map(i=>`<div class="sticky-note ${cls}" data-buscable><div>${safe(i.descripcion)}</div><div class="row" style="justify-content:space-between;margin-top:6px"><span class="hint" style="margin:0">${safe(i.nombre||'')}</span>${abierta&&(PUEDE_SM||i.idUsuario===yo)?`<button class="btn sm" data-api data-rt="quitarItem" data-id="${i.idItem}" aria-label="Quitar aporte" title="Quitar aporte">✕</button>`:''}</div></div>`).join('')||'<p class="hint" style="margin:0">Sin aportes todavía.</p>'}
    ${abierta&&puedeAportar?`<textarea class="in" data-rt-txt="${k}" maxlength="1000" placeholder="${ph}" aria-label="Nuevo aporte: ${t}"></textarea><button class="btn sm" data-api data-rt="agregarItem" data-cat="${k}" style="align-self:flex-start">Agregar</button>`:''}</div>`}).join('')}</div>`}
function rtHistorial(){
  return `<h3 style="margin:18px 0 8px">Historial de retrospectivas</h3><div class="tw"><table><thead><tr><th>Sprint</th><th>Proyecto</th><th>Estado</th><th class="num">Bien</th><th class="num">Mejorar</th><th class="num">Ideas</th><th class="num">Acciones</th><th></th></tr></thead><tbody>
  ${RT.sprints.map(s=>`<tr${s.idSprint===RT.idSprint?' style="background:var(--accent-soft)"':''}><td><b>${safe(s.nombreSprint)}</b><div class="hint" style="margin:2px 0 0">${fd(s.fechaInicio)} → ${fd(s.fechaFin)} · ${safe(s.estadoSprint)}</div></td><td>${safe(s.nombreProyecto)}</td>
   <td>${s.idRetro?pill(safe(s.estadoRetro),s.estadoRetro==='Abierta'?'info':'mut'):'<span class="hint">Sin retrospectiva</span>'}</td>
   <td class="num mono">${s.positivos}</td><td class="num mono">${s.mejoras}</td><td class="num mono">${s.ideas}</td><td class="num mono">${s.accionesCumplidas} / ${s.acciones}</td>
   <td>${s.idSprint===RT.idSprint?'<span class="hint">Viendo</span>':`<button class="btn sm" data-api data-rt="ver" data-id="${s.idSprint}">Ver</button>`}</td></tr>`).join('')}
  </tbody></table></div>`}
function rtV(view){
  const crumb=view==='a'?'Gestión / <b>Retrospectivas</b>':'Equipo / <b>Retrospectiva</b>';
  if(!RT.idSprint)return rtEmpty(view,crumb);
  const s=rtSprint(),abierta=s.estadoRetro==='Abierta',yo=Number(SESSION.id);
  const puedeAportar=RT_GESTION||RT.resumen.some(r=>r.idUsuario===yo);
  const botones=PUEDE_SM?(!s.idRetro?'<button class="btn pri" data-api data-rt="abrir">Abrir retrospectiva</button>':abierta?'<button class="btn" data-api data-rt="nuevaAccion">+ Agregar acción</button><button class="btn pri" data-api data-rt="cerrar">Cerrar retrospectiva</button>':''):'';
  return shell(view,'hu11',`${safe(s.nombreProyecto)} / <b>Retrospectiva</b>`,`
  <div class="ph"><div><h1>Retrospectiva · ${safe(s.nombreSprint)}</h1><p>${safe(s.nombreProyecto)} · Sprint ${safe(s.estadoSprint).toLowerCase()} (${fd(s.fechaInicio)} → ${fd(s.fechaFin)}).
   ${!s.idRetro?'':abierta?'Abierta: el equipo puede agregar aportes.':`Cerrada el ${fd(String(s.cerradaEn||'').slice(0,10))}: queda en solo lectura.`}</p></div>
   <div class="row">${RT.sprints.length>1?`<select class="in" data-rt-sprint aria-label="Sprint" style="width:auto">${RT.sprints.map(x=>`<option value="${x.idSprint}"${x.idSprint===RT.idSprint?' selected':''}>${safe(x.nombreProyecto)} · ${safe(x.nombreSprint)}${x.idRetro?' ('+safe(x.estadoRetro)+')':''}</option>`).join('')}</select>`:''}${botones}</div></div>
  ${!s.idRetro?`<div class="card"><h3 style="margin:0 0 6px">Este Sprint todavía no tiene retrospectiva</h3><p class="hint" style="margin:0">${PUEDE_SM?'Ábrela al final del Sprint para que el equipo registre qué salió bien, qué mejorar y las acciones para el siguiente.':'Cuando el Scrum Master la abra, aquí podrás agregar tus aportes.'}</p></div>`
   :`${s.estadoRetro==='Cerrada'?'<div class="alert info">ⓘ <span>Retrospectiva cerrada: los aportes y las acciones quedan en solo lectura. El responsable de cada acción (o el Scrum Master) puede seguir actualizando su estado.</span></div>':''}
   ${rtResumen()}${rtAnteriores()}${rtNotas(abierta,puedeAportar)}
   <div class="row" style="justify-content:space-between;margin-top:6px"><h3 style="margin:0">Acciones acordadas</h3><span class="hint">${s.accionesCumplidas} de ${s.acciones} cumplidas</span></div>${rtAcciones(abierta)}`}
  ${rtHistorial()}
  <div class="alert info">ⓘ <span>Reglas: la retrospectiva es de un Sprint en curso (por cerrar) o cerrado; cada acción tiene responsable y fecha límite; para cerrarla hace falta al menos un aporte y una acción; al cerrarla queda en solo lectura.</span></div>`)}
function formAccionRetro(){
  const hoy=hoyISO();
  const body=`${fld('desc','Acción acordada',`<textarea id="bl_desc" data-k="desc" class="in" maxlength="1000" placeholder="Ej.: Revisar los pull requests antes de las 12:00"></textarea>`,1)}
   ${fld('resp','Responsable',`<select id="bl_resp" data-k="resp" class="in"><option value="">Elige un integrante</option>${RT.resumen.map(r=>`<option value="${r.idUsuario}">${safe(r.nombre)} · ${safe(r.rolProyecto)}</option>`).join('')}</select>`,1).replace('class="f"','class="f half"')}
   ${fld('fecha','Fecha límite',`<input id="bl_fecha" data-k="fecha" type="date" class="in" min="${hoy}">`,1).replace('class="f"','class="f half"')}`;
  blModal('Agregar acción acordada',body,'Guardar acción',{
    validate:f=>{const e={},v=k=>f.querySelector(`[data-k="${k}"]`).value.trim();
      if(v('desc').length<5)e.desc='Describe la acción (al menos 5 caracteres).';
      if(!v('resp'))e.resp='Cada acción tiene un responsable.';
      if(!v('fecha'))e.fecha='Cada acción tiene una fecha límite.';else if(v('fecha')<hoy)e.fecha='La fecha límite no puede estar en el pasado.';
      return e},
    save:f=>rtRun('agregarAccion',{datos:{descripcion:f.querySelector('[data-k="desc"]').value.trim(),idResponsable:Number(f.querySelector('[data-k="resp"]').value),fechaLimite:f.querySelector('[data-k="fecha"]').value}})})}
async function rtRun(kind,p){
  try{const msg=await RT_ACTIONS[kind](p);window._quiet=true;render();window._quiet=false;if(msg)toast(esc(msg),'ok');return true}
  catch(e){toast(esc(e.message),'warn');return false}}
document.getElementById('root').addEventListener('click',async e=>{const b=e.target.closest('button[data-rt]');if(!b||b.disabled||cur!=='hu11'||!RT_ACTIONS)return;e.preventDefault();
  const k=b.dataset.rt,s=rtSprint();
  if(k==='nuevaAccion')return formAccionRetro();
  if(k==='abrir'&&!await askConfirm('Abrir retrospectiva',`Se abre la retrospectiva de ${s.nombreSprint}. El equipo podrá agregar qué salió bien, qué mejorar e ideas de acción.`,'Abrir'))return;
  if(k==='cerrar'&&!await askConfirm('Cerrar retrospectiva','Al cerrarla, los aportes y las acciones quedan en solo lectura. Solo se podrá seguir actualizando el estado de las acciones.','Cerrar'))return;
  if(k==='quitarAccion'&&!await askConfirm('Eliminar acción','La acción acordada se elimina de la retrospectiva.','Eliminar'))return;
  let p={};
  if(k==='ver')p={id:b.dataset.id};
  else if(k==='abrir')p={id:s.idSprint};
  else if(k==='cerrar')p={id:s.idRetro};
  else if(k==='quitarItem'||k==='quitarAccion')p={id:Number(b.dataset.id)};
  else if(k==='agregarItem'){const t=document.querySelector(`#root [data-rt-txt="${b.dataset.cat}"]`),v=t.value.trim();
    if(v.length<3){t.classList.add('err');toast('Escribe tu aporte (al menos 3 caracteres).','warn');t.focus();return}
    p={datos:{categoria:b.dataset.cat,descripcion:v}}}
  b.disabled=true;const prev=b.innerHTML;b.innerHTML='<span class="spinner"></span>';
  if(!await rtRun(k,p)&&b.isConnected){b.disabled=false;b.innerHTML=prev}});
document.getElementById('root').addEventListener('change',async e=>{if(cur!=='hu11'||!RT_ACTIONS)return;
  const s=e.target.closest('select[data-rt-sprint]');if(s){s.disabled=true;await rtRun('ver',{id:s.value});return}
  const x=e.target.closest('select[data-rt-estado]');if(x){x.disabled=true;if(!await rtRun('estadoAccion',{id:Number(x.dataset.rtEstado),estado:x.value})&&x.isConnected){x.disabled=false;window._quiet=true;render();window._quiet=false}}});
{const d11=S.hu11;
 S.hu11={...d11,c:()=>IS_DEMO?d11.c():rtV('c'),a:()=>IS_DEMO?d11.a():rtV('a')};}

/* ---------- HU-13 · Daily Scrum (conectada a la API) ----------
   - modo demo: se usan las pantallas de ejemplo de arriba;
   - con API: js/pages/daily.page.js llena DLY y define DLY_ACTIONS.
   El Scrum Master (o Administrador) programa la Daily del Sprint, elige el plan
   del día (A, B o C), la inicia, toma asistencia y guarda la minuta. Cada
   integrante responde las tres preguntas; un bloqueo crea un impedimento. */
let DLY={live:true,loading:true,sprints:[],idSprint:null,dailies:[],sel:null,actualizaciones:[],equipo:[],impedimentos:[],impError:null};
let DLY_ACTIONS=null;
const dlyBadge={'Programada':'mut','En curso':'info','Realizada':'ok','Cancelada':'warn'};
const DLY_PLAN={
 A:['Presencial','🏫','Reunión de pie frente al tablero, en el lugar y la hora de siempre.'],
 B:['Virtual','💻','Videollamada con el enlace fijo del equipo y el tablero compartido en pantalla.'],
 C:['Asincrónica','📝','Sin reunión: cada integrante responde las tres preguntas en Kadencia y el Scrum Master cierra la Daily.']};
const DLY_DIAS=[[1,'Lun'],[2,'Mar'],[3,'Mié'],[4,'Jue'],[5,'Vie'],[6,'Sáb'],[7,'Dom']];
const dlySprint=()=>DLY.sprints.find(s=>s.idSprint===DLY.idSprint);
const dlySel=()=>DLY.dailies.find(d=>d.idDaily===DLY.sel)||null;
const dlyDia=iso=>{const t=new Date(String(iso)+'T12:00:00');return isNaN(t)?'':t.toLocaleDateString('es-CR',{weekday:'long'})};
const mmss=s=>{s=Math.max(0,Math.floor(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
function dlyEmpty(view,crumb){
  const [ic,ti,tx]=DLY.loading?['⏳','Cargando…','']
    :DLY.error?['⚠','No se pudo cargar la Daily Scrum',safe(DLY.error)]
    :['🗓','Todavía no hay Sprints','Cuando el Scrum Master cree un Sprint (HU-05), aquí se programa su Daily Scrum.'];
  return shell(view,'hu13',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}
function dlySelect(){if(DLY.sprints.length<2)return '';
  return `<select class="in" data-dly-sprint aria-label="Sprint" style="width:auto">${DLY.sprints.map(s=>`<option value="${s.idSprint}"${s.idSprint===DLY.idSprint?' selected':''}>${safe(s.nombreProyecto)} · ${safe(s.nombre)} (${safe(s.estado)})</option>`).join('')}</select>`}
const dlyPlanBox=p=>{const x=DLY_PLAN[p]||DLY_PLAN.A;return `<div class="plan on mini"><span class="plan-tag p${p}">Plan ${p}</span><h4>${x[1]} ${x[0]}</h4><p>${x[2]}</p></div>`};
/* Tarjeta de la Daily elegida: datos, plan del día y acciones del Scrum Master */
function dlyCard(d,sp){
  const hoy=hoyISO(),esHoy=d.fecha===hoy,cerrado=sp.estado==='Cerrado';
  const acts=[];
  if(PUEDE_SM&&!cerrado){
    if(d.estado==='Programada'){
      if(esHoy&&d.plan!=='C')acts.push(`<button class="btn pri" data-api data-dly="iniciar">▶ Iniciar Daily</button>`);
      if(d.plan==='C'&&d.fecha<=hoy)acts.push(`<button class="btn pri" data-api data-dly="finalizar">Cerrar Daily asincrónica</button>`);
      acts.push(`<button class="btn" data-api data-dly="editar">Cambiar plan u hora</button>`,`<button class="btn dan" data-api data-dly="cancelar">Cancelar</button>`);
    }
    if(d.estado==='En curso')acts.push(`<button class="btn pri" data-api data-dly="finalizar">Finalizar y guardar minuta</button>`);
  }
  const yo=Number(SESSION.id),mio=DLY.equipo.find(m=>m.idUsuario===yo);
  if(mio&&!cerrado&&d.estado==='Programada'&&d.fecha>=hoy)acts.push(mio.avisoAusencia?`<button class="btn" data-api data-dly="retirar">Sí podré asistir</button>`:`<button class="btn" data-api data-dly="ausencia">No podré asistir</button>`);
  const miAviso=mio&&mio.avisoAusencia&&d.estado==='Programada'?`<div class="alert warn" style="margin:0">ⓘ <span>Avisaste que no podrás asistir: <b>${safe(mio.motivoAusencia||'')}</b>. Si puedes, responde igual las tres preguntas.</span></div>`:'';
  const vivo=d.estado==='En curso'?`<div class="card live" style="margin:0"><div class="row" style="justify-content:space-between;gap:12px"><div><span class="pill p-bad pulse">En vivo</span> <b style="margin-left:6px">Tiempo de la reunión</b></div><span class="timer mono" id="dlyTimer">${mmss(d.segundosEnCurso||0)}</span></div><p class="hint" style="margin:8px 0 0">Máximo ${d.duracionMin} minutos. Los temas largos se conversan después de la Daily.</p></div>`:'';
  const cierre=d.estado==='Realizada'?`<div class="alert ok" style="margin:0">✓ <span><b>Minuta:</b> ${safe(d.minuta||'')}<br><span class="hint">Asistieron ${d.asistentes} de ${d.totalEquipo}${d.duracionReal!=null?` · duró ${d.duracionReal} min${d.duracionReal>d.duracionMin?` (se pasó ${d.duracionReal-d.duracionMin} min)`:''}`:' · asincrónica'} · ${d.impedimentosNuevos} impedimento${d.impedimentosNuevos===1?'':'s'} nuevo${d.impedimentosNuevos===1?'':'s'}</span></span></div>`
    :d.estado==='Cancelada'?`<div class="alert warn" style="margin:0">ⓘ <span>${safe(d.minuta||'Cancelada')}</span></div>`:'';
  return `<div class="card"><div class="grid g21" style="align-items:start">
   <div style="display:flex;flex-direction:column;gap:12px">
    <div class="row" style="justify-content:space-between;gap:8px;align-items:flex-start"><div><h3 style="margin:0">Daily del ${fd(d.fecha)}${esHoy?' · hoy':''}</h3><p class="hint" style="margin:4px 0 0"><span style="text-transform:capitalize">${dlyDia(d.fecha)}</span> · ${safe(d.hora)} · máximo ${d.duracionMin} min${d.facilitador?' · facilita '+safe(d.facilitador):''}</p></div>${pill(safe(d.estado),dlyBadge[d.estado]||'mut')}</div>
    ${vivo}${cierre}${miAviso}
    <div class="row" style="gap:16px"><span class="hint"><b>${d.actualizaciones} de ${d.totalEquipo}</b> respondieron las tres preguntas</span>${d.impedimentosNuevos&&d.estado!=='Realizada'?`<span class="hint"><b>${d.impedimentosNuevos}</b> impedimento${d.impedimentosNuevos===1?'':'s'} reportado${d.impedimentosNuevos===1?'':'s'} hoy</span>`:''}${d.ausencias&&d.estado!=='Realizada'?`<span class="hint"><b>${d.ausencias}</b> avis${d.ausencias===1?'ó':'aron'} que no ${d.ausencias===1?'podrá':'podrán'} asistir${PUEDE_SM&&d.estado==='Programada'&&d.plan==='A'?' · ¿conviene pasar al Plan B o C?':''}</span>`:''}</div>
    ${acts.length?`<div class="row">${acts.join('')}</div>`:''}
   </div>
   ${dlyPlanBox(d.plan)}
  </div></div>`}
/* Formulario de las tres preguntas (solo integrantes del proyecto, solo la Daily de hoy) */
function dlyMiForm(d){
  const yo=Number(SESSION.id),mia=DLY.actualizaciones.find(a=>a.idUsuario===yo),miembro=DLY.equipo.some(e=>e.idUsuario===yo);
  if(!miembro)return PUEDE_SM?'':`<div class="card"><h3>Mi actualización</h3><p class="hint" style="margin:0">Solo los integrantes del proyecto responden la Daily.</p></div>`;
  const abierta=['Programada','En curso'].includes(d.estado)&&d.fecha===hoyISO()&&dlySprint()?.estado!=='Cerrado';
  if(!abierta)return mia?'':`<div class="card"><h3>Mi actualización</h3><p class="hint" style="margin:0">${d.fecha===hoyISO()?'Esta Daily ya no recibe respuestas.':'Solo se responde la Daily de hoy.'}</p></div>`;
  return `<div class="card"><h3>Mi actualización</h3>${mia?`<div class="alert ok" style="margin-bottom:12px">✓ <span>Ya enviaste tu actualización. Puedes corregirla mientras la Daily no termine.</span></div>`:''}
   <div class="fg">
    <div class="f"><label for="dq1">1. ¿Qué terminé desde la última Daily? <span class="req">*</span></label><textarea id="dq1" class="in" maxlength="2000" placeholder="Ej.: Terminé la tarea T-03 del login">${mia?safe(mia.queTermine):''}</textarea><span class="hint err" data-err="dq1" hidden></span></div>
    <div class="f"><label for="dq2">2. ¿Qué haré hoy? <span class="req">*</span></label><textarea id="dq2" class="in" maxlength="2000" placeholder="Ej.: Empiezo la pantalla de proyectos (T-05)">${mia?safe(mia.queHareHoy):''}</textarea><span class="hint err" data-err="dq2" hidden></span></div>
    <div class="f"><label for="dq3">3. ¿Tengo algún impedimento?</label><textarea id="dq3" class="in" maxlength="2000" placeholder="Escribe «Ninguno» o describe el bloqueo">${mia&&mia.impedimento?safe(mia.impedimento):''}</textarea><span class="hint">Si describes un bloqueo, se crea un impedimento para el Scrum Master: lo verás con su estado más abajo y en <a href="${PAGES.hu09}">Impedimentos</a>.</span></div>
    <div class="row" style="justify-content:flex-end"><button class="btn pri" data-api data-dly="enviar">${mia?'Corregir actualización':'Enviar actualización'}</button></div>
   </div></div>`}
/* Respuestas del equipo para la Daily elegida */
function dlyUpdates(d){
  if(!DLY.equipo.length)return `<p class="hint" style="margin:0">El proyecto todavía no tiene integrantes.</p>`;
  return `<div class="upd">${DLY.equipo.map(m=>{const a=DLY.actualizaciones.find(x=>x.idUsuario===m.idUsuario);
    const asis=m.asistio===true?pill('Asistió','ok'):m.asistio===false?pill('No asistió','mut'):m.avisoAusencia?pill('Avisó ausencia','warn'):'';
    const motivo=m.avisoAusencia&&m.motivoAusencia?`<p class="hint" style="margin:6px 0 0"><b>No podrá asistir:</b> ${safe(m.motivoAusencia)}</p>`:'';
    if(!a)return `<div class="upd-i pend" data-buscable><div class="row" style="gap:8px">${av(initials(m.nombre))}<b style="flex:1">${safe(m.nombre)}</b>${asis}${pill('Sin responder','mut')}</div><p class="hint" style="margin:6px 0 0">${safe(m.rolProyecto)}</p>${motivo}</div>`;
    return `<div class="upd-i" data-buscable><div class="row" style="gap:8px">${av(initials(m.nombre))}<b style="flex:1">${safe(m.nombre)}</b>${asis}${pill(a.impedimento?'Con impedimento':'Sin impedimentos',a.impedimento?'warn':'ok')}</div>
     <dl><dt>Desde la última Daily</dt><dd>${safe(a.queTermine)}</dd><dt>Hoy</dt><dd>${safe(a.queHareHoy)}</dd>${a.impedimento?`<dt>Impedimento</dt><dd>${safe(a.impedimento)}${dlyImpTag(dlyImpDe(m,a,d))}</dd>`:''}</dl>${motivo}</div>`}).join('')}</div>`}
/* Calendario e historial de dailies del Sprint */
function dlyTabla(){
  const hoy=hoyISO();
  const rows=DLY.dailies.map(d=>`<tr${d.idDaily===DLY.sel?' style="background:var(--accent-soft)"':''}>
    <td class="mono" style="white-space:nowrap">${fd(d.fecha)}${d.fecha===hoy?' <b>· hoy</b>':''}<div class="hint" style="margin:2px 0 0;text-transform:capitalize">${dlyDia(d.fecha)}</div></td>
    <td class="mono">${safe(d.hora)}</td>
    <td><span class="plan-tag p${d.plan}">Plan ${d.plan}</span> <span class="hint">${(DLY_PLAN[d.plan]||[''])[0]}</span></td>
    <td>${pill(safe(d.estado),dlyBadge[d.estado]||'mut')}</td>
    <td class="num mono">${d.actualizaciones} / ${d.totalEquipo}</td>
    <td class="num mono">${d.estado==='Realizada'?`${d.asistentes} / ${d.totalEquipo}`:d.ausencias?`<span class="hint">${d.ausencias} aviso${d.ausencias===1?'':'s'}</span>`:'—'}</td>
    <td class="num mono">${d.duracionReal!=null?`<span${d.duracionReal>d.duracionMin?' style="color:var(--amber);font-weight:700"':''}>${d.duracionReal} min</span>`:'—'}</td>
    <td class="num mono">${d.impedimentosNuevos}</td>
    <td>${d.idDaily===DLY.sel?'<span class="hint">Viendo</span>':`<button class="btn sm" data-api data-dly="ver" data-id="${d.idDaily}">Ver</button>`}</td></tr>`).join('');
  return `<div class="tw"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Plan</th><th>Estado</th><th class="num">Respuestas</th><th class="num">Asistencia</th><th class="num">Duración</th><th class="num">Impedimentos</th><th></th></tr></thead><tbody>
   ${rows||`<tr><td colspan="9"><p class="hint" style="margin:6px 0">Este Sprint todavía no tiene dailies.${PUEDE_SM?' Prográmalas con “Programar Daily”.':''}</p></td></tr>`}</tbody></table></div>`}
function dlyV(view){
  const crumb=view==='a'?'Gestión / <b>Daily Scrum</b>':'Equipo / <b>Daily Scrum</b>';
  if(!DLY.idSprint)return dlyEmpty(view,crumb);
  const sp=dlySprint(),d=dlySel(),cerrado=sp.estado==='Cerrado';
  if(d&&d.estado==='En curso'&&d.segundosEnCurso!=null)setTimeout(()=>dlyTimer(d),0);
  return shell(view,'hu13',`${safe(sp.nombreProyecto)} / <b>Daily Scrum</b>`,`
  <div class="ph"><div><h1>Daily Scrum</h1><p>${safe(sp.nombre)} · ${fd(sp.fechaInicio)} → ${fd(sp.fechaFin)} · ${safe(sp.estado)}. Reunión diaria de máximo 15 minutos, siempre a la misma hora.</p></div>
   <div class="row">${dlySelect()}${PUEDE_SM&&!cerrado?'<button class="btn pri" data-api data-dly="programar">Programar Daily</button>':''}</div></div>
  ${d?dlyCard(d,sp):`<div class="card"><h3 style="margin:0 0 6px">Sin dailies programadas</h3><p class="hint" style="margin:0">${PUEDE_SM&&!cerrado?'Programa la Daily del Sprint: hora, duración, días y plan. Se crea una Daily por cada día elegido hasta el fin del Sprint.':'Cuando el Scrum Master programe la Daily de este Sprint, la verás aquí.'}</p></div>`}
  ${d?`<div class="grid g12" style="align-items:start">${dlyMiForm(d)}<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h3 style="margin:0">Actualizaciones del equipo</h3><span class="hint">${d.actualizaciones} de ${d.totalEquipo} integrantes</span></div>${dlyUpdates(d)}</div></div>`:''}
  ${dlyImpPanel(sp)}
  <h3 style="margin:18px 0 8px">Dailies del Sprint</h3>${dlyTabla()}
  <div class="alert info">ⓘ <span>Reglas: la Daily dura de 5 a 15 minutos y se programa a la misma hora; siempre tiene un plan activo (A presencial, B virtual o C asincrónica); cada integrante responde las tres preguntas y un bloqueo crea un impedimento; al finalizar se guarda la minuta con asistencia, duración e impedimentos.</span></div>`)}
/* Cronómetro de la Daily en curso (render() lo detiene al redibujar) */
function dlyTimer(d){clearInterval(window._dailyTimer);
  const base=(d.segundosEnCurso||0)+(DLY.cargadoEn?(Date.now()-DLY.cargadoEn)/1000:0),t0=Date.now(),max=d.duracionMin*60;let avisado=false;
  const tick=()=>{const el=document.getElementById('dlyTimer');if(!el){clearInterval(window._dailyTimer);return}
    const s=base+(Date.now()-t0)/1000;el.textContent=mmss(s);el.classList.toggle('over',s>max);
    if(!avisado&&s>=max-120&&s<max){avisado=true;toast('Quedan 2 minutos de Daily','warn')}};
  tick();window._dailyTimer=setInterval(tick,1000)}
/* Formularios */
const dlyPlanRadios=sel=>`<div class="plans" style="grid-template-columns:repeat(3,minmax(0,1fr))">${Object.entries(DLY_PLAN).map(([k,p])=>`<label class="plan${k===sel?' on':''}" style="cursor:pointer"><span class="row" style="gap:6px"><input type="radio" name="dlyPlan" value="${k}"${k===sel?' checked':''}><span class="plan-tag p${k}">Plan ${k}</span></span><h4>${p[1]} ${p[0]}</h4></label>`).join('')}</div>`;
function dlyPlanSync(f){f.querySelectorAll('input[name=dlyPlan]').forEach(r=>r.onchange=()=>f.querySelectorAll('label.plan').forEach(l=>l.classList.toggle('on',l.querySelector('input').checked)))}
function dlyValidarBase(f,e){const h=f.querySelector('[data-k="hora"]').value,du=Number(f.querySelector('[data-k="duracion"]').value);
  if(!/^\d{2}:\d{2}$/.test(h))e.hora='Indica la hora de la Daily.';
  if(!Number.isInteger(du)||du<5||du>15)e.duracion='La Daily dura entre 5 y 15 minutos.';return e}
function formProgramar(){
  const ref=DLY.dailies.find(d=>d.estado==='Programada')||DLY.dailies[0];
  const body=`
   <p class="hint" style="margin:0 0 4px">Se crea una Daily por cada día elegido, desde hoy (o el inicio del Sprint) hasta el fin del Sprint, siempre a la misma hora. Las que ya estaban programadas toman la nueva hora y duración.</p>
   ${fld('hora','Hora',`<input id="bl_hora" data-k="hora" type="time" class="in" value="${safe(ref?ref.hora:'08:30')}">`,1).replace('class="f"','class="f half"')}
   ${fld('duracion','Duración máxima (minutos)',`<input id="bl_duracion" data-k="duracion" type="number" min="5" max="15" class="in" value="${ref?ref.duracionMin:15}">`,1).replace('class="f"','class="f half"')}
   <div class="f" data-f="dias"><label>Días de la semana <span class="req">*</span></label><div class="row" style="gap:12px">${DLY_DIAS.map(([n,t])=>`<label class="chk"><input type="checkbox" data-dia value="${n}"${n<=5?' checked':''}> ${t}</label>`).join('')}</div><span class="hint err" data-err="dias" hidden></span></div>
   <div class="f"><label>Plan para los días nuevos <span class="req">*</span></label>${dlyPlanRadios('A')}<span class="hint">Luego puedes cambiar el plan de un día en particular con “Cambiar plan u hora”.</span></div>`;
  blModal('Programar Daily Scrum',body,'Programar',{
    validate:f=>{const e=dlyValidarBase(f,{});if(!f.querySelectorAll('[data-dia]:checked').length)e.dias='Elige al menos un día.';return e},
    save:f=>dlyRun('programar',{datos:{hora:f.querySelector('[data-k="hora"]').value,duracionMin:Number(f.querySelector('[data-k="duracion"]').value),
      plan:f.querySelector('input[name=dlyPlan]:checked').value,dias:[...f.querySelectorAll('[data-dia]:checked')].map(c=>Number(c.value))}})});
  dlyPlanSync(document.getElementById('fmodal'))}
function formEditarDaily(d){
  const body=`
   <p class="hint" style="margin:0 0 4px">Daily del ${fd(d.fecha)}. Si el Plan A no se puede (alguien no llega, no hay aula, feriado...), activa el B o el C.</p>
   ${fld('hora','Hora',`<input id="bl_hora" data-k="hora" type="time" class="in" value="${safe(d.hora)}">`,1).replace('class="f"','class="f half"')}
   ${fld('duracion','Duración máxima (minutos)',`<input id="bl_duracion" data-k="duracion" type="number" min="5" max="15" class="in" value="${d.duracionMin}">`,1).replace('class="f"','class="f half"')}
   <div class="f"><label>Plan del día <span class="req">*</span></label>${dlyPlanRadios(d.plan)}</div>`;
  blModal('Cambiar plan u hora',body,'Guardar cambios',{
    validate:f=>dlyValidarBase(f,{}),
    save:f=>dlyRun('editar',{id:d.idDaily,datos:{hora:f.querySelector('[data-k="hora"]').value,duracionMin:Number(f.querySelector('[data-k="duracion"]').value),plan:f.querySelector('input[name=dlyPlan]:checked').value}})});
  dlyPlanSync(document.getElementById('fmodal'))}
function formCancelarDaily(d){
  blModal(`Cancelar Daily del ${fd(d.fecha)}`,fld('motivo','Motivo',`<textarea id="bl_motivo" data-k="motivo" class="in" maxlength="500" placeholder="Ej.: feriado, examen, el equipo no tiene clases"></textarea>`,1),'Cancelar Daily',{
    validate:f=>f.querySelector('[data-k="motivo"]').value.trim()?{}:{motivo:'Escribe el motivo de la cancelación.'},
    save:f=>dlyRun('cancelar',{id:d.idDaily,motivo:f.querySelector('[data-k="motivo"]').value.trim()})},true)}
function formFinalizarDaily(d){
  const asinc=d.estado==='Programada'&&d.plan==='C';
  const marcado=m=>m.asistio===true||(m.asistio==null&&m.envioActualizacion&&!m.avisoAusencia);
  const body=`
   ${asinc?'<p class="hint" style="margin:0 0 4px">Daily asincrónica: marca a quienes respondieron en Kadencia.</p>':''}
   <div class="f" data-f="asistentes"><label>Asistencia</label><div class="grid g2" style="gap:8px">${DLY.equipo.map(m=>`<label class="chk"><input type="checkbox" data-asis value="${m.idUsuario}"${marcado(m)?' checked':''}> ${safe(m.nombre)} <span class="hint">· ${safe(m.rolProyecto)}${m.envioActualizacion?' · respondió':''}${m.avisoAusencia?' · avisó que no llega':''}</span></label>`).join('')||'<span class="hint">El proyecto no tiene integrantes.</span>'}</div></div>
   ${fld('minuta','Minuta',`<textarea id="bl_minuta" data-k="minuta" class="in" rows="5" placeholder="Temas tratados, acuerdos y cómo se van a atender los impedimentos"></textarea>`,1)}
   <p class="hint">Al guardar, la Daily queda “Realizada” con la asistencia, la duración y los impedimentos del día.</p>`;
  blModal(asinc?`Cerrar Daily asincrónica del ${fd(d.fecha)}`:`Finalizar Daily del ${fd(d.fecha)}`,body,'Guardar minuta',{
    validate:f=>f.querySelector('[data-k="minuta"]').value.trim()?{}:{minuta:'Escribe la minuta: los acuerdos y lo más importante.'},
    save:f=>dlyRun('finalizar',{id:d.idDaily,asistentes:[...f.querySelectorAll('[data-asis]:checked')].map(c=>Number(c.value)),minuta:f.querySelector('[data-k="minuta"]').value.trim()})})}
function formAusencia(d){
  blModal(`No podré asistir · Daily del ${fd(d.fecha)}`,`<p class="hint" style="margin:0 0 4px">El Scrum Master verá tu aviso con tiempo. Si varios no pueden llegar, puede pasar la Daily al Plan B (virtual) o C (asincrónica).</p>
   ${fld('motivo','Motivo',`<textarea id="bl_motivo" data-k="motivo" class="in" maxlength="300" placeholder="Ej.: cita médica, choque con un examen, problema de transporte"></textarea>`,1)}`,'Enviar aviso',{
    validate:f=>f.querySelector('[data-k="motivo"]').value.trim()?{}:{motivo:'Escribe el motivo, aunque sea corto.'},
    save:f=>dlyRun('ausencia',{id:d.idDaily,motivo:f.querySelector('[data-k="motivo"]').value.trim()})},true)}
async function dlyRun(kind,p){
  try{
    const msg=await DLY_ACTIONS[kind](p);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg),kind==='cancelar'?'info':'ok');
    return true;
  }catch(e){toast(esc(e.message),'warn');return false}
}
document.getElementById('root').addEventListener('click',async e=>{const b=e.target.closest('button[data-dly]');if(!b||b.disabled||cur!=='hu13'||!DLY_ACTIONS)return;e.preventDefault();
  const k=b.dataset.dly,d=dlySel();
  if(k==='programar')return formProgramar();
  if(k==='ver'){b.disabled=true;return dlyRun('ver',{id:b.dataset.id})}
  if(!d)return;
  if(k==='editar')return formEditarDaily(d);
  if(k==='cancelar')return formCancelarDaily(d);
  if(k==='finalizar')return formFinalizarDaily(d);
  if(k==='ausencia')return formAusencia(d);
  if(k==='iniciar'&&!await askConfirm('Iniciar Daily',`Empieza la Daily del ${fd(d.fecha)} con el Plan ${d.plan} (${(DLY_PLAN[d.plan]||[''])[0].toLowerCase()}). El cronómetro cuenta hasta ${d.duracionMin} minutos.`,'Iniciar'))return;
  if(k==='enviar'){const g=id=>document.getElementById(id),q1=g('dq1').value.trim(),q2=g('dq2').value.trim(),q3=g('dq3').value.trim();
    const err=(id,t)=>{const h=document.querySelector(`[data-err="${id}"]`);g(id).classList.toggle('err',!!t);if(h){h.textContent=t||'';h.hidden=!t;h.style.display=t?'block':'none'}};
    err('dq1',q1?'':'Cuéntale al equipo qué terminaste.');err('dq2',q2?'':'Indica en qué vas a trabajar hoy.');if(!q1||!q2)return;
    b.disabled=true;const prev=b.innerHTML;b.innerHTML='<span class="spinner"></span>';
    if(!await dlyRun('enviar',{id:d.idDaily,datos:{queTermine:q1,queHareHoy:q2,impedimento:q3}})&&b.isConnected){b.disabled=false;b.innerHTML=prev}return}
  b.disabled=true;const prev=b.innerHTML;b.innerHTML='<span class="spinner"></span>';
  if(!await dlyRun(k,{id:d.idDaily})&&b.isConnected){b.disabled=false;b.innerHTML=prev}});
document.getElementById('root').addEventListener('change',async e=>{const s=e.target.closest('select[data-dly-sprint]');if(!s||cur!=='hu13'||!DLY_ACTIONS)return;
  s.disabled=true;await dlyRun('sprint',{id:s.value});});
{const d13=S.hu13;
 S.hu13={...d13,c:()=>IS_DEMO?d13.c():dlyV('c'),a:()=>IS_DEMO?d13.a():dlyV('a')};}

/* ===== HU-14 Sprint Review ===== */
S.hu14={t:'Sprint Review',hu:'Como equipo, quiero demostrar el incremento del Sprint y recibir retroalimentación del cliente para decidir qué se acepta y qué vuelve al backlog.',resp:'Equipo · requerimiento adicional',
c:()=>shell('s','hu14','Portal de Matrícula CUC / <b>Sprint Review</b>',`
 <div class="ph"><div><h1>Sprint Review · Sprint 3</h1><p>Viernes 16/10/2026 · 1:00 p. m. · Laboratorio 3 · CUC. Revisa lo que el equipo entrega y deja tu opinión.</p></div>${pill('Programada','info')}</div>
 <div class="alert info">ⓘ <span>Vista del Stakeholder: solo ve el incremento, su estado y puede opinar; no edita backlog, tareas ni tablero.</span></div>
 <div class="grid g21"><div class="card"><h3>Incremento a demostrar</h3><div class="list">${STORIES.slice(0,5).map(s=>{const [d,n]=revProg(s);return `<div style="align-items:flex-start"><span class="mono muted">${s[0]}</span><div style="flex:1"><div style="font-weight:600">${shortHu(s)}</div><div class="hint">${d} de ${n} tareas finalizadas · ${s[3]} pts</div></div>${d===n?pill('Lista para demostrar','ok'):pill('En desarrollo','warn')}</div>`}).join('')}</div></div>
 <div class="card"><h3>Mi retroalimentación</h3><div class="fg"><div class="f"><label for="rv1">Historia</label><select id="rv1" class="in">${STORIES.slice(0,5).map(s=>`<option>${s[0]} · ${shortHu(s)}</option>`).join('')}</select></div><div class="f"><label for="rv2">Valoración</label><select id="rv2" class="in"><option>Cumple lo esperado</option><option>Cumple parcialmente</option><option>No cumple</option></select></div><div class="f"><label for="rv3">Comentario</label><textarea id="rv3" class="in" placeholder="¿Qué te gustó y qué cambiarías?"></textarea></div><div class="row" style="justify-content:flex-end"><button class="btn pri">Enviar retroalimentación</button></div></div></div></div>
 <div class="card"><h3>Retroalimentación del Sprint 2</h3>${fbList()}</div>`),
a:()=>shell('a','hu14','Portal de Matrícula CUC / <b>Sprint Review</b>',`
 <div class="ph"><div><h1>Sprint Review · Sprint 3</h1><p>Demostración del incremento. El Product Owner acepta o rechaza cada historia; las rechazadas vuelven al Product Backlog.</p></div><div class="row"><button class="btn">Exportar acta</button><button class="btn pri">Cerrar Review</button></div></div>
 <div class="tw"><table><thead><tr><th>Historia</th><th class="num">Pts</th><th>Tareas</th><th>Evidencia de criterios</th><th>Decisión del PO</th><th></th></tr></thead><tbody>
 ${STORIES.slice(0,5).map(s=>{const [d,n]=revProg(s),ev={'PM-01':'3 de 3','PM-02':'1 de 3'}[s[0]]||'0 de 3';return `<tr><td><span class="mono muted">${s[0]}</span><div style="font-weight:600">${shortHu(s)}</div></td><td class="num mono">${s[3]}</td><td>${d} de ${n} finalizadas</td><td>${ev} con evidencia</td><td>${pill('Pendiente','mut').replace('class="pill','class="pill dec')}</td><td><div class="row" style="flex-wrap:nowrap"><button class="btn sm">Aceptar</button><button class="btn sm dan">Rechazar</button></div></td></tr>`}).join('')}</tbody></table></div>
 <div class="grid g2"><div class="card"><h3>Definition of Done · PM-01</h3>${DOD.map(d=>`<label class="chk" style="margin-bottom:6px"><i class="on">✓</i>${d}</label>`).join('')}<div class="alert ok" style="margin-top:8px">✓ <span>Cumple el DoD: puede aceptarse.</span></div></div>
 <div class="card"><h3>Retroalimentación recibida</h3>${fbList()}</div></div>`),
nc:'El Stakeholder ve el incremento que se demostrará, qué historias están listas y deja su retroalimentación por historia con una valoración.',
na:'El Scrum Master conduce la Review: el Product Owner acepta o rechaza cada historia según sus criterios, evidencia y la Definition of Done. Las rechazadas regresan al Product Backlog y se registra la retroalimentación del cliente.',
crit:['Solo se acepta una historia con todas sus tareas finalizadas.','La aceptación exige evidencia de los criterios y cumplir la Definition of Done.','Una historia rechazada regresa al Product Backlog.','La retroalimentación queda registrada con usuario, historia y fecha.']};

/* ===== HU-15 Refinamiento ===== */
S.hu15={t:'Refinamiento del backlog',hu:'Como equipo, quiero refinar las historias del Product Backlog para que estén listas antes de entrar a un Sprint.',resp:'Equipo · requerimiento adicional',
c:()=>shell('c','hu15','Portal de Matrícula CUC / <b>Refinamiento</b>',`
 <div class="ph"><div><h1>Refinamiento del backlog</h1><p>Historias que el equipo todavía ajusta antes de poder entrar a un Sprint.</p></div>${pill('Próxima sesión: jueves 15/10 · 3:00 p. m.','acc')}</div>
 <div class="tw"><table><thead><tr><th>ID</th><th>Historia</th><th class="num">Pts</th><th>Estado</th><th>Qué falta</th></tr></thead><tbody>
 ${STORIES.filter(s=>['Lista','Nueva','En refinamiento'].includes(s[4])).map(s=>`<tr><td class="mono">${s[0]}</td><td style="min-width:240px">${s[1]}</td><td class="num mono">${s[3]}</td><td>${pill(s[4],sBadge[s[4]])}</td><td>${s[4]==='Nueva'?'Criterios de aceptación y estimación definitiva':'Nada: puede entrar a un Sprint'}</td></tr>`).join('')}</tbody></table></div>`),
a:()=>shell('a','hu15','Portal de Matrícula CUC / <b>Refinamiento</b>',`
 <div class="ph"><div><h1>Refinamiento del backlog</h1><p>Sesión del jueves 15/10 · 3:00 p. m. Se ajustan prioridad, estimación y criterios.</p></div><button class="btn pri">Guardar refinamiento</button></div>
 <div class="grid g2"><div class="card"><h3>Refinar PM-08 · Consultar historial académico</h3><div class="fg">
  <div class="grid g3"><div class="f"><label for="rf1">Prioridad</label><select id="rf1" class="in"><option>Baja</option></select></div><div class="f"><label for="rf2">Estimación (pts)</label><select id="rf2" class="in"><option>8</option></select></div><div class="f"><label for="rf3">Estado</label><select id="rf3" class="in"><option>Lista</option></select></div></div>
  <div class="f"><label>Criterios de aceptación</label><div class="row" style="flex-wrap:nowrap"><input class="in err" value="" placeholder="Ej.: El historial muestra cursos, notas y periodo." aria-label="Criterio"></div><span class="hint err">Una historia sin criterios de aceptación no puede pasar a “Lista”.</span><button class="btn sm" style="align-self:flex-start">+ Agregar criterio</button></div>
  <div class="row" style="justify-content:flex-end"><button class="btn">Cancelar</button><button class="btn pri">Guardar refinamiento</button></div></div></div>
 <div class="card"><h3>Acuerdos de la sesión anterior</h3><div class="list">${['PM-07 se re-estimó de 8 a 13 pts.','PM-04 pasó a “Lista” con 3 criterios.','PM-09 se agregó al backlog como “Lista”.'].map(t=>`<div>${pill('✓','ok')}<span>${t}</span></div>`).join('')}</div></div></div>`),
nc:'El equipo consulta qué historias siguen en refinamiento y qué les falta para poder entrar a un Sprint.',
na:'En la sesión de refinamiento el equipo ajusta prioridad, estimación (escala Fibonacci) y criterios de aceptación. Una historia sin criterios no pasa a “Lista”.',
crit:['Una historia sin criterios de aceptación no puede pasar a “Lista”.','La estimación usa la escala Fibonacci (1, 2, 3, 5, 8, 13).','Los acuerdos de cada sesión quedan registrados.','Solo las historias “Lista” pueden incorporarse a un Sprint.']};
/* =====================================================================
   HU-16 · Planning Poker (requerimiento adicional, con la API)
   - Con API: poker.page.js llena POK, define POK_ACTIONS y consulta la sesión
     cada pocos segundos. Aquí solo se dibuja la pantalla y se validan los formularios.
   - Los votos de los demás llegan solo cuando la ronda está revelada: el servidor
     no los manda antes, así que no se pueden ver en la pestaña de red.
   - En modo demo se muestra un aviso: el poker necesita la API.
   ===================================================================== */
let POK={live:true,loading:true,error:null,vista:'lista',proyectos:[],idProyecto:null,sesiones:[],historias:[],idSesion:null,sesion:null};
let POK_ACTIONS=null;
const pokBadge={'Pendiente':'mut','En votación':'info','Estimada':'ok','Omitida':'warn'};
const pokProyecto=()=>POK.proyectos.find(p=>p.idProyecto===POK.idProyecto);
const pokPts=n=>n==null?'—':`${n} pt${n===1?'':'s'}`;
const pokPct=(a,b)=>b>0?Math.min(100,Math.round(a/b*100)):0;
const pokFecha=iso=>{const d=new Date(iso);return isNaN(d)?'—':d.toLocaleDateString('es-CR',{day:'2-digit',month:'2-digit',year:'numeric'})+' '+d.toLocaleTimeString('es-CR',{hour:'2-digit',minute:'2-digit'})};
function pokSelect(){
  if(POK.proyectos.length<2)return '';
  return `<select class="in" data-pok-proy aria-label="Proyecto" style="width:auto">${POK.proyectos.map(p=>`<option value="${p.idProyecto}"${p.idProyecto===POK.idProyecto?' selected':''}>${safe(p.codigo)} · ${safe(p.nombre)}</option>`).join('')}</select>`}
function pokEmpty(view,crumb){
  const [ic,ti,tx]=POK.loading?['⏳','Cargando…','']
    :POK.error?['⚠','No se pudo cargar el Planning Poker',safe(POK.error)]
    :['🃏','Todavía no hay proyectos','Cuando seas miembro de un proyecto podrás participar en sus sesiones de Planning Poker.'];
  return shell(view,'hu16',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}
function pokDemo(view){
  return shell(view,'hu16','Equipo / <b>Planning Poker</b>',`<div class="card denied"><div class="big">🃏</div><h3 style="margin:0">El Planning Poker necesita la API</h3><p class="muted" style="margin:0;max-width:56ch">Las votaciones se guardan en la base de datos y se comparten entre los participantes, así que no funcionan en modo demo. Inicia sesión con un usuario real para usarlo.</p></div>`)}
function pokV(view){
  if(!POK.idProyecto)return pokEmpty(view,'Equipo / <b>Planning Poker</b>');
  const pr=pokProyecto();
  return POK.vista==='sesion'&&POK.sesion?pokSesion(view,pr):pokLista(view,pr);
}

/* ---------- Lista de sesiones del proyecto ---------- */
function pokLista(view,pr){
  const abierta=POK.sesiones.find(s=>s.estado==='Abierta');
  const puede=pr&&pr.puedeFacilitar&&pr.estado!=='Cerrado'&&!abierta;
  const rows=POK.sesiones.map(s=>`<tr><td><b>${safe(s.nombre)}</b></td><td>${pill(safe(s.estado),s.estado==='Abierta'?'info':'mut')}</td><td>${safe(s.facilitador)}</td><td class="num mono">${s.estimadas} / ${s.totalHistorias}</td><td class="mono" style="white-space:nowrap">${pokFecha(s.creadaEn)}</td><td><button class="btn sm${s.estado==='Abierta'?' pri':''}" data-api data-pok="abrir" data-id="${s.idSesion}">${s.estado==='Abierta'?'Entrar':'Ver'}</button></td></tr>`).join('');
  const banner=abierta?`<div class="card"><div class="row" style="justify-content:space-between;gap:10px"><div><b>Hay una sesión abierta: ${safe(abierta.nombre)}</b><div class="hint" style="margin:2px 0 0">Facilita ${safe(abierta.facilitador)} · ${abierta.estimadas} de ${abierta.totalHistorias} historias estimadas</div></div><button class="btn pri" data-api data-pok="abrir" data-id="${abierta.idSesion}">Entrar a la sesión</button></div></div>`:'';
  const rol=pr?(pr.miRol?`Tu rol: ${safe(pr.miRol)}. `:''):'';
  return shell(view,'hu16',`${safe(pr?.nombre||'')} / <b>Planning Poker</b>`,`
  <div class="ph"><div><h1>Planning Poker</h1><p>${rol}Estimación de historias votando en secreto. ${POK.sesiones.length} sesion${POK.sesiones.length===1?'':'es'} en este proyecto.</p></div>
   <div class="row">${pokSelect()}${puede?'<button class="btn pri" data-api data-pok="nueva">+ Nueva sesión</button>':''}</div></div>
  <div class="pk">${banner}
  <div class="tw"><table><thead><tr><th>Sesión</th><th>Estado</th><th>Facilita</th><th class="num">Estimadas</th><th>Creada</th><th></th></tr></thead><tbody>
  ${rows||`<tr><td colspan="6"><p class="hint" style="margin:6px 0">Todavía no hay sesiones de Planning Poker en este proyecto. ${puede?'Crea la primera con “+ Nueva sesión”.':pr&&pr.puedeFacilitar?'':'Las inicia el Product Owner o el Scrum Master.'}</p></td></tr>`}</tbody></table></div>
  <div class="alert info">ⓘ <span>Cómo funciona: el facilitador (Product Owner o Scrum Master) elige las historias; cada Developer vota una carta (1, 2, 3, 5, 8 o 13) sin ver los votos de los demás. Cuando el facilitador los revela, el equipo conversa y se vota de nuevo o se confirma la estimación, que se guarda en la historia. Solo se estiman historias activas, sin aprobar y fuera de un Sprint.${pr&&pr.estado==='Cerrado'?' Este proyecto está cerrado: no admite sesiones nuevas.':''}</span></div></div>`)}

/* ---------- Sesión: historia en votación, mesa, cola y rondas previas ---------- */
function pokSesion(view,pr){
  const s=POK.sesion,r=s.ronda,abierta=s.estado==='Abierta';
  const total=s.cola.length,est=s.cola.filter(c=>c.estado==='Estimada').length;
  const quien=s.puedoVotar?'Tú votas en esta sesión':s.esFacilitador?'Tú facilitas esta sesión':'Solo observas esta sesión';
  const head=`<div class="ph"><div><h1>${safe(s.nombre)}</h1><p>${safe(s.nombreProyecto)} · Facilita ${safe(s.facilitador)} · ${quien}.</p></div>
   <div class="row"><button class="btn" data-api data-pok="lista">← Sesiones</button>${pill(safe(s.estado),abierta?'info':'mut')}${abierta&&s.esFacilitador?'<button class="btn dan" data-api data-pok="cerrar">Cerrar sesión</button>':''}</div></div>`;
  const prog=`<div class="card"><div class="row" style="justify-content:space-between"><b>Progreso</b><span class="mono muted">${est} de ${total} historias estimadas</span></div><div class="bar" style="height:10px;margin-top:8px"><span style="width:${pokPct(est,total)}%"></span></div></div>`;
  return shell(view,'hu16',`${safe(s.nombreProyecto)} / Planning Poker / <b>${safe(s.nombre)}</b>`,
    `${head}<div class="pk">${prog}${r?pokRonda(s,r,abierta):pokEntre(s,abierta,est,total)}${pokCola(s)}${pokPrevias(s)}</div>`)}

function pokRonda(s,r,abierta){
  const votando=r.estado==='Votando',res=r.resumen;
  const crit=r.criterios.length?`<ul class="pk-crit">${r.criterios.map(c=>`<li>${safe(c)}</li>`).join('')}</ul>`:'<p class="hint" style="margin:6px 0 0">Esta historia no tiene criterios de aceptación.</p>';
  const historia=`<div class="card"><div class="row" style="justify-content:space-between;gap:8px">
    <div class="row" style="gap:8px"><b class="mono pk-code">${safe(r.codigo)}</b>${r.prioridad?pill(safe(r.prioridad),'mut'):''}${r.estimacionActual!=null?`<span class="hint" style="margin:0">Estimación actual: ${pokPts(r.estimacionActual)}</span>`:''}</div>
    <div class="row" style="gap:8px"><span class="mono muted">Ronda ${r.numero}</span>${pill(votando?'Votando':'Votos revelados',votando?'info':'acc')}</div></div>
   <p style="margin:10px 0 0;font-size:1.02rem">${safe(r.descripcion)}</p>
   <div class="pk-cr"><b>Criterios de aceptación (${r.criterios.length})</b>${crit}</div></div>`;
  const ayuda=votando
    ?(r.miVoto!=null?`Votaste ${r.miVoto}. Tu voto está oculto; puedes cambiarlo hasta que se revelen.`:'Elige una carta. Nadie verá tu voto hasta que se revelen.')
    :(r.miVoto!=null?`Tu voto fue ${r.miVoto}.`:'No votaste en esta ronda.');
  const mano=s.puedoVotar
    ?`<div class="card"><div class="row" style="justify-content:space-between;gap:8px"><b>Tu carta</b><span class="hint" style="margin:0">${ayuda}</span></div>
      <div class="pk-deck" role="group" aria-label="Cartas de estimación">${s.baraja.map(v=>`<button type="button" class="pk-card${r.miVoto===v?' on':''}" data-api data-pok="votar" data-v="${v}" aria-pressed="${r.miVoto===v}"${votando&&abierta?'':' disabled'}><span>${v}</span></button>`).join('')}</div></div>`
    :`<div class="alert info">ⓘ <span>Solo los Developers del proyecto votan. Tú sigues la sesión${s.esFacilitador?' y la facilitas':''}.</span></div>`;
  const asientos=r.participantes.map(p=>{
    let cara;
    if(!votando){
      const cls=res&&!res.hayConsenso?(p.valor===res.maximo?' hi':p.valor===res.minimo?' lo':''):'';
      cara=p.valor!=null?`<div class="pk-face up${cls}">${p.valor}</div>`:`<div class="pk-face none" title="No votó">—</div>`;
    }else cara=p.yaVoto?'<div class="pk-face back" title="Ya votó"><span>✓</span></div>':'<div class="pk-face wait" title="Todavía no vota">…</div>';
    const i=initials(p.nombre);
    return `<div class="pk-seat${p.soyYo?' me':''}">${cara}<div class="pk-who">${av(i,avc[i]||'')}<span>${safe(p.nombre)}${p.soyYo?' <em>(tú)</em>':''}</span></div></div>`}).join('');
  const mesa=`<div class="card"><div class="row" style="justify-content:space-between"><b>Participantes</b><span class="mono muted">${r.votosEmitidos} de ${r.totalVotantes} votaron</span></div>
    <div class="pk-table">${asientos||'<p class="hint" style="margin:0">Este proyecto no tiene Developers asignados.</p>'}</div></div>`;
  let resumen='';
  if(!votando&&res){
    const kp=[[res.promedio,'Promedio'],[res.moda,'Más votado'],[res.minimo===res.maximo?res.minimo:`${res.minimo}–${res.maximo}`,'Rango'],[res.sugerida,'Carta sugerida']];
    resumen=`<div class="grid g4">${kp.map(k=>`<div class="card kpi"><div class="l">${k[1]}</div><div class="v">${k[0]}</div></div>`).join('')}</div>
     <div class="card">${res.hayConsenso
       ?`${pill('Consenso','ok')} Los ${res.cantidad} votos fueron ${res.minimo}. Ya se puede confirmar la estimación.`
       :`${pill('Sin consenso','warn')} Los votos van de ${res.minimo} a ${res.maximo}. Quienes votaron ${res.minimo} y ${res.maximo} explican sus razones y se vota otra vez, o el facilitador confirma un valor.`}</div>`;
  }
  let acciones='';
  if(abierta&&s.esFacilitador){
    acciones=`<div class="card"><div class="row pk-actions">${votando
      ?`<button class="btn pri" data-api data-pok="revelar"${r.votosEmitidos?'':' disabled'}>Revelar votos (${r.votosEmitidos}/${r.totalVotantes})</button>`
      :`<button class="btn pri" data-api data-pok="confirmar">Confirmar estimación…</button><button class="btn" data-api data-pok="nueva-ronda">Votar otra vez (ronda ${r.numero+1})</button>`}
      <button class="btn" data-api data-pok="omitir">Omitir historia</button></div></div>`;
  }else if(abierta){
    acciones=`<p class="hint" style="margin:0">${votando?'Esperando que el facilitador revele los votos…':'Esperando que el facilitador confirme la estimación o inicie otra ronda…'}</p>`;
  }
  return `${historia}${mano}${mesa}${resumen}${acciones}`;
}

function pokEntre(s,abierta,est,total){
  if(!abierta)return `<div class="card denied"><div class="big">🃏</div><h3 style="margin:0">Sesión cerrada</h3><p class="muted" style="margin:0">${est} de ${total} historias quedaron estimadas.</p></div>`;
  const pend=s.cola.filter(c=>c.estado==='Pendiente').length;
  if(!s.esFacilitador)return `<div class="card"><p style="margin:0">Esperando que el facilitador pase a la siguiente historia…</p></div>`;
  return `<div class="card"><p style="margin:0 0 12px">${pend?`La historia anterior ya quedó resuelta. Quedan ${pend} pendiente${pend===1?'':'s'}.`:'No quedan historias pendientes en la cola.'}</p>
    <div class="row pk-actions">${pend?'<button class="btn pri" data-api data-pok="siguiente">Siguiente historia</button>':'<button class="btn pri" data-api data-pok="cerrar">Cerrar sesión</button>'}</div></div>`;
}

function pokCola(s){
  const rows=s.cola.map(c=>`<tr><td class="num mono">${c.orden}</td><td><b class="mono">${safe(c.codigo)}</b><div class="hint" style="margin:2px 0 0;max-width:62ch">${safe(c.descripcion)}</div></td>
    <td>${pill(safe(c.estado),pokBadge[c.estado]||'mut')}${c.rondas>1?`<div class="hint" style="margin:4px 0 0">${c.rondas} rondas</div>`:''}</td>
    <td class="num mono">${c.estado==='Estimada'?`<b>${pokPts(c.estimacionFinal)}</b>`:`<span class="muted" title="Estimación actual de la historia">${pokPts(c.estimacionActual)}</span>`}</td></tr>`).join('');
  return `<h3 style="margin:6px 0 0">Historias de la sesión</h3><div class="tw" data-no-buscar><table><thead><tr><th class="num">#</th><th>Historia</th><th>Estado</th><th class="num">Estimación</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function pokPrevias(s){
  if(!s.ronda||!s.rondasPrevias.length)return '';
  return `<h3 style="margin:6px 0 0">Rondas anteriores de ${safe(s.ronda.codigo)}</h3><div class="tw" data-no-buscar><table><thead><tr><th>Ronda</th><th>Votos</th><th class="num">Promedio</th></tr></thead><tbody>
   ${s.rondasPrevias.map(r=>`<tr><td class="mono">Ronda ${r.numero}</td><td>${r.votos.map(v=>`${safe(v.usuario)}: <b class="mono">${v.valor}</b>`).join(' · ')}</td><td class="num mono">${r.promedio}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- Formularios ---------- */
function formNuevaSesion(){
  const hs=POK.historias;
  if(!hs.length){toast('No hay historias para estimar: deben estar activas, sin aprobar y fuera de un Sprint.','warn');return}
  const lista=hs.map(h=>`<label class="pk-opt"><input type="checkbox" data-hist value="${h.idHistoria}" checked><span><b class="mono">${safe(h.codigo)}</b>${h.prioridad?' '+pill(safe(h.prioridad),'mut'):''}${h.estimacion!=null?` <span class="hint" style="margin:0">ya tiene ${h.estimacion} pts</span>`:''}<br><span class="hint" style="margin:0">${safe(h.descripcion)}</span></span></label>`).join('');
  const body=`
   ${fld('nombre','Nombre de la sesión',`<input id="bl_nombre" data-k="nombre" class="in" maxlength="100" placeholder="Si lo dejas vacío: Planning Poker ${new Date().toLocaleDateString('es-CR')}">`)}
   <div class="f" data-f="historias"><label>Historias a estimar <span class="req">*</span></label><div class="pk-pick" data-k="historias">${lista}</div><span class="hint err" data-err="historias" hidden></span></div>
   <p class="hint">Se estiman en el orden de la lista (por prioridad). Solo votan los Developers del proyecto. Si una historia ya tiene puntos, la sesión la vuelve a estimar.</p>`;
  blModal('Nueva sesión de Planning Poker',body,'Iniciar sesión',{
    validate:f=>{const e={};if(!f.querySelector('[data-hist]:checked'))e.historias='Selecciona al menos una historia.';return e},
    save:f=>pokRun('crear',{datos:{nombre:f.querySelector('[data-k="nombre"]').value.trim(),idsHistorias:[...f.querySelectorAll('[data-hist]:checked')].map(x=>Number(x.value))}})});
}
function formConfirmar(){
  const s=POK.sesion,r=s.ronda,res=r.resumen;
  const sug=res?res.sugerida:(r.miVoto||s.baraja[0]);
  const opts=s.baraja.map(v=>`<option value="${v}"${v===sug?' selected':''}>${v}</option>`).join('');
  const body=`<p style="margin:0 0 10px">Se guardará como la estimación de <b>${safe(r.codigo)}</b>${r.estimacionActual!=null?` (hoy tiene ${r.estimacionActual} pts)`:''} y quedará registrada en el historial de cambios.</p>
   ${fld('valor','Estimación final (puntos)',`<select id="bl_valor" data-k="valor" class="in">${opts}</select>`,1)}
   ${res?`<p class="hint">Promedio ${res.promedio} · más votado ${res.moda} · rango ${res.minimo}–${res.maximo} · carta sugerida ${res.sugerida}</p>`:''}`;
  blModal('Confirmar estimación',body,'Confirmar',{
    validate:()=>({}),
    save:f=>pokRun('confirmar',{valor:Number(f.querySelector('[data-k="valor"]').value)})},true);
}

/* ---------- Acciones ---------- */
async function pokRun(kind,p){
  try{
    const msg=await POK_ACTIONS[kind](p);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg),kind==='cerrar'?'info':'ok');
    return true;
  }catch(e){toast(esc(e.message),'warn');return false}
}
document.getElementById('root').addEventListener('click',async e=>{const b=e.target.closest('button[data-pok]');if(!b||b.disabled||cur!=='hu16'||!POK_ACTIONS)return;e.preventDefault();
  const k=b.dataset.pok,s=POK.sesion;
  if(k==='votar'){ // la carta se marca al instante; si el servidor la rechaza, la pantalla vuelve a como estaba
    b.closest('.pk-deck').querySelectorAll('.pk-card').forEach(c=>c.classList.toggle('on',c===b));
    await pokRun('votar',{valor:Number(b.dataset.v)});return}
  if(k==='nueva'){try{await POK_ACTIONS.cargarHistorias()}catch(err){toast(esc(err.message),'warn');return}return formNuevaSesion()}
  if(k==='confirmar')return formConfirmar();
  if(k==='omitir'&&!await askConfirm('Omitir historia',`<b>${esc(s.ronda.codigo)}</b> quedará sin estimar en esta sesión. Los votos que no se hayan revelado no se mostrarán.`,'Omitir historia'))return;
  if(k==='cerrar'){const pend=s.cola.filter(c=>c.estado==='Pendiente'||c.estado==='En votación').length;
    if(!await askConfirm('Cerrar sesión',`Se cerrará “${esc(s.nombre)}”.${pend?` ${pend} historia${pend===1?'':'s'} quedará${pend===1?'':'n'} sin estimar.`:''} No se podrá volver a abrir.`,'Cerrar sesión'))return}
  const accion=k==='nueva-ronda'?'nuevaRonda':k;
  b.disabled=true;const prev=b.innerHTML;b.innerHTML='<span class="spinner"></span>';
  if(!await pokRun(accion,k==='abrir'?{id:Number(b.dataset.id)}:{})&&b.isConnected){b.disabled=false;b.innerHTML=prev}});
document.getElementById('root').addEventListener('change',async e=>{const s=e.target.closest('select[data-pok-proy]');if(!s||cur!=='hu16'||!POK_ACTIONS)return;
  s.disabled=true;await pokRun('proyecto',{id:s.value});s.disabled=false;});

S.hu16={t:'Planning Poker',hu:'Como equipo, quiero estimar las historias del Product Backlog votando en secreto para llegar a una estimación en consenso.',resp:'Equipo · requerimiento adicional',
c:()=>IS_DEMO?pokDemo('c'):pokV('c'),
a:()=>IS_DEMO?pokDemo('a'):pokV('a'),
nc:'Los Developers votan una carta por historia sin ver los votos de los demás; cuando el facilitador los revela, el equipo conversa y se llega a una estimación.',
na:'El Product Owner o el Scrum Master facilita: elige las historias, revela los votos, pide votar otra vez o confirma la estimación, que queda guardada en la historia.',
crit:['Solo los Developers del proyecto votan, con la baraja 1, 2, 3, 5, 8 y 13.','Los votos se mantienen ocultos para los demás hasta que el facilitador los revela.','Solo el facilitador revela, reinicia, confirma, omite y cierra.','La estimación confirmada se guarda en la historia y queda en el historial de cambios.','Solo se estiman historias activas, sin aprobar y fuera de un Sprint.']};
/* =====================================================================
   HU-09 · Impedimentos (con la API HU-09)
   - impedimentos.page.js llena IMP, define IMP_ACTIONS y carga los datos reales.
   - Aquí solo se dibuja la pantalla y se validan los formularios.
   - Los impedimentos que nacen en la Daily Scrum (HU-13) llegan a esta misma tabla:
     aquí llevan la marca "Daily" y la Daily muestra su estado (ver dlyImpPanel).
   - Ciclo: Abierto -> En atención -> Resuelto (solución + fecha) -> solución aprobada
     (ahí termina el bloqueo y la tarea ligada se libera en el Tablero).
   ===================================================================== */
let IMP={live:true,loading:true,error:null,proyectos:[],idProyecto:null,impedimentos:[],historias:[],tareas:[],responsables:[],filtro:null,resaltar:null};
let IMP_ACTIONS=null;
const impId=n=>'IMP-'+String(n).padStart(2,'0');
const impYo=()=>Number(SESSION.id);
const impGestor=PUEDE_SM;                                                   // Scrum Master, Administrador, SuperUsuario
const impGestion=PUEDE_SM||/product\s*owner/i.test(String(SESSION.rol||'')); // además, Product Owner
const impProyecto=()=>IMP.proyectos.find(p=>p.idProyecto===IMP.idProyecto);
const impSoloLectura=()=>{const p=impProyecto();return !p||p.estado==='Cerrado'};
const impPorAprobar=i=>i.estado==='Resuelto'&&!i.solucionAprobada;
const impFiltros={vigentes:i=>!i.solucionAprobada,mios:i=>i.idReportadoPor===impYo(),abierto:i=>i.estado==='Abierto',atencion:i=>i.estado==='En atención',aprobar:impPorAprobar,cerrados:i=>i.solucionAprobada,todos:()=>true};
const impFiltroNom={vigentes:'Vigentes',mios:'Míos',abierto:'Abiertos',atencion:'En atención',aprobar:'Por aprobar',cerrados:'Cerrados',todos:'Todos'};
const impPuede={
  editar:i=>!i.solucionAprobada&&(impGestor||(i.idReportadoPor===impYo()&&i.estado==='Abierto')),
  asignar:i=>impGestor&&!i.solucionAprobada&&i.estado!=='Resuelto',
  resolver:i=>i.estado!=='Resuelto'&&(impGestor||i.idResponsable===impYo()),
  aprobar:i=>impPorAprobar(i)&&(impGestion||i.idReportadoPor===impYo())
};
impPuede.reabrir=impPuede.aprobar;
const impEstado=i=>i.solucionAprobada?['Resuelto','ok']:i.estado==='Resuelto'?['Resuelto · por aprobar','acc']:i.estado==='En atención'?['En atención','info']:['Abierto','warn'];
const impPrio={Alta:'bad',Media:'warn',Baja:'mut'};
const impDailyHref=i=>`${PAGES.hu13}?sprint=${i.idSprintDaily}&daily=${i.idDaily}`;

function impSelect(){
  if(IMP.proyectos.length<2)return '';
  return `<select class="in" data-imp-proy aria-label="Proyecto" style="width:auto">${IMP.proyectos.map(p=>`<option value="${p.idProyecto}"${p.idProyecto===IMP.idProyecto?' selected':''}>${safe(p.codigo)} · ${safe(p.nombre)}</option>`).join('')}</select>`}
function impEmpty(view,crumb){
  const [ic,ti,tx]=IMP.loading?['⏳','Cargando…','']
    :IMP.error?['⚠','No se pudieron cargar los impedimentos',safe(IMP.error)]
    :['🚧','Todavía no hay proyectos','Cuando seas integrante de un proyecto podrás reportar y seguir sus impedimentos.'];
  return shell(view,'hu09',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}

function impFila(i){
  const [txt,k]=impEstado(i),acc=[];
  if(!impSoloLectura()){
    if(impPuede.aprobar(i))acc.push(`<button class="btn sm pri" data-api data-imp="aprobar" data-id="${i.idImpedimento}">Aprobar solución</button>`,`<button class="btn sm" data-api data-imp="reabrir" data-id="${i.idImpedimento}">Reabrir</button>`);
    if(impPuede.resolver(i))acc.push(`<button class="btn sm${i.estado==='En atención'?' pri':''}" data-api data-imp="resolver" data-id="${i.idImpedimento}">Resolver</button>`);
    if(impPuede.asignar(i))acc.push(`<button class="btn sm" data-api data-imp="asignar" data-id="${i.idImpedimento}">${i.responsable?'Reasignar':'Atender'}</button>`);
    if(impPuede.editar(i))acc.push(`<button class="btn sm" data-api data-imp="editar" data-id="${i.idImpedimento}">Editar</button>`);
  }
  const ctx=[i.codigoHistoria?`<span class="pill p-mut" title="${safe(i.tituloHistoria)}">${safe(i.codigoHistoria)}</span>`:'',
    i.codigoTarea?`<span class="pill p-mut" title="${safe(i.tituloTarea)}">${safe(i.codigoTarea)}${i.solucionAprobada?'':' · bloqueada'}</span>`:'',
    i.idDaily?`<a class="pill p-info" style="text-decoration:none" href="${impDailyHref(i)}" title="Se reportó en la Daily del ${fd(i.fechaDaily)}">Daily ${fd(i.fechaDaily).slice(0,5)}</a>`:'',
    i.vencido?pill('Vencido','bad'):''].filter(Boolean).join(' ');
  const sol=i.solucion?`<div class="hint" style="margin:6px 0 0"><b>Solución</b>${i.fechaSolucion?' ('+fd(i.fechaSolucion)+')':''}: ${safe(i.solucion)}${i.solucionAprobada&&i.aprobadoPor?` · aprobada por ${safe(i.aprobadoPor)}`:''}</div>`:'';
  return `<tr data-imp-row="${i.idImpedimento}"${IMP.resaltar===i.idImpedimento?' class="imp-hl"':''}>
    <td class="mono" style="white-space:nowrap"><b>${impId(i.idImpedimento)}</b></td>
    <td style="max-width:52ch"><b>${safe(i.descripcion)}</b>${ctx?`<div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${ctx}</div>`:''}${sol}</td>
    <td>${safe(i.reportadoPor)||'—'}</td>
    <td>${i.responsable?safe(i.responsable):'<span class="hint">Sin asignar</span>'}</td>
    <td>${pill(safe(i.prioridad),impPrio[i.prioridad]||'mut')}</td>
    <td>${pill(safe(txt),k)}</td>
    <td class="mono" style="white-space:nowrap">${fd(i.fechaReporte)}<div class="hint" style="margin:2px 0 0">${i.solucionAprobada?'':`${i.diasAbierto} día${i.diasAbierto===1?'':'s'}`}${i.fechaLimite&&!i.solucionAprobada?` · límite ${fd(i.fechaLimite).slice(0,5)}`:''}</div></td>
    <td><div class="row" style="gap:6px;flex-wrap:wrap">${acc.join('')||'<span class="hint">—</span>'}</div></td></tr>`}

function impV(view){
  const crumb=view==='a'?'Gestión / <b>Impedimentos</b>':'Equipo / <b>Impedimentos</b>';
  if(!IMP.idProyecto)return impEmpty(view,crumb);
  const pr=impProyecto(),lista=IMP.impedimentos,f=IMP.filtro||(impGestion?'vigentes':'mios');
  const cnt=k=>lista.filter(impFiltros[k]).length;
  const filas=lista.filter(impFiltros[f]||impFiltros.todos).map(impFila).join('');
  const kp=[['Abiertos',cnt('abierto'),'Esperan a quien los atienda'],['En atención',cnt('atencion'),'Alguien trabaja en ellos'],['Por aprobar',cnt('aprobar'),'Con solución, siguen bloqueando'],['Cerrados',cnt('cerrados'),'Solución aprobada']];
  const chips=Object.keys(impFiltroNom).map(k=>`<button class="btn sm${k===f?' pri':''}" data-imp="filtro" data-f="${k}" aria-pressed="${k===f}">${impFiltroNom[k]} <span class="mono">${cnt(k)}</span></button>`).join('');
  const vacio={mios:'No has reportado impedimentos en este proyecto.',vigentes:'No hay bloqueos vigentes. ¡Buen momento para avanzar!'}[f]||'No hay impedimentos con este filtro.';
  return shell(view,'hu09',`${safe(pr?.nombre||'')} / <b>Impedimentos</b>`,`
  <div class="ph"><div><h1>Impedimentos</h1><p>${view==='a'?'Registra, asigna y da seguimiento a los bloqueos del equipo.':'Avísale al Scrum Master cuando algo te impida avanzar y revisa cómo va.'} ${pr?`${pr.vigentes} bloqueo${pr.vigentes===1?'':'s'} vigente${pr.vigentes===1?'':'s'} en el proyecto.`:''}</p></div>
   <div class="row">${impSelect()}${impSoloLectura()?'':'<button class="btn pri" data-api data-imp="nuevo">+ Reportar impedimento</button>'}</div></div>
  <div style="display:flex;flex-direction:column;gap:14px">
  <div class="grid g4">${kp.map(k=>`<div class="card kpi"><div class="l">${k[0]}</div><div class="v">${k[1]}</div><div class="hint" style="margin-top:4px">${k[2]}</div></div>`).join('')}</div>
  <div class="row" style="gap:6px;flex-wrap:wrap" role="group" aria-label="Filtrar impedimentos">${chips}</div>
  <div class="tw"><table><thead><tr><th>ID</th><th>Impedimento</th><th>Reportó</th><th>Atiende</th><th>Prioridad</th><th>Estado</th><th>Reportado</th><th></th></tr></thead><tbody>
  ${filas||`<tr><td colspan="8"><p class="hint" style="margin:6px 0">${vacio}</p></td></tr>`}</tbody></table></div>
  <div class="alert info">ⓘ <span>Reglas: la descripción y la prioridad son obligatorias; quien resuelve debe registrar la solución y su fecha; el bloqueo termina cuando se aprueba la solución, y recién ahí la tarea ligada se libera en el Tablero. Lo que se escribe como bloqueo en la <a href="${PAGES.hu13}">Daily Scrum</a> aparece aquí automáticamente.${impSoloLectura()&&pr?' Este proyecto está cerrado: solo lectura.':''}</span></div></div>`)}

/* ---------- Formularios ---------- */
const impOpt=(v,t,sel)=>`<option value="${v}"${sel?' selected':''}>${t}</option>`;
const impOptTareas=(idH,sel)=>impOpt('','— Ninguna —',!sel)+IMP.tareas.filter(t=>!idH||t.idHistoria===idH).map(t=>impOpt(t.idTarea,`${safe(t.codigo)} · ${safe(t.titulo)}`,t.idTarea===sel)).join('');
function impCampos(i){ // campos comunes de registrar y editar
  const idH=i?i.idHistoria:null,idT=i?i.idTarea:null;
  return `${fld('descripcion','¿Qué te está bloqueando?',`<textarea id="bl_descripcion" data-k="descripcion" class="in" maxlength="2000" placeholder="Ej.: No tengo acceso al servidor de pruebas">${i?safe(i.descripcion):''}</textarea>`,1)}
   <div class="grid g2">
    ${fld('prioridad','Prioridad',`<select id="bl_prioridad" data-k="prioridad" class="in">${impOpt('','Selecciona…',!i)}${['Alta','Media','Baja'].map(p=>impOpt(p,p,i&&i.prioridad===p)).join('')}</select>`,1)}
    ${fld('limite','Fecha límite para resolverlo',`<input id="bl_limite" data-k="limite" class="in" type="date" min="${hoyISO()}" value="${i&&i.fechaLimite?i.fechaLimite:''}">`)}
   </div>
   <div class="grid g2">
    ${fld('historia','Historia afectada',`<select id="bl_historia" data-k="historia" class="in">${impOpt('','— Ninguna —',!idH)}${IMP.historias.map(h=>impOpt(h.idHistoria,`${safe(h.codigo)} · ${safe(h.titulo)}`,h.idHistoria===idH)).join('')}</select>`)}
    ${fld('tarea','Tarea afectada',`<select id="bl_tarea" data-k="tarea" class="in">${impOptTareas(idH,idT)}</select>`)}
   </div>
   <p class="hint" style="margin:0">Si eliges una tarea, queda <b>bloqueada</b> en el Tablero y no se puede finalizar hasta que se apruebe la solución.</p>`}
function impValidar(f,original){const e={},v=k=>(f.querySelector(`[data-k="${k}"]`)?.value||'').trim();
  if(v('descripcion').length<5)e.descripcion='Describe el impedimento (mínimo 5 caracteres).';
  if(!v('prioridad'))e.prioridad='Selecciona la prioridad.';
  const l=v('limite');if(l&&l<hoyISO()&&l!==original)e.limite='La fecha límite no puede ser anterior a hoy.';
  return e}
function impDatos(f){const v=k=>(f.querySelector(`[data-k="${k}"]`)?.value||'').trim(),n=k=>v(k)?Number(v(k)):null;
  return {descripcion:v('descripcion'),prioridad:v('prioridad'),idHistoria:n('historia'),idTarea:n('tarea'),fechaLimite:v('limite')||null,idResponsable:n('responsable')}}
function impFormRegistrar(){
  const resp=impGestor?fld('responsable','Responsable de atención',`<select id="bl_responsable" data-k="responsable" class="in">${impOpt('','Scrum Master del proyecto (automático)',true)}${IMP.responsables.map(r=>impOpt(r.idUsuario,`${safe(r.nombre)} · ${safe(r.rolProyecto)}`)).join('')}</select>`):'';
  blModal('Reportar un impedimento',`<div class="fg">${impCampos(null)}${resp}</div>`,impGestor?'Registrar':'Enviar al Scrum Master',{
    validate:f=>impValidar(f),save:f=>impRun('registrar',{datos:impDatos(f)})})}
function impFormEditar(i){
  blModal(`Editar ${impId(i.idImpedimento)}`,`<div class="fg">${impCampos(i)}</div>`,'Guardar cambios',{
    validate:f=>impValidar(f,i.fechaLimite),save:f=>impRun('editar',{id:i.idImpedimento,datos:impDatos(f)})},true)}
function impFormAsignar(i){
  const opts=IMP.responsables.map(r=>impOpt(r.idUsuario,`${safe(r.nombre)} · ${safe(r.rolProyecto)}`,r.idUsuario===i.idResponsable)).join('');
  blModal(`${i.responsable?'Reasignar':'Atender'} ${impId(i.idImpedimento)}`,`<p style="margin:0 0 10px">${safe(i.descripcion)}</p><div class="fg">${fld('responsable','Responsable de atención',`<select id="bl_responsable" data-k="responsable" class="in">${impOpt('','Selecciona…',!i.idResponsable)}${opts}</select>`,1)}</div><p class="hint">Al asignar un responsable, el impedimento pasa a <b>En atención</b>.</p>`,'Asignar',{
    validate:f=>f.querySelector('[data-k="responsable"]').value?{}:{responsable:'Selecciona quién lo atiende.'},
    save:f=>impRun('asignar',{id:i.idImpedimento,idResponsable:Number(f.querySelector('[data-k="responsable"]').value)})},true)}
function impFormResolver(i){
  const aprobable=impGestion||i.idReportadoPor===impYo(),min=i.fechaReporte;
  const apr=aprobable?`<label class="row" style="gap:8px;cursor:pointer;margin-top:4px"><input type="checkbox" data-k="aprobar"${impGestion?' checked':''}> <span>Aprobar la solución ahora (termina el bloqueo${i.codigoTarea?' y libera '+safe(i.codigoTarea):''})</span></label>`
    :`<p class="hint" style="margin:4px 0 0">El bloqueo sigue vigente hasta que el Scrum Master, el Product Owner o quien lo reportó apruebe la solución.</p>`;
  blModal(`Resolver ${impId(i.idImpedimento)}`,`<p style="margin:0 0 10px">${safe(i.descripcion)}</p><div class="fg">
    ${fld('solucion','Solución aplicada',`<textarea id="bl_solucion" data-k="solucion" class="in" maxlength="2000" placeholder="Ej.: Se habilitó el acceso con la cuenta del equipo"></textarea>`,1)}
    ${fld('fecha','Fecha de solución',`<input id="bl_fecha" data-k="fecha" class="in" type="date" min="${min}" max="${hoyISO()}" value="${hoyISO()}">`,1)}${apr}</div>`,'Registrar solución',{
    validate:f=>{const e={},s=f.querySelector('[data-k="solucion"]').value.trim(),d=f.querySelector('[data-k="fecha"]').value;
      if(s.length<5)e.solucion='Describe la solución aplicada (mínimo 5 caracteres).';
      if(!d)e.fecha='La fecha de solución es obligatoria.';else if(d>hoyISO())e.fecha='La fecha de solución no puede ser futura.';else if(d<min)e.fecha=`No puede ser anterior al reporte (${fd(min)}).`;
      return e},
    save:f=>impRun('resolver',{id:i.idImpedimento,solucion:f.querySelector('[data-k="solucion"]').value.trim(),fecha:f.querySelector('[data-k="fecha"]').value,aprobar:!!f.querySelector('[data-k="aprobar"]')?.checked})})}

/* ---------- Acciones ---------- */
async function impRun(kind,p){
  try{
    const msg=await IMP_ACTIONS[kind](p);
    window._quiet=true;render();window._quiet=false;
    if(msg)toast(esc(msg),'ok');
    return true;
  }catch(e){toast(esc(e.message),'warn');return false}
}
async function impOpciones(){try{await IMP_ACTIONS.cargarOpciones();return true}catch(err){toast(esc(err.message),'warn');return false}}
document.getElementById('root').addEventListener('click',async e=>{const b=e.target.closest('button[data-imp]');if(!b||b.disabled||cur!=='hu09'||!IMP_ACTIONS)return;e.preventDefault();
  const k=b.dataset.imp,id=Number(b.dataset.id),i=IMP.impedimentos.find(x=>x.idImpedimento===id);
  if(k==='filtro'){IMP.filtro=b.dataset.f;IMP.resaltar=null;window._quiet=true;render();window._quiet=false;return}
  if(k==='nuevo'){if(await impOpciones())impFormRegistrar();return}
  if(!i)return;
  if(k==='editar'){if(await impOpciones())impFormEditar(i);return}
  if(k==='asignar'){if(await impOpciones())impFormAsignar(i);return}
  if(k==='resolver')return impFormResolver(i);
  if(k==='aprobar'&&!await askConfirm('Aprobar solución',`Se aprobará la solución de <b>${impId(id)}</b>. El bloqueo termina${i.codigoTarea?` y la tarea <b>${esc(i.codigoTarea)}</b> queda libre en el Tablero`:''}.`,'Aprobar solución'))return;
  if(k==='reabrir'&&!await askConfirm('Reabrir impedimento',`<b>${impId(id)}</b> vuelve a “En atención” y se borra la solución registrada, porque no sirvió.`,'Reabrir'))return;
  b.disabled=true;const prev=b.innerHTML;b.innerHTML='<span class="spinner"></span>';
  if(!await impRun(k==='aprobar'?'aprobar':'reabrir',{id})&&b.isConnected){b.disabled=false;b.innerHTML=prev}});
document.getElementById('root').addEventListener('change',async e=>{const s=e.target.closest('select[data-imp-proy]');if(!s||cur!=='hu09'||!IMP_ACTIONS)return;
  s.disabled=true;await impRun('proyecto',{id:s.value});s.disabled=false});
// Dentro del formulario: la tarea se filtra por la historia elegida, y elegir una tarea fija su historia
document.addEventListener('change',e=>{if(cur!=='hu09')return;
  const h=e.target.closest('select[data-k="historia"]'),t=e.target.closest('select[data-k="tarea"]');
  if(h){const f=h.closest('form'),ts=f.querySelector('[data-k="tarea"]');ts.innerHTML=impOptTareas(h.value?Number(h.value):null,null)}
  if(t&&t.value){const tt=IMP.tareas.find(x=>x.idTarea===Number(t.value)),hs=t.closest('form').querySelector('[data-k="historia"]');if(tt&&hs)hs.value=String(tt.idHistoria)}});

/* =====================================================================
   HU-13 ↔ HU-09 · Impedimentos dentro de la Daily Scrum
   El apartado de impedimentos de la Daily lee los mismos registros de la HU-09:
   lo que alguien reporta en la pregunta 3 de la Daily aparece aquí con su estado real,
   y desde aquí se abre la pantalla de Impedimentos para atenderlo.
   ===================================================================== */
const dlyImpDe=(m,a,d)=>a&&a.impedimento?(DLY.impedimentos||[]).find(i=>i.idReportadoPor===m.idUsuario&&String(i.descripcion).trim()===String(a.impedimento).trim()&&(!i.fechaDaily||!d||i.fechaDaily===d.fecha)):null;
function dlyImpPanel(sp){
  const lista=DLY.impedimentos||[],vig=lista.filter(i=>!i.solucionAprobada);
  const base=`${PAGES.hu09}?proyecto=${sp.idProyecto}`;
  const sub=DLY.impError?`No se pudieron consultar los impedimentos (${safe(DLY.impError)}).`
    :`${vig.length} bloqueo${vig.length===1?'':'s'} vigente${vig.length===1?'':'s'}${vig.some(i=>i.prioridad==='Alta')?` · ${vig.filter(i=>i.prioridad==='Alta').length} de prioridad alta`:''}. Lo que se reporta en la pregunta 3 llega aquí y se gestiona en Impedimentos.`;
  const rows=vig.slice(0,6).map(i=>{const [txt,k]=impEstado(i);
    return `<tr><td class="mono" style="white-space:nowrap"><b>${impId(i.idImpedimento)}</b></td><td style="max-width:46ch">${safe(i.descripcion.length>110?i.descripcion.slice(0,107)+'…':i.descripcion)}${i.codigoTarea?` <span class="pill p-mut">${safe(i.codigoTarea)}</span>`:''}</td><td>${pill(safe(i.prioridad),impPrio[i.prioridad]||'mut')}</td><td>${pill(safe(txt),k)}</td><td>${i.responsable?safe(i.responsable):'<span class="hint">Sin asignar</span>'}</td><td class="num mono">${i.diasAbierto} d</td><td><a class="btn sm" style="text-decoration:none" href="${base}&imp=${i.idImpedimento}">Abrir</a></td></tr>`}).join('');
  return `<div class="card"><div class="row" style="justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap"><div><h3 style="margin:0">Impedimentos del Sprint</h3><p class="hint" style="margin:4px 0 0">${sub}</p></div>
    <div class="row" style="gap:8px"><a class="btn sm" style="text-decoration:none" href="${base}&nuevo=1">+ Reportar</a><a class="btn sm" style="text-decoration:none" href="${base}">Ver todos</a></div></div>
    ${rows?`<div class="tw" data-no-buscar><table><thead><tr><th>ID</th><th>Impedimento</th><th>Prioridad</th><th>Estado</th><th>Atiende</th><th class="num">Abierto</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${vig.length>6?`<p class="hint" style="margin:8px 0 0">Y ${vig.length-6} más en la pantalla de Impedimentos.</p>`:''}`
      :`<p class="hint" style="margin:0">${DLY.impError?'':'✓ No hay bloqueos vigentes en este proyecto.'}</p>`}</div>`}
// Marca junto al impedimento escrito en la pregunta 3 de la Daily: su estado real y el enlace a la HU-09
function dlyImpTag(i){
  if(!i)return '';
  const [txt,k]=impEstado(i);
  return ` <span style="display:inline-flex;gap:6px;align-items:center;vertical-align:middle;flex-wrap:wrap">${pill(safe(txt),k)}<a class="mono" href="${PAGES.hu09}?proyecto=${i.idProyecto}&imp=${i.idImpedimento}">${impId(i.idImpedimento)}</a></span>`}

/* =====================================================================
   HU-10 · Dashboard del Sprint (con la API HU-10)
   - dashboard.page.js llena DASH y carga el Sprint elegido; aquí solo se dibuja.
   - Todo se calcula con datos registrados (tareas, historias, impedimentos); nada se digita.
   - Los conteos por estado salen de las mismas tareas que muestra el Tablero (HU-08).
   ===================================================================== */
let DASH={live:true,loading:true,error:null,sprints:[],idSprint:null,data:null};
let DASH_ACTIONS=null;
const dashColor={'Pendiente':'var(--muted)','En progreso':'var(--blue)','En revisión':'var(--amber)','Finalizado':'var(--accent)'};
const dashKind={'Pendiente':'mut','En progreso':'info','En revisión':'warn','Finalizado':'ok'};
const dashH=n=>{const v=Math.round(Number(n||0)*10)/10;return Number.isInteger(v)?String(v):v.toFixed(1)};
const dashPct=(a,b)=>b>0?Math.max(0,Math.min(100,Math.round(a/b*100))):0;
const dashHoy=d=>d.estado==='Cerrado'||hoyISO()>d.fechaFin;

function dashSelect(){
  if(DASH.sprints.length<2)return '';
  return `<select class="in" data-dash-sprint aria-label="Sprint" style="width:auto">${DASH.sprints.map(s=>`<option value="${s.idSprint}"${s.idSprint===DASH.idSprint?' selected':''}>${safe(s.nombreProyecto)} · ${safe(s.nombre)} (${safe(s.estado)})</option>`).join('')}</select>`}
function dashEmpty(view,crumb){
  const [ic,ti,tx]=DASH.loading?['⏳','Cargando…','']
    :DASH.error?['⚠','No se pudo cargar el dashboard',safe(DASH.error)]
    :['📊','Todavía no hay Sprints','Cuando tu proyecto tenga un Sprint, aquí verás su avance, las tareas por estado y el burndown.'];
  return shell(view,'hu10',crumb,`<div class="card denied"><div class="big">${ic}</div><h3 style="margin:0">${ti}</h3><p class="muted" style="margin:0;max-width:52ch">${tx}</p></div>`)}

/* Burndown: horas restantes por día, ideal (línea punteada) contra real (línea continua) */
function dashBurndown(pts){
  if(!pts.length)return '';
  const W=560,H=230,L=44,R=16,T=14,B=30,w=W-L-R,h=H-T-B;
  const maxV=Math.max(1,...pts.map(p=>p.restanteIdeal),...pts.map(p=>p.restanteReal==null?0:p.restanteReal));
  const paso=maxV<=10?2:maxV<=30?5:maxV<=60?10:20,top=Math.ceil(maxV/paso)*paso||paso;
  const x=i=>L+(pts.length<2?w/2:i*w/(pts.length-1)),y=v=>T+h-(v/top)*h;
  const f=n=>n.toFixed(1);
  const ideal=pts.map((p,i)=>`${i?'L':'M'}${f(x(i))} ${f(y(p.restanteIdeal))}`).join(' ');
  const reales=pts.map((p,i)=>({p,i})).filter(o=>o.p.restanteReal!=null);
  const real=reales.map((o,k)=>`${k?'L':'M'}${f(x(o.i))} ${f(y(o.p.restanteReal))}`).join(' ');
  const grid=[0,1,2,3,4].map(k=>{const v=top*k/4;return `<line x1="${L}" x2="${W-R}" y1="${f(y(v))}" y2="${f(y(v))}" stroke="var(--line)" stroke-width="1"/><text x="${L-6}" y="${f(y(v)+3)}" text-anchor="end">${dashH(v)}</text>`}).join('');
  const cada=Math.ceil(pts.length/10);
  const dias=pts.map((p,i)=>i%cada===0||i===pts.length-1?`<text x="${f(x(i))}" y="${H-10}" text-anchor="middle">${p.dia}</text>`:'').join('');
  const ult=reales[reales.length-1];
  const hoy=ult?`<circle cx="${f(x(ult.i))}" cy="${f(y(ult.p.restanteReal))}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/>`:'';
  return `<svg viewBox="0 0 ${W} ${H}" class="dash-chart" role="img" aria-label="Burndown del Sprint: horas restantes por día, ideal contra real" style="width:100%;height:auto;display:block">${grid}${dias}
    <path d="${ideal}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="6 5"/>
    ${real?`<path d="${real}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`:''}${hoy}
    <text x="${L}" y="${H-1}" text-anchor="start" style="font-size:9px">Día del Sprint</text><text x="${L-6}" y="${T-3}" text-anchor="end" style="font-size:9px">h</text></svg>`}
function dashEstadoBD(d){
  if(d.diaActual===0||d.estado==='Planificado')return ['Aún no inicia','mut'];
  if(!d.horasEstimadas)return ['Sin horas estimadas','mut'];
  const ult=[...d.burndown].filter(p=>p.restanteReal!=null).pop();
  if(!ult)return ['Sin datos','mut'];
  const dif=ult.restanteReal-ult.restanteIdeal;
  if(dif<=0.5)return [dif<-0.5?`${dashH(-dif)} h por delante del ideal`:'Al día con el ideal','ok'];
  return [`${dashH(dif)} h por detrás del ideal`,dif>d.horasEstimadas*0.25?'bad':'warn']}
function dashBurndownCard(d){
  const [txt,k]=dashEstadoBD(d);
  const sinDatos=!d.burndown.length||!d.horasEstimadas;
  return `<div class="card"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><h3 style="margin:0">Burndown del Sprint</h3>${pill(safe(txt),k)}</div>
   ${sinDatos?'<p class="hint" style="margin:10px 0 0">Todavía no hay tareas con horas estimadas en este Sprint, así que no hay burndown que calcular.</p>':`<div style="margin-top:8px">${dashBurndown(d.burndown)}</div>
   <div class="row" style="gap:16px;margin-top:6px"><span class="hint"><span style="display:inline-block;width:18px;border-top:3px dashed var(--muted);vertical-align:middle"></span> Ideal</span><span class="hint"><span style="display:inline-block;width:18px;border-top:3px solid var(--accent);vertical-align:middle"></span> Real (horas por terminar)</span><span class="hint" style="margin-left:auto">${dashH(d.horasRestantes)} h restantes</span></div>`}</div>`}

/* Dona de tareas por estado */
function dashDonut(est,total){
  const r=52,c=2*Math.PI*r;let off=0;
  const arcos=total?est.filter(e=>e.cantidad>0).map(e=>{const len=e.cantidad/total*c;
    const s=`<circle cx="70" cy="70" r="${r}" fill="none" stroke="${dashColor[e.estado]||'var(--muted)'}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(c-len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"/>`;off+=len;return s}).join(''):'';
  return `<svg viewBox="0 0 140 140" role="img" aria-label="Tareas por estado" style="width:150px;height:150px;flex:none"><circle cx="70" cy="70" r="${r}" fill="none" stroke="var(--line)" stroke-width="18"/>${arcos}
    <text x="70" y="70" text-anchor="middle" font-size="26" font-weight="700" fill="currentColor">${total}</text><text x="70" y="88" text-anchor="middle" font-size="11" fill="var(--muted)">tareas</text></svg>`}
function dashEstadosCard(d){
  const total=d.tareasTotal;
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Tareas por estado</h3><a class="hint" style="text-decoration:none" href="${PAGES.hu08}">Ver en el Tablero →</a></div>
   <div class="row" style="gap:18px;margin-top:10px;align-items:center;flex-wrap:wrap">${dashDonut(d.tareasPorEstado,total)}
   <div style="flex:1;min-width:150px;display:flex;flex-direction:column;gap:8px">${d.tareasPorEstado.map(e=>`<div class="row" style="justify-content:space-between;gap:8px"><span class="row" style="gap:8px"><span style="width:10px;height:10px;border-radius:50%;background:${dashColor[e.estado]||'var(--muted)'};display:inline-block"></span>${safe(e.estado)}</span><span class="mono"><b>${e.cantidad}</b> <span class="hint">· ${e.horas} h</span></span></div>`).join('')}
   ${d.tareasBloqueadas?`<div class="hint" style="margin-top:2px">${pill(`${d.tareasBloqueadas} bloqueada${d.tareasBloqueadas===1?'':'s'}`,'bad')} por un impedimento</div>`:''}</div></div></div>`}

function dashKpi(l,v,hint,extra){return `<div class="card kpi"><div class="l">${l}</div><div class="v">${v}</div>${extra||''}<div class="hint" style="margin-top:6px">${hint}</div></div>`}
const dashBar=p=>`<div class="bar" style="margin-top:8px"><span style="width:${p}%"></span></div>`;
function dashDiasKpi(d){
  if(d.estado==='Planificado'||d.diaActual===0)return dashKpi('Días del Sprint','—',`Inicia el ${fd(d.fechaInicio)}`);
  if(dashHoy(d))return dashKpi('Días del Sprint',`${d.diasTotal}/${d.diasTotal}`,`Terminó el ${fd(d.fechaFin)}`,dashBar(100));
  const q=d.diasTotal-d.diaActual;
  return dashKpi('Días del Sprint',`${d.diaActual}/${d.diasTotal}`,q>0?`Quedan ${q} día${q===1?'':'s'} · cierra el ${fd(d.fechaFin)}`:`Último día · cierra hoy`,dashBar(dashPct(d.diaActual,d.diasTotal)))}
function dashImpKpi(d){
  const sub=d.impedimentosVigentes?[d.impedimentosAlta?`${d.impedimentosAlta} de prioridad alta`:'',d.tareasBloqueadas?`${d.tareasBloqueadas} tarea${d.tareasBloqueadas===1?'':'s'} bloqueada${d.tareasBloqueadas===1?'':'s'}`:'',d.impedimentosVencidos?`${d.impedimentosVencidos} vencido${d.impedimentosVencidos===1?'':'s'}`:''].filter(Boolean).join(' · ')||'Sin tareas bloqueadas':'Ningún bloqueo vigente';
  return dashKpi('Impedimentos abiertos',d.impedimentosVigentes,`${sub} · <a href="${PAGES.hu09}?proyecto=${d.idProyecto}">Ver →</a>`)}

function dashProyectoCard(d){
  const p=d.proyecto,falta=p.puntosTotal-p.puntosTerminados;
  const pronostico=p.velocidad>0&&falta>0?`A este ritmo (${dashH(p.velocidad)} pts por Sprint) faltan unos <b>${Math.ceil(falta/p.velocidad)}</b> Sprint${Math.ceil(falta/p.velocidad)===1?'':'s'} <span class="hint">(estimado)</span>.`
    :p.sprintsCerrados===0?'<span class="hint">Cuando se cierre un Sprint se calculará la velocidad del equipo.</span>':falta<=0&&p.puntosTotal>0?'¡Todo el backlog estimado está terminado!':'';
  return `<div class="card"><h3 style="margin:0 0 4px">Proyecto ${safe(d.codigoProyecto)}</h3><p class="hint" style="margin:0 0 8px">${safe(d.nombreProyecto)}</p>
   <div class="row" style="justify-content:space-between"><span>Puntos terminados</span><b class="mono">${p.puntosTerminados} / ${p.puntosTotal}</b></div>${dashBar(dashPct(p.puntosTerminados,p.puntosTotal))}
   <div class="row" style="justify-content:space-between;margin-top:10px"><span>Historias terminadas</span><b class="mono">${p.historiasTerminadas} / ${p.historiasTotal}</b></div>
   <div class="row" style="justify-content:space-between;margin-top:6px"><span>Sprints cerrados</span><b class="mono">${p.sprintsCerrados} / ${p.sprintsTotal}</b></div>
   ${pronostico?`<p style="margin:10px 0 0">${pronostico}</p>`:''}</div>`}
function dashCargaCard(d){
  const filas=d.carga.map(c=>{const p=dashPct(c.horasFinalizadas,c.horasAsignadas);
    return `<div><div class="row" style="justify-content:space-between;gap:8px"><span class="row" style="gap:8px">${c.idUsuario?av(initials(c.nombre),avc[initials(c.nombre)]||''):''}<b>${safe(c.nombre)}</b></span><span class="mono"><b>${c.horasFinalizadas}</b> / ${c.horasAsignadas} h <span class="hint">· ${c.tareasFinalizadas}/${c.tareas} tareas</span></span></div>${dashBar(p)}</div>`}).join('');
  return `<div class="card"><h3 style="margin:0 0 10px">Carga por integrante</h3>${filas?`<div style="display:flex;flex-direction:column;gap:12px">${filas}</div>`:'<p class="hint" style="margin:0">Todavía no hay tareas asignadas en este Sprint.</p>'}</div>`}
function dashHistoriasTabla(d){
  const filas=d.historias.map(h=>{const p=h.horas>0?dashPct(h.horasFinalizadas,h.horas):(h.estado==='Terminada'?100:0);
    return `<tr><td class="mono"><b>${safe(h.codigo)}</b></td><td style="max-width:46ch">${safe(h.titulo)}</td><td>${pill(safe(h.estado),h.estado==='Terminada'?'ok':h.estado==='En Sprint'?'info':'mut')}</td><td class="num mono">${h.puntos}</td><td class="num mono">${h.tareasFinalizadas} / ${h.tareas}</td><td class="num mono">${h.horasFinalizadas} / ${h.horas} h</td><td style="min-width:120px"><div class="bar"><span style="width:${p}%"></span></div><span class="hint">${p}%</span></td></tr>`}).join('');
  return `<h3 style="margin:6px 0 0">Avance por historia</h3><div class="tw" data-no-buscar><table><thead><tr><th>Historia</th><th>Descripción</th><th>Estado</th><th class="num">Pts</th><th class="num">Tareas</th><th class="num">Horas</th><th>Avance</th></tr></thead><tbody>${filas||'<tr><td colspan="7"><p class="hint" style="margin:6px 0">Este Sprint todavía no tiene historias.</p></td></tr>'}</tbody></table></div>`}

function dashV(view){
  const crumb=view==='a'?'Gestión / <b>Dashboard</b>':'Mi espacio / <b>Inicio</b>';
  const d=DASH.data;
  if(!DASH.idSprint||!d)return dashEmpty(view,crumb);
  const sp=`Sprint ${d.numero} · ${safe(d.nombreProyecto)} · ${safe(d.estado)}`;
  const dia=d.diaActual>0&&!dashHoy(d)?`día ${d.diaActual} de ${d.diasTotal}`:dashHoy(d)?`terminó el ${fd(d.fechaFin)}`:`inicia el ${fd(d.fechaInicio)}`;
  const pct=Math.round(d.pctAvance);
  if(view!=='a'){
    const porEstado=d.tareasPorEstado.filter(e=>e.estado!=='Finalizado'&&e.cantidad>0).map(e=>`${e.cantidad} ${safe(e.estado.toLowerCase())}`).join(' · ')||'Sin tareas abiertas';
    const mis=d.misTareas.map(t=>`<tr><td class="mono"><b>${safe(t.codigo)}</b></td><td>${safe(t.titulo)}${t.bloqueada?` ${pill('Bloqueada','bad')}`:''}</td><td class="mono">${safe(t.codigoHistoria)}</td><td>${pill(safe(t.estado),dashKind[t.estado]||'mut')}</td><td class="num mono">${t.horasRestantes!=null?dashH(t.horasRestantes):t.estimacionHoras} h</td><td class="mono">${t.fechaEntrega?fd(t.fechaEntrega):'—'}</td></tr>`).join('');
    return shell(view,'hu10',crumb,`
    <div class="ph"><div><h1>${hola()}</h1><p>${sp} · ${dia}. ${d.misTareasAbiertas?`Tienes ${d.misTareasAbiertas} tarea${d.misTareasAbiertas===1?'':'s'} abierta${d.misTareasAbiertas===1?'':'s'}.`:'No tienes tareas abiertas en este Sprint.'}</p></div><div class="row">${dashSelect()}</div></div>
    <div style="display:flex;flex-direction:column;gap:14px">
    <div class="grid g3">${dashKpi('Avance del Sprint',`${pct}%`,`${d.horasFinalizadas} de ${d.horasEstimadas} h finalizadas`,dashBar(pct))}
     ${dashKpi('Mis tareas abiertas',d.misTareasAbiertas,porEstado)}
     ${dashKpi('Impedimentos abiertos',d.impedimentosVigentes,`${d.misImpedimentos?`${d.misImpedimentos} reportado${d.misImpedimentos===1?'':'s'} por ti · `:''}<a href="${PAGES.hu09}?proyecto=${d.idProyecto}">Ver →</a>`)}</div>
    ${dashBurndownCard(d)}
    <h3 style="margin:6px 0 0">Mis próximas tareas</h3>
    <div class="tw" data-no-buscar><table><thead><tr><th>Tarea</th><th>Título</th><th>Historia</th><th>Estado</th><th class="num">Restan</th><th>Entrega</th></tr></thead><tbody>${mis||'<tr><td colspan="6"><p class="hint" style="margin:6px 0">No tienes tareas abiertas en este Sprint. <a href="'+PAGES.hu08+'">Ver el Tablero →</a></p></td></tr>'}</tbody></table></div></div>`)}
  return shell(view,'hu10',crumb,`
  <div class="ph"><div><h1>Dashboard del Sprint</h1><p>${sp} · ${dia}. ${fd(d.fechaInicio)} → ${fd(d.fechaFin)}.</p></div><div class="row">${dashSelect()}</div></div>
  <div style="display:flex;flex-direction:column;gap:14px">
  <div class="grid g4">${dashKpi('Avance del Sprint',`${pct}%`,`${d.horasFinalizadas} de ${d.horasEstimadas} h finalizadas · ${d.tareasFinalizadas}/${d.tareasTotal} tareas`,dashBar(pct))}
   ${dashKpi('Historias terminadas',`${d.historiasTerminadas}/${d.historiasTotal}`,`${d.puntosTerminados} de ${d.puntosTotal} pts aceptados por el PO`,dashBar(dashPct(d.historiasTerminadas,d.historiasTotal)))}
   ${dashDiasKpi(d)}${dashImpKpi(d)}</div>
  <div class="grid g21" style="align-items:start">${dashBurndownCard(d)}${dashEstadosCard(d)}</div>
  <div class="grid g2" style="align-items:start">${dashProyectoCard(d)}${dashCargaCard(d)}</div>
  ${dashHistoriasTabla(d)}
  <div class="alert info">ⓘ <span>Todos los indicadores se calculan con lo que el equipo ya registró: las tareas del Tablero, las historias del Sprint y los impedimentos. Puedes consultar Sprints anteriores con el selector. El burndown real descuenta las horas de cada tarea el día en que se finaliza.</span></div></div>`)}

document.getElementById('root').addEventListener('change',async e=>{const s=e.target.closest('select[data-dash-sprint]');if(!s||cur!=='hu10'||!DASH_ACTIONS)return;
  s.disabled=true;try{await DASH_ACTIONS.sprint({id:Number(s.value)});window._quiet=true;render();window._quiet=false}catch(err){toast(esc(err.message),'warn');s.disabled=false}});

/* Pantallas reales de HU-09 y HU-10: en modo demo se conserva el prototipo */
{const d9=S.hu09;
 S.hu09={...d9,c:()=>IS_DEMO?d9.c():impV('c'),a:()=>IS_DEMO?d9.a():impV('a')};}
{const d10=S.hu10;
 S.hu10={...d10,c:()=>IS_DEMO?d10.c():dashV('c'),a:()=>IS_DEMO?d10.a():dashV('a')};}

/* ===== Router ===== */
/* ===== Render de la página actual ===== */
function deniedPage(){return shell(NAVV,cur,'Administración / <b>Acceso denegado</b>',`<div class="card denied"><div class="big">🔒</div><h3 style="margin:0">Acceso denegado</h3><p class="muted" style="margin:0;max-width:44ch">Tu rol (${SESSION.rol||'sin rol'}) no tiene permiso para abrir esta sección. Si lo necesitas, pídeselo al administrador.</p><a class="btn pri" href="dashboard.html">Volver al inicio</a></div>`)}
const ADMIN_ONLY=['hu01'];
function render(){
  clearInterval(window._dailyTimer);
  const s=S[cur];if(!s){document.getElementById('root').innerHTML='<p style="padding:24px">Pantalla no encontrada: '+cur+'</p>';return}
  document.getElementById('root').innerHTML=(ADMIN_ONLY.includes(cur)&&view!=='a')?deniedPage():s[view]();
  const item=(NAV[NAVV]||[]).find(n=>n[0]===cur);document.title='Kadencia - '+(item?item[1]:s.t);
  document.body.classList.remove('nav-open');
  enhance();
  buscador();
  paginar(false);
}

/* ===== Buscador de cada pantalla =====
   Filtra filas de tablas, fichas del tablero y tarjetas marcadas con data-buscable.
   Ignora tildes y mayúsculas; varias palabras deben aparecer todas. */
const BUSCAR_ITEMS='.tw tbody tr, .kan .tk, [data-buscable]';
const BUSCAR_PH={hu01:'Buscar usuario, evento o IP',hu02:'Buscar por nombre, correo o rol',hu03:'Buscar proyecto, código o persona',hu05:'Buscar Sprint',hu09:'Buscar impedimento',
  hu06:'Buscar historia',hu07:'Buscar tarea, historia o responsable',hu08:'Buscar tarea o responsable',hu09:'Buscar impedimento',hu11:'Buscar en la retrospectiva',
  hu13:'Buscar integrante',hu14:'Buscar historia',hu15:'Buscar historia',hu16:'Buscar sesión'};
const buscarQ={};
const normal=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function buscarItems(){const root=document.getElementById('root');
  return [...root.querySelectorAll(BUSCAR_ITEMS)].filter(el=>!el.closest('.fm-card,.modal,.phone,.tablet,[data-no-buscar]')&&!el.querySelector('td[colspan]'))}
function buscador(){
  if(cur==='hu04'||cur==='hu10'||cur==='hu12')return; // Backlog tiene su propio buscador; Dashboard y Responsividad son resúmenes
  const root=document.getElementById('root'),ph=root.querySelector('.ph');
  if(!ph||buscarItems().length<2)return;
  ph.querySelectorAll('input[placeholder^="Buscar"]:not([data-buscar])').forEach(i=>i.remove()); // caja del prototipo
  const bar=document.createElement('div');bar.className='buscar-bar';
  bar.innerHTML=`<label class="buscar-box"><span aria-hidden="true">⌕</span><input class="in" type="search" data-buscar placeholder="${BUSCAR_PH[cur]||'Buscar'}" aria-label="${BUSCAR_PH[cur]||'Buscar'}"></label><span class="hint" id="buscarCuenta" aria-live="polite"></span>`;
  ph.after(bar);
  const input=bar.querySelector('input');input.value=buscarQ[cur]||'';
  input.addEventListener('input',()=>{buscarQ[cur]=input.value;aplicarBusqueda();paginar(true)});
  input.addEventListener('keydown',e=>{if(e.key==='Escape'&&input.value){input.value='';buscarQ[cur]='';aplicarBusqueda();paginar(true)}});
  aplicarBusqueda();
}
function aplicarBusqueda(){
  const terms=normal(buscarQ[cur]).trim().split(/\s+/).filter(Boolean),items=buscarItems();let vis=0;
  items.forEach(el=>{const ok=!terms.length||terms.every(t=>normal(el.textContent).includes(t));el.classList.toggle('buscar-oculto',!ok);if(ok)vis++});
  const c=document.getElementById('buscarCuenta');
  if(c)c.textContent=terms.length?(vis?`${vis} de ${items.length} resultados`:'Sin resultados. Prueba con otra palabra.'):'';
}

/* ===== Paginación de 10 en 10 =====
   Cada lista (tabla, grilla de tarjetas o lista) con más de 10 elementos visibles
   se divide en páginas. Respeta lo que ocultan el buscador y el filtro del backlog. */
const POR_PAGINA=10,paginaActual={};
function paginar(reiniciar){
  const root=document.getElementById('root');
  root.querySelectorAll('.pager').forEach(x=>x.remove());
  const els=[...root.querySelectorAll('.tw tbody tr, [data-buscable]')]
    .filter(el=>!el.closest('.fm-card,.modal,.phone,.tablet,[data-no-buscar],.kan')&&!el.querySelector('td[colspan]'));
  const grupos=new Map();
  els.forEach(el=>{el.classList.remove('pag-oculto');const c=el.closest('.tw')||el.parentElement;if(!grupos.has(c))grupos.set(c,[]);grupos.get(c).push(el)});
  let n=0;
  grupos.forEach((lista,cont)=>{
    const key=cur+':'+(n++);
    if(reiniciar)paginaActual[key]=1;
    const vis=lista.filter(e=>!e.classList.contains('buscar-oculto')&&e.style.display!=='none');
    if(vis.length<=POR_PAGINA)return;
    // Tras crear algo, ir a la página donde quedó el elemento seleccionado
    if(window._irASeleccion){const i=vis.findIndex(e=>e.classList.contains('sel'));if(i>=0)paginaActual[key]=Math.floor(i/POR_PAGINA)+1}
    const total=Math.ceil(vis.length/POR_PAGINA),pg=Math.min(Math.max(paginaActual[key]||1,1),total);paginaActual[key]=pg;
    vis.forEach((e,i)=>e.classList.toggle('pag-oculto',Math.floor(i/POR_PAGINA)+1!==pg));
    // números: 1 … 4 5 6 … 12
    const nums=[];for(let i=1;i<=total;i++){if(i===1||i===total||Math.abs(i-pg)<=1)nums.push(i);else if(nums[nums.length-1]!=='…')nums.push('…')}
    const btn=(p,txt,lbl,dis,act)=>`<button type="button" class="btn sm${act?' pri':''}" data-pag="${p}" data-pag-key="${key}" aria-label="${lbl}"${act?' aria-current="page"':''}${dis?' disabled':''}>${txt}</button>`;
    const nav=document.createElement('nav');nav.className='pager';nav.setAttribute('aria-label','Páginas');
    nav.innerHTML=`<span class="hint">Mostrando ${(pg-1)*POR_PAGINA+1}–${Math.min(pg*POR_PAGINA,vis.length)} de ${vis.length}</span>
      <div class="row" style="gap:4px">${btn(pg-1,'‹ Anterior','Página anterior',pg===1)}${nums.map(x=>x==='…'?'<span class="hint">…</span>':btn(x,x,'Página '+x,false,x===pg)).join('')}${btn(pg+1,'Siguiente ›','Página siguiente',pg===total)}</div>`;
    cont.after(nav);
  });
  window._irASeleccion=false;
}
document.getElementById('root').addEventListener('click',e=>{const b=e.target.closest('button[data-pag]');if(!b||b.disabled)return;
  e.preventDefault();e.stopPropagation();paginaActual[b.dataset.pagKey]=+b.dataset.pag;paginar(false);
  const nav=document.querySelector(`#root .pager button[data-pag-key="${b.dataset.pagKey}"]`)?.closest('.pager');
  const cont=nav?.previousElementSibling;if(cont)cont.scrollIntoView({behavior:'smooth',block:'start'})});

/* ===== Interacción y animación ===== */
const REDUCED=matchMedia('(prefers-reduced-motion: reduce)').matches;
const shot=()=>document.body.classList.contains('shot');
function toast(msg,kind='ok'){
  const t=document.createElement('div');t.className='toast '+kind;
  t.innerHTML=`<b>${kind==='ok'?'✓':kind==='warn'?'!':'i'}</b><span>${msg}</span>`;
  document.getElementById('toasts').appendChild(t);
  setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),320)},2600);
}
function countUp(el){
  const raw=el.textContent.trim(),m=raw.match(/^(\d+)(.*)$/);if(!m)return;
  const end=+m[1],rest=m[2],t0=performance.now(),d=900;
  const step=t=>{const k=Math.min(1,(t-t0)/d),e=1-Math.pow(1-k,3);el.textContent=Math.round(end*e)+rest;if(k<1)requestAnimationFrame(step)};
  el.textContent='0'+rest;requestAnimationFrame(step);
}
function enhance(){
  const root=document.getElementById('root');
  if(shot()||REDUCED||window._quiet)return wire(root);
  // entrada escalonada
  root.querySelectorAll('.screen>*').forEach((el,j)=>{el.classList.add('enter');el.style.animationDelay=(j*70)+'ms'});
  root.querySelectorAll('.grid>.card').forEach((el,j)=>{el.classList.add('enter');el.style.animationDelay=(120+j*60)+'ms'});
  root.querySelectorAll('.login .frm form>*').forEach((el,j)=>{el.classList.add('enter');el.style.animationDelay=(j*60)+'ms'});
  root.querySelectorAll('.tk,.sticky-note,.phone,.tablet').forEach((el,j)=>{el.classList.add('enter');el.style.animationDelay=(200+j*45)+'ms'});
  root.querySelectorAll('.kpi .v').forEach(countUp);
  root.querySelectorAll('.bar span').forEach(b=>{const w=b.style.width;b.style.width='0';requestAnimationFrame(()=>requestAnimationFrame(()=>b.style.width=w))});
  wire(root);
}
function wire(root){
  root.querySelectorAll('.bd-tabs').forEach(t=>t.querySelectorAll('button').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();t.querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-selected',x===b)});const c=t.closest('.card');c.querySelector('.bd-s').style.display=b.dataset.bd==='s'?'':'none';const pp=c.querySelector('.bd-p');pp.style.display=b.dataset.bd==='p'?'':'none';if(b.dataset.bd==='p')pp.querySelectorAll('.draw').forEach(d=>{d.style.animation='none';void d.getBoundingClientRect();d.style.animation=''})})));
  root.querySelectorAll('[data-menu]').forEach(m=>m.addEventListener('click',e=>{e.preventDefault();document.body.classList.toggle('nav-open')}));
  root.querySelectorAll('.tw table').forEach(t=>{const hs=[...t.querySelectorAll('thead th')].map(th=>th.textContent.replace(/\(\d+\)/,'').trim());
    t.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>{td.dataset.label=hs[i]||'';if(td.children.length===1&&td.firstElementChild.tagName==='DIV'&&!td.firstElementChild.children.length)td.classList.add('empty');if(td.textContent.trim().length>38&&!td.querySelector('.tk'))td.classList.add('long')}))});
  // casillas
  root.querySelectorAll('label.chk, span.chk').forEach(c=>c.addEventListener('click',e=>{e.preventDefault();const i=c.querySelector('i');if(!i)return;i.classList.toggle('on');i.textContent=i.classList.contains('on')?'✓':''}));
  // pestañas
  root.querySelectorAll('.tabs').forEach(t=>t.querySelectorAll('span').forEach(s=>s.addEventListener('click',()=>{t.querySelectorAll('span').forEach(x=>x.classList.remove('on'));s.classList.add('on')})));
  // botones
  root.querySelectorAll('.btn:not([data-api])').forEach(b=>b.addEventListener('click',e=>{
    if(b.tagName==='A'&&b.getAttribute('href'))return;
    e.preventDefault();const t=b.textContent.trim();
    if(b.hasAttribute('data-theme-toggle')){toggleTheme();return}
    if(handleAction(b,t))return;
    if(/^Cerrar sesión/.test(t)){toast('Sesión cerrada','info');setTimeout(logout,400);return}
    if(/^Agregar$/.test(t)){const ta=b.previousElementSibling;if(ta&&ta.value.trim()){const n=document.createElement('div');n.className='sticky-note '+(ta.parentElement.querySelector('.sticky-note')?.classList[1]||'sn-b')+' enter';n.textContent=ta.value.trim();ta.before(n);ta.value='';toast('Aporte agregado a la retrospectiva')}else{ta?.focus();toast('Escribe tu aporte antes de agregarlo','warn')}return}
    if(/^(Guardar|Crear|Confirmar|Enviar|Desbloquear|Agregar →)/.test(t)){
      if(b.textContent.includes('Agregar →')){const row=b.closest('div');row.style.transition='opacity .3s,transform .3s';row.style.opacity='0';row.style.transform='translateX(30px)';setTimeout(()=>row.remove(),300);toast('Historia agregada al Sprint 4');return}
      toast(t.replace(/^(Guardar|Crear|Confirmar|Enviar)/,(m)=>({Guardar:'Se guardó:',Crear:'Se creó:',Confirmar:'Se confirmó:',Enviar:'Se envió:'})[m])+' (simulado)');return}
    if(/^(Eliminar|Desactivar|Cerrar)/.test(t)){toast(t+': requiere confirmación en la versión funcional','warn');return}
    if(/^\+/.test(t)){toast('Se abrirá el formulario: '+t.slice(1).trim(),'info');return}
    toast(t+' (acción simulada)','info');
  }));
  root.querySelectorAll('.modal header .muted').forEach(x=>{x.style.cursor='pointer';x.onclick=()=>{const m=x.closest('.modal-back');m.style.transition='opacity .3s';m.style.opacity='0';setTimeout(()=>m.remove(),300)}});
  // Kanban arrastrable (vista cliente HU-08)
  const kan=root.querySelector('.kan:not([data-kb])'); // el tablero conectado (data-kb) maneja su propio arrastre
  if(kan){
    kan.querySelectorAll('.drop').forEach(d=>d.remove());
    kan.querySelectorAll('.tk').forEach(t=>{t.classList.remove('drag');t.draggable=true;
      t.addEventListener('dragstart',e=>{t.classList.add('dragging');e.dataTransfer.setData('text/plain','x');window._drag=t});
      t.addEventListener('dragend',()=>t.classList.remove('dragging'))});
    kan.querySelectorAll('.col').forEach(c=>{
      c.addEventListener('dragover',e=>{e.preventDefault();c.classList.add('over')});
      c.addEventListener('dragleave',()=>c.classList.remove('over'));
      c.addEventListener('drop',e=>{e.preventDefault();c.classList.remove('over');const t=window._drag;if(!t)return;moveTo(t,c)})});
    if(!root.querySelector('.kan-hint')){const h=document.createElement('p');h.className='hint kan-hint';h.textContent='Toca una tarjeta para editarla · desliza para ver las demás columnas';kan.before(h)}
    function moveTo(t,c){
        c.appendChild(t);const name=c.querySelector('h4').firstChild.textContent.trim();const TT=TASKS.find(x=>x[0]===t.dataset.id);if(TT)TT[5]=name;
        const p=t.querySelector('.pill');p.className='pill p-'+st[name];p.textContent=name;
        t.classList.remove('enter');t.classList.add('landed');setTimeout(()=>t.classList.remove('landed'),500);
        kan.querySelectorAll('.col').forEach(k=>k.querySelector('h4 .mono').textContent=k.querySelectorAll('.tk').length);
        toast(t.querySelector('.mono').textContent.split('·')[0].trim()+' movida a “'+name+'”');
        t.scrollIntoView({behavior:'smooth',block:'nearest',inline:'start'})}
    window._moveTo=moveTo;
  }
}
document.addEventListener('animationend',e=>{if(e.target.classList&&e.animationName==='rise')e.target.classList.remove('enter')});
/* ===== Formularios (crear, editar, confirmar) ===== */
const PEOPLE=[['AS','Ana Solano'],['DM','Diego Mora'],['LV','Luis Vargas'],['KJ','Karla Jiménez'],['MQ','Marco Quesada'],['SR','Sofía Rojas']];
const pName=i=>(PEOPLE.find(p=>p[0]===i)||[i,i])[1];
const fmtD=v=>{if(!v)return'';const [y,m,d]=v.split('-');return `${d}/${m}/${y}`};
const toISO=v=>{const m=(v||'').match(/(\d\d)\/(\d\d)\/(\d{4})/);return m?`${m[3]}-${m[2]}-${m[1]}`:''};
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
let seq={PRJ:4,PM:9,T:40,IMP:7,S:4};
const pad=(n,l=3)=>String(n).padStart(l,'0');
const SEL_PEOPLE=PEOPLE.map(p=>[p[0],p[1]]);
const FORMS={
 proyecto:{title:'Nuevo proyecto',edit:'Editar proyecto',ok:'Crear proyecto',okEdit:'Guardar proyecto',fields:[
   {k:'nombre',l:'Nombre del proyecto',req:1,ph:'Ej.: Portal de Becas CUC',col:'Proyecto'},
   {k:'desc',l:'Descripción',type:'textarea',ph:'¿Qué problema resuelve este proyecto?'},
   {k:'ini',l:'Fecha de inicio',type:'date',req:1,half:1,col:'Inicio',date:1},
   {k:'fin',l:'Fecha de fin',type:'date',req:1,half:1,col:'Fin',date:1},
   {k:'po',l:'Product Owner',type:'select',opts:SEL_PEOPLE,req:1,half:1,val:'AS'},
   {k:'sm',l:'Scrum Master',type:'select',opts:SEL_PEOPLE,req:1,half:1,val:'DM'},
   {k:'estado',l:'Estado',type:'select',opts:[['Activo','Activo'],['En pausa','En pausa']]}],
  check:v=>v.fin&&v.ini&&v.fin<v.ini?{fin:'La fecha de fin debe ser posterior a la de inicio.'}:v.po===v.sm?{sm:'El Scrum Master debe ser una persona distinta del Product Owner.'}:null,
  row:v=>`<tr><td class="mono">PRJ-${pad(++seq.PRJ)}</td><td><b>${esc(v.nombre)}</b></td><td class="mono">${fmtD(v.ini)}</td><td class="mono">${fmtD(v.fin)}</td><td><div class="avs">${av(v.po,avc[v.po])}${av(v.sm,avc[v.sm])}</div></td><td>${pill(v.estado,pst[v.estado])}</td><td><div class="row" style="flex-wrap:nowrap"><button class="btn sm">Editar</button><button class="btn sm dan">Cerrar</button></div></td></tr>`,
  msg:v=>`Proyecto “${v.nombre}” creado`},
 usuario:{title:'Nuevo usuario',edit:'Editar usuario',ok:'Crear usuario',okEdit:'Guardar usuario',fields:[
   {k:'nombre',l:'Nombre completo',req:1,ph:'Ej.: María Fernández',col:'Nombre'},
   {k:'correo',l:'Correo institucional',type:'email',req:1,ph:'nombre@kadencia.cr',col:'Correo'},
   {k:'rol',l:'Rol',type:'select',opts:[['Miembro del equipo','Miembro del equipo'],['Scrum Master','Scrum Master'],['Product Owner','Product Owner'],['Administrador','Administrador'],['Stakeholder','Stakeholder']],half:1,col:'Roles'},
   {k:'estado',l:'Estado',type:'select',opts:[['Activo','Activo'],['Inactivo','Inactivo']],half:1},
   {k:'pass',l:'Contraseña temporal',type:'password',req:1,ph:'Mínimo 8 caracteres',noEdit:1}],
  check:(v,editing)=>{const e={};if(v.correo&&!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v.correo))e.correo='Escribe un correo válido, por ejemplo nombre@kadencia.cr.';
    else if(!editing&&[...document.querySelectorAll('td[data-label="Correo"]')].some(td=>td.textContent.trim().toLowerCase()===v.correo.toLowerCase()))e.correo='Ya existe un usuario con ese correo.';
    if(!editing&&v.pass&&(v.pass.length<8||!/\d/.test(v.pass)||!/[A-Z]/.test(v.pass)))e.pass='Usa al menos 8 caracteres, con un número y una mayúscula.';return Object.keys(e).length?e:null},
  row:v=>{const ini=v.nombre.split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();return `<tr><td><div class="who-cell">${av(ini,'b')}<b>${esc(v.nombre)}</b></div></td><td class="mono">${esc(v.correo)}</td><td>${esc(v.rol)}</td><td>${pill(v.estado,v.estado==='Activo'?'ok':'mut')}</td><td><div class="row" style="flex-wrap:nowrap"><button class="btn sm">Editar</button><button class="btn sm dan">${v.estado==='Activo'?'Desactivar':'Activar'}</button></div></td></tr>`},
  msg:v=>`Usuario ${v.nombre} creado`},
 historia:{title:'Nueva historia de usuario',edit:'Editar historia',ok:'Guardar historia',okEdit:'Guardar historia',fields:[
   {k:'como',l:'Como (rol)',req:1,ph:'estudiante',half:1},
   {k:'quiero',l:'Quiero (funcionalidad)',req:1,ph:'descargar mi horario en PDF',half:1},
   {k:'para',l:'Para (beneficio)',req:1,ph:'tenerlo a mano sin conexión'},
   {k:'prio',l:'Prioridad',type:'select',opts:[['Alta','Alta'],['Media','Media'],['Baja','Baja']],half:1,val:'Media'},
   {k:'pts',l:'Estimación (puntos)',type:'select',opts:[1,2,3,5,8,13].map(n=>[n,n]),half:1,val:3},
   {k:'crit',l:'Criterio de aceptación',type:'textarea',req:1,ph:'El PDF incluye cursos, grupos, aulas y horario.'}],
  row:v=>`<tr><td class="handle">⋮⋮</td><td class="prio">${document.querySelectorAll('#root tbody tr').length+1}</td><td class="mono">PM-${pad(++seq.PM,2)}</td><td>${esc(v.quiero)}</td><td class="num mono">${v.pts}</td><td>${pill('Nueva','mut')}</td></tr>`,
  msg:v=>`Historia “${v.quiero}” agregada al backlog`},
 sprint:{title:'Nuevo Sprint',edit:'Editar Sprint',ok:'Crear Sprint',okEdit:'Guardar Sprint',fields:[
   {k:'nombre',l:'Nombre',req:1,val:()=>'Sprint '+(seq.S+1),col:'Sprint'},
   {k:'obj',l:'Objetivo del Sprint',type:'textarea',req:1,ph:'¿Qué valor entregará este Sprint?'},
   {k:'ini',l:'Fecha de inicio',type:'date',req:1,half:1,val:'2026-11-02'},
   {k:'fin',l:'Fecha de fin',type:'date',req:1,half:1,val:'2026-11-13'},
   {k:'cap',l:'Capacidad (puntos)',type:'number',req:1,half:1,val:26}],
  check:v=>{const e={};if(v.fin<v.ini)e.fin='La fecha de fin debe ser posterior a la de inicio.';if(+v.cap<=0)e.cap='La capacidad debe ser mayor que cero.';return Object.keys(e).length?e:null},
  row:v=>{seq.S++;return `<tr><td><b>${esc(v.nombre)}</b></td><td class="mono">${fmtD(v.ini).slice(0,5)} – ${fmtD(v.fin).slice(0,5)}</td><td class="num mono">${v.cap} pts</td><td>${pill('Planificado','mut')}</td><td><button class="btn sm">Editar</button></td></tr>`},
  msg:v=>`${v.nombre} creado`},
 tarea:{title:'Nueva tarea',edit:'Editar tarea',ok:'Crear tarea',okEdit:'Guardar tarea',fields:[
   {k:'hist',l:'Historia de usuario del Sprint',type:'select',opts:STORIES.filter(s=>s[4]==='En Sprint'||s[4]==='Terminada').map(s=>[s[0],s[0]+' · '+s[1].replace(/^Como [^,]+, quiero /,'').replace(/ para .*/,'')]),req:1},
   {k:'titulo',l:'Título de la tarea',req:1,ph:'Ej.: Configurar envío SMTP',col:'Tarea'},
   {k:'resp',l:'Responsable',type:'select',opts:SEL_PEOPLE.slice(2,5),half:1,val:'LV'},
   {k:'horas',l:'Estimación (horas)',type:'number',req:1,half:1,val:2},
   {k:'entrega',l:'Entrega (fecha y hora)',req:1,half:1,val:'15/10/2026 17:00',ph:'dd/mm/aaaa hh:mm'},
   {k:'aviso',l:'Preaviso por correo',type:'select',opts:[['24 horas antes','24 horas antes'],['12 horas antes','12 horas antes'],['2 horas antes','2 horas antes']],half:1},
   {k:'estado',l:'Estado',type:'select',opts:Object.keys(st).map(x=>[x,x])}],
  check:v=>+v.horas>0&&+v.horas<=16?null:{horas:'Estima entre 1 y 16 horas. Si es más, divide la tarea.'},
  row:v=>{const id='T-'+(++seq.T);return view==='a'?`<tr><td class="mono">${id}</td><td>${esc(v.titulo)}</td><td class="mono">${v.hist}</td><td>${av(v.resp,avc[v.resp])}</td><td class="num mono">${v.horas} h</td><td class="num mono">0 h</td><td class="mono">${esc(v.entrega)}</td><td>${pill('Preaviso '+v.aviso.split(' ')[0]+' h','info')}</td><td>${pill(v.estado,st[v.estado])}</td><td><div class="row" style="flex-wrap:nowrap"><button class="btn sm">Editar</button><button class="btn sm dan">Eliminar</button></div></td></tr>`
    :`<tr><td class="mono">${id}</td><td><b>${esc(v.titulo)}</b></td><td class="mono">${v.hist}</td><td class="num mono">${v.horas} h</td><td class="num mono">${v.horas} h</td><td class="num mono">0 h</td><td class="mono">${esc(v.entrega)}</td><td>${pill(v.estado,st[v.estado])}</td></tr>`},
  msg:v=>`Tarea “${v.titulo}” creada`},
 impedimento:{title:'Registrar impedimento',ok:'Registrar',fields:[
   {k:'desc',l:'Impedimento',req:1,ph:'¿Qué está bloqueando al equipo?'},
   {k:'hu',l:'Historia de usuario afectada',type:'select',opts:STORIES.filter(s=>s[4]==='En Sprint'||s[4]==='Terminada').map(s=>[s[0],s[0]+' · '+s[1].replace(/^Como [^,]+, quiero /,'').replace(/ para .*/,'')]),req:1},
   {k:'rep',l:'Reportado por',type:'select',opts:SEL_PEOPLE,half:1,val:'LV'},
   {k:'at',l:'Responsable de atención',type:'select',opts:SEL_PEOPLE,half:1,val:'DM'},
   {k:'prio',l:'Prioridad',type:'select',opts:[['Alta','Alta'],['Media','Media'],['Baja','Baja']],half:1}],
  row:v=>`<tr><td class="mono">IMP-${pad(++seq.IMP,2)}</td><td><b>${esc(v.desc)}</b></td><td class="mono">${v.hu}</td><td>${av(v.rep,avc[v.rep])}</td><td>${av(v.at,avc[v.at])}</td><td>${pill(v.prio,prio[v.prio])}</td><td>${pill('Abierto','bad')}</td><td class="mono">14/10/2026</td></tr>`,
  msg:v=>'Impedimento registrado y asignado a '+pName(v.at)},
 accion:{title:'Nueva acción de mejora',ok:'Agregar acción',fields:[
   {k:'desc',l:'Acción acordada',req:1,ph:'Ej.: Hacer refinamiento los miércoles'},
   {k:'resp',l:'Responsable',type:'select',opts:SEL_PEOPLE,half:1,val:'DM'},
   {k:'fecha',l:'Fecha límite',type:'date',req:1,half:1,val:'2026-10-30'}],
  row:v=>`<tr><td><b>${esc(v.desc)}</b></td><td><div class="who-cell">${av(v.resp,avc[v.resp])}${pName(v.resp)}</div></td><td class="mono">${fmtD(v.fecha)}</td><td>${pill('Pendiente','mut')}</td></tr>`,
  msg:()=>'Acción agregada a la retrospectiva'},
 miembro:{title:'Agregar miembro al proyecto',ok:'Agregar',fields:[
   {k:'u',l:'Usuario',type:'select',opts:SEL_PEOPLE,val:'SR'},
   {k:'r',l:'Rol en el proyecto',type:'select',opts:[['Developer','Developer'],['Product Owner','Product Owner'],['Scrum Master','Scrum Master']]}],
  msg:v=>pName(v.u)+' agregado al proyecto'},
};
FORMS.daily={title:'Planificar Daily Scrum',ok:'Guardar planificación',fields:[
  {k:'hora',l:'Hora',type:'time',req:1,half:1,val:'08:30'},
  {k:'dur',l:'Duración máxima',type:'select',opts:[['10','10 minutos'],['15','15 minutos']],half:1,val:'15'},
  {k:'frec',l:'Frecuencia',type:'select',opts:[['Diaria','Diaria'],['Cada 2 días','Cada 2 días'],['Semanal','Semanal']],half:1},
  {k:'dias',l:'Días',type:'select',opts:[['Lunes a viernes','Lunes a viernes'],['Lunes, miércoles y viernes','Lunes, miércoles y viernes'],['Días de clase','Días de clase']]},
  {k:'fac',l:'Facilitador',type:'select',opts:[['Diego Mora','Diego Mora (Scrum Master)'],['Ana Solano','Ana Solano (Product Owner)']],half:1},
  {k:'rec',l:'Recordatorio',type:'select',opts:[['10 minutos antes','10 minutos antes'],['30 minutos antes','30 minutos antes'],['1 hora antes','1 hora antes']],half:1},
  {k:'lugar',l:'Lugar del Plan A',req:1,val:'Laboratorio 3 · CUC'}],
 apply:v=>{const [h,m]=v.hora.split(':');const hh=+h,ap=hh<12?'a. m.':'p. m.';DAILY.hora=`${(hh%12)||12}:${m} ${ap}`;DAILY.dur=+v.dur;DAILY.dias=v.dias;DAILY.frec=v.frec;DAILY.fac=v.fac;DAILY.rec=v.rec;DAILY.lugar=v.lugar;window._quiet=true;render();window._quiet=false},
 msg:v=>'Daily planificada: '+v.frec.toLowerCase()+' · '+v.dias.toLowerCase()+' a las '+DAILY.hora};

function dailyAct(b){
  const a=b.dataset.act;
  if(a==='send'){const v=['#d1','#d2','#d3'].map(s=>document.querySelector(s).value.trim());let bad=false;
    ['#d1','#d2'].forEach((s,i)=>{const el=document.querySelector(s),h=el.parentElement.querySelector('.hint.err');h.style.display=v[i]?'none':'block';el.classList.toggle('err',!v[i]);if(!v[i])bad=true});
    if(bad)return;const imp=v[2]&&!/^ningun[oa]?$/i.test(v[2])?v[2]:'';DAILY.sent=[v[0],v[1],imp];window._quiet=true;render();window._quiet=false;
    toast(imp?'Actualización enviada. Se creó un impedimento para Diego Mora.':'Actualización enviada al equipo');return}
  if(a==='plan'){const p=b.dataset.p;DAILY.plan=p;window._quiet=true;render();window._quiet=false;toast(`${PLANS[p].n} activado: se avisó al equipo (${PLANS[p].t.toLowerCase()})`,'info');return}
  if(a==='cfg'){openForm('daily');return}
  if(a==='notify'){toast('Comunicado enviado a 5 asistentes ('+PLANS[DAILY.plan].t.toLowerCase()+')','info');return}
  if(a==='start'){startDaily();return}
}
function startDaily(){
  const box=document.getElementById('dailyLive');if(!box)return;clearInterval(window._dailyTimer);
  const ppl=[['LV','Luis Vargas'],['KJ','Karla Jiménez'],['MQ','Marco Quesada'],['DM','Diego Mora']];let idx=0,left=DAILY.dur*60;
  box.innerHTML=`<div class="card live"><div class="row" style="justify-content:space-between;gap:12px"><div><span class="pill p-bad pulse">En vivo</span> <b style="margin-left:6px">Daily Scrum · ${PLANS[DAILY.plan].n} ${PLANS[DAILY.plan].t}</b></div><span class="timer mono" id="timer">${DAILY.dur}:00</span></div>
   <div class="bar" style="margin:12px 0"><span id="tbar" style="width:100%;transition:width 1s linear"></span></div>
   <div class="grid g2"><div><div class="hint" style="font-weight:700;margin-bottom:6px">ASISTENCIA</div>${ppl.map(p=>`<label class="chk"><i class="on">✓</i>${p[1]}</label>`).join('')}<label class="chk"><i></i>Ana Solano (PO, opcional)</label></div>
   <div><div class="hint" style="font-weight:700;margin-bottom:6px">HABLA AHORA</div><div class="speaker" id="spk"></div><button class="btn sm" id="nextSpk" style="margin-top:8px">Siguiente integrante →</button></div></div>
   <div class="grid g3" style="margin-top:12px"><div class="f"><label for="minuta">Temas tratados</label><textarea id="minuta" class="in" placeholder="¿De qué se habló?"></textarea></div><div class="f"><label for="min2">Acuerdos</label><textarea id="min2" class="in" placeholder="¿Qué se acordó y quién responde?"></textarea></div><div class="f"><label for="min3">Soluciones a impedimentos</label><textarea id="min3" class="in" placeholder="¿Cómo se resuelve cada bloqueo?"></textarea></div></div>
   <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" id="cancelDaily">Cancelar</button><button class="btn pri" id="endDaily">Finalizar y guardar minuta</button></div></div>`;
  const spk=()=>{const p=ppl[idx];document.getElementById('spk').innerHTML=`${av(p[0],avc[p[0]])}<b>${p[1]}</b><span class="hint">${idx+1} de ${ppl.length}</span>`};spk();
  box.querySelectorAll('.chk').forEach(c=>c.onclick=e=>{e.preventDefault();const i=c.querySelector('i');i.classList.toggle('on');i.textContent=i.classList.contains('on')?'✓':''});
  document.getElementById('nextSpk').onclick=()=>{idx=(idx+1)%ppl.length;spk()};
  const tick=()=>{left--;const el=document.getElementById('timer');if(!el){clearInterval(window._dailyTimer);return}
    el.textContent=`${Math.floor(Math.max(left,0)/60)}:${String(Math.max(left,0)%60).padStart(2,'0')}`;document.getElementById('tbar').style.width=(Math.max(left,0)/(DAILY.dur*60)*100)+'%';
    if(left===120)toast('Quedan 2 minutos de Daily','warn');if(left<=0){el.classList.add('over');clearInterval(window._dailyTimer)}};
  window._dailyTimer=setInterval(tick,1000);
  document.getElementById('cancelDaily').onclick=()=>{clearInterval(window._dailyTimer);box.innerHTML='';toast('Daily cancelada','warn')};
  document.getElementById('endDaily').onclick=()=>{clearInterval(window._dailyTimer);const used=DAILY.dur*60-left;DAILY.todayDone=true;window._quiet=true;render();window._quiet=false;
    toast(`Minuta guardada · ${Math.max(1,Math.round(used/60))} min · ${box.querySelectorAll('.chk i.on').length} asistentes`)};
  box.scrollIntoView({behavior:'smooth',block:'start'});toast('Daily iniciada · cronómetro en marcha','info');
}

const BTN_FORM={'+ Nuevo proyecto':'proyecto','+ Nuevo usuario':'usuario','+ Nueva historia':'historia','+ Nuevo Sprint':'sprint','+ Nueva tarea':'tarea','+ Registrar impedimento':'impedimento','+ Agregar acción':'accion','+ Agregar miembro':'miembro'};
const EDIT_FORM={hu02:'usuario',hu03:'proyecto',hu05:'sprint',hu07:'tarea'};

function labelRow(tr){const t=tr.closest('table');if(!t)return;const hs=[...t.querySelectorAll('thead th')].map(th=>th.textContent.replace(/\(\d+\)/,'').trim());
  [...tr.children].forEach((td,i)=>{td.dataset.label=hs[i]||'';if(td.textContent.trim().length>38)td.classList.add('long')})}

function openForm(kind,opts={}){
  const F=FORMS[kind],editing=!!opts.row,m=document.getElementById('fmodal');
  const cells={};if(editing)opts.row.querySelectorAll('td[data-label]').forEach(td=>cells[td.dataset.label]=td);
  const fieldHTML=F.fields.filter(f=>!(editing&&f.noEdit)).map(f=>{
    let v=typeof f.val==='function'?f.val():(f.val??'');
    if(editing&&f.col&&cells[f.col])v=f.date?toISO(cells[f.col].textContent):cells[f.col].textContent.trim();
    const id='ff_'+f.k,req=f.req?' <span class="req">*</span>':'';
    const input=f.type==='textarea'?`<textarea id="${id}" class="in" placeholder="${f.ph||''}">${esc(v)}</textarea>`
      :f.type==='select'?`<select id="${id}" class="in">${f.opts.map(o=>`<option value="${o[0]}"${String(o[0])===String(v)?' selected':''}>${o[1]}</option>`).join('')}</select>`
      :`<input id="${id}" class="in" type="${f.type||'text'}" value="${esc(v)}" placeholder="${f.ph||''}"${f.type==='number'?' min="0"':''}>`;
    return `<div class="f${f.half?' half':''}" data-k="${f.k}"><label for="${id}">${f.l}${req}</label>${input}<span class="hint err" hidden></span></div>`}).join('');
  m.innerHTML=`<div class="fm-bg" data-x></div><form class="fm-card" novalidate><header><b>${editing?F.edit:F.title}</b><button type="button" class="fm-x" data-x aria-label="Cerrar">✕</button></header>
    <div class="fm-body">${fieldHTML}<p class="hint"><span class="req">*</span> Campos obligatorios</p></div>
    <footer><button type="button" class="btn" data-x>Cancelar</button><button type="submit" class="btn pri">${editing?(F.okEdit||'Guardar'):F.ok}</button></footer></form>`;
  m.classList.add('open');document.body.classList.add('fm-lock');
  m.querySelectorAll('[data-x]').forEach(x=>x.onclick=closeForm);
  setTimeout(()=>m.querySelector('input,textarea,select')?.focus(),60);
  m.querySelector('form').onsubmit=e=>{
    e.preventDefault();const v={};let errs={};
    F.fields.filter(f=>!(editing&&f.noEdit)).forEach(f=>{v[f.k]=m.querySelector('#ff_'+f.k).value.trim();if(f.req&&!v[f.k])errs[f.k]='Este campo es obligatorio.'});
    if(!Object.keys(errs).length&&F.check)errs=F.check(v,editing)||{};
    m.querySelectorAll('.f').forEach(d=>{const k=d.dataset.k,h=d.querySelector('.hint.err'),i=d.querySelector('.in');
      if(errs[k]){h.textContent=errs[k];h.hidden=false;h.style.display='block';i.classList.add('err')}else{h.hidden=true;h.style.display='none';i.classList.remove('err')}});
    const firstErr=Object.keys(errs)[0];
    if(firstErr){m.querySelector('#ff_'+firstErr).focus();const c=m.querySelector('.fm-card');c.classList.remove('shake');void c.offsetWidth;c.classList.add('shake');return}
    const btn=m.querySelector('button[type=submit]');btn.innerHTML='<span class="spinner"></span> Guardando…';btn.disabled=true;
    setTimeout(()=>{closeForm();
      if(editing){F.fields.forEach(f=>{if(f.col&&cells[f.col]&&v[f.k]!==undefined){const target=cells[f.col].querySelector('b')||cells[f.col];target.textContent=f.date?fmtD(v[f.k]):v[f.k]}});
        flash(opts.row);toast((F.edit||'Cambios')+': cambios guardados');return}
      if(kind==='miembro'){const list=opts.btn.closest('.f').querySelector('.list');const d=document.createElement('div');d.className='enter';
        d.innerHTML=`${av(v.u,avc[v.u])}<span style="flex:1">${pName(v.u)}</span>${pill(v.r,v.r==='Developer'?'mut':'acc')}<span class="muted">✕</span>`;list.appendChild(d);toast(F.msg(v));return}
      if(F.apply){F.apply(v);toast(F.msg(v));return}
      const tb=document.querySelector('#root .tw tbody');
      if(tb&&F.row){const tmp=document.createElement('tbody');tmp.innerHTML=F.row(v).trim();const tr=tmp.firstElementChild;tb.appendChild(tr);labelRow(tr);wire(tr);flash(tr);tr.scrollIntoView({behavior:'smooth',block:'center'})}
      toast(F.msg(v));
    },650);
  };
}
function closeForm(){const m=document.getElementById('fmodal');m.classList.remove('open');document.body.classList.remove('fm-lock')}
function flash(el){el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}

function confirmAction(b,t){
  const tr=b.closest('tr'),name=tr?.querySelector('b')?.textContent||tr?.children[1]?.textContent||'';
  const map={Eliminar:['Eliminar tarea',`Se eliminará “${name}”. Esta acción no se puede deshacer.`,'Eliminar'],
    Desactivar:['Desactivar usuario',`${name} ya no podrá iniciar sesión y se cerrarán sus sesiones activas.`,'Desactivar'],
    Activar:['Activar usuario',`${name} podrá volver a iniciar sesión.`,'Activar'],
    Cerrar:['Cerrar proyecto',`“${name}” quedará en solo lectura. Se conserva todo su historial.`,'Cerrar proyecto'],
    'Cerrar Sprint':['Cerrar Sprint','Las historias no terminadas regresarán al Product Backlog.','Cerrar Sprint']};
  const [ti,tx,ok]=map[t];const m=document.getElementById('fmodal');
  m.innerHTML=`<div class="fm-bg" data-x></div><div class="fm-card sm"><header><b>${ti}</b><button type="button" class="fm-x" data-x aria-label="Cerrar">✕</button></header><div class="fm-body"><p style="margin:0">${esc(tx)}</p></div><footer><button class="btn" data-x>Cancelar</button><button class="btn ${t==='Activar'?'pri':'danger'}" id="fmOk">${ok}</button></footer></div>`;
  m.classList.add('open');document.body.classList.add('fm-lock');m.querySelectorAll('[data-x]').forEach(x=>x.onclick=closeForm);
  m.querySelector('#fmOk').onclick=()=>{closeForm();
    if(t==='Eliminar'){tr.style.transition='opacity .3s,transform .3s';tr.style.opacity='0';tr.style.transform='translateX(30px)';setTimeout(()=>tr.remove(),300);toast('Tarea eliminada','warn');return}
    const p=tr.querySelector('td[data-label="Estado"] .pill');
    if(t==='Desactivar'){p.className='pill p-mut';p.textContent='Inactivo';b.textContent='Activar'}
    if(t==='Activar'){p.className='pill p-ok';p.textContent='Activo';b.textContent='Desactivar'}
    if(t==='Cerrar'){p.className='pill p-mut';p.textContent='Cerrado';b.remove()}
    if(t==='Cerrar Sprint'){p.className='pill p-ok';p.textContent='Cerrado';b.textContent='Editar'}
    flash(tr);toast(ok+': listo',t==='Activar'?'ok':'warn')};
  setTimeout(()=>m.querySelector('#fmOk').focus(),60);
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeForm();closeSheet?.()}});

function handleAction(b,t){
  if(b.closest('.fm-card'))return true;
  if((t==='Aceptar'||t==='Rechazar')&&b.closest('tr')){const tr=b.closest('tr'),p=tr.querySelector('.dec'),ok=t==='Aceptar';p.className='pill dec p-'+(ok?'ok':'bad');p.textContent=ok?'Aceptada':'Rechazada · vuelve al backlog';toast(tr.querySelector('.mono').textContent+(ok?' aceptada por el Product Owner':' rechazada: regresa al Product Backlog'),ok?'ok':'warn');flash(tr);return true}
  if(b.dataset.act){dailyAct(b);return true}
  if(BTN_FORM[t]){openForm(BTN_FORM[t],{btn:b});return true}
  if(t==='Editar'&&EDIT_FORM[cur]&&b.closest('tr')){openForm(EDIT_FORM[cur],{row:b.closest('tr')});return true}
  if(['Eliminar','Desactivar','Activar','Cerrar','Cerrar Sprint'].includes(t)&&b.closest('tr')){confirmAction(b,t);return true}
  if((t==='Cerrar sesión'||t==='Desbloquear')&&b.closest('tr')){const tr=b.closest('tr'),p=tr.querySelector('td[data-label="Evento"] .pill'),n=tr.querySelector('.who-cell').textContent.trim();
    if(t==='Desbloquear'){p.className='pill p-ok';p.textContent='Cuenta desbloqueada';toast('Cuenta de '+n+' desbloqueada')}else{p.className='pill p-mut';p.textContent='Sesión cerrada por admin';toast('Se cerró la sesión de '+n,'warn')}
    b.remove();flash(tr);return true}
  if(t==='+ Agregar criterio'){const d=document.createElement('div');d.className='row enter';d.style.flexWrap='nowrap';d.innerHTML='<input class="in" placeholder="Nuevo criterio de aceptación" aria-label="Criterio"><span class="muted" style="cursor:pointer">✕</span>';b.before(d);d.querySelector('input').focus();d.querySelector('span').onclick=()=>d.remove();return true}
  return false;
}

function openSheet(t,kan){
  const sh=document.getElementById('sheet'),cur=t.closest('.col');
  document.getElementById('sheetTitle').textContent='Mover '+t.querySelector('.mono').textContent.split('·')[0].trim()+' a…';
  const o=document.getElementById('sheetOpts');o.innerHTML='';
  kan.querySelectorAll('.col').forEach(c=>{const n=c.querySelector('h4').firstChild.textContent.trim();const b=document.createElement('button');
    b.className='sheet-opt'+(c===cur?' cur':'');b.innerHTML=`<span class="pill p-${st[n]}">${n}</span>${c===cur?'<span class="hint">Estado actual</span>':''}`;
    b.onclick=()=>{closeSheet();if(c!==cur)window._moveTo(t,c)};o.appendChild(b)});
  sh.classList.add('open');
}
function closeSheet(){document.getElementById('sheet').classList.remove('open')}
document.querySelectorAll('#sheet [data-close]').forEach(x=>x.onclick=closeSheet);
/* ===== Editor de fichas del tablero ===== */
(function(){
  const COLOR={Pendiente:'var(--muted)','En progreso':'var(--blue)','En revisión':'var(--amber)',Finalizado:'var(--green)'};
  const DEVS=[['LV','Luis Vargas'],['KJ','Karla Jiménez'],['MQ','Marco Quesada']];
  const ME=initials(SESSION.nombre);
  const box=document.createElement('div');box.className='ted';box.id='ted';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');document.body.appendChild(box);
  const e=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  let openId=null,lastFocus=null;
  function tToast(msg){document.querySelectorAll('.ted-toast').forEach(x=>x.remove());const t=document.createElement('div');t.className='ted-toast';t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),2400)}
  function select(id){document.querySelectorAll('.tk.sel').forEach(x=>x.classList.remove('sel'));const c=document.querySelector(`#root .tk[data-id="${id}"]`);if(c)c.classList.add('sel');return c}
  function close(){box.classList.remove('open');openId=null;document.querySelectorAll('.tk.sel').forEach(x=>x.classList.remove('sel'));lastFocus&&lastFocus.focus&&lastFocus.focus()}
  function rerender(id,msg){window._quiet=true;render();window._quiet=false;const c=document.querySelector(`#root .tk[data-id="${id}"]`);
    if(c){c.classList.add('ted-flash');setTimeout(()=>c.classList.remove('ted-flash'),1500);c.scrollIntoView({behavior:'smooth',block:'nearest',inline:'nearest'})}
    (window.toast||tToast)(msg)}
  function open(id){
    const T=TASKS.find(x=>x[0]===id);if(!T)return;openId=id;lastFocus=document.activeElement;select(id);
    const locked=view==='c'&&T[3]!==ME, owner=(DEVS.find(d=>d[0]===T[3])||[,T[3]])[1];
    const stories=STORIES.filter(s=>s[4]==='En Sprint'||s[4]==='Terminada');
    const dis=locked?' disabled':'';
    box.innerHTML=`<div class="ted-bg" data-x></div><form class="ted-card" novalidate>
      <header><div><span class="mono">${T[0]} · ${T[2]}</span><b>Editar tarea</b></div><button type="button" class="ted-x" data-x aria-label="Cerrar">✕</button></header>
      <div class="ted-body">
        ${locked?`<div class="ted-lock">Esta tarea es de ${e(owner)}. Solo puedes editar tus propias tareas; el Scrum Master puede editar todas.</div>`:''}
        <div class="f full"><label for="ted_t">Título</label><input id="ted_t" class="in" value="${e(T[1])}"${dis}><span class="hint err" id="ted_te" style="display:none">Escribe un título para la tarea.</span></div>
        <div class="f full"><label>Estado</label><div class="ted-states" role="group" aria-label="Estado">${Object.keys(COLOR).map(s=>`<button type="button" data-s="${s}" style="--c:${COLOR[s]}" aria-pressed="${s===T[5]}"${dis}><i></i>${s}</button>`).join('')}</div></div>
        <div class="f"><label for="ted_r">Responsable</label><select id="ted_r" class="in"${dis||(view==='c'?' disabled':'')}>${DEVS.map(d=>`<option value="${d[0]}"${d[0]===T[3]?' selected':''}>${d[1]}</option>`).join('')}</select></div>
        <div class="f"><label for="ted_h">Estimación (horas)</label><input id="ted_h" class="in" type="number" min="1" max="16" value="${T[4]}"${dis}><span class="hint err" id="ted_he" style="display:none">Usa entre 1 y 16 horas.</span></div>
        <div class="f"><label for="ted_hr">Horas reales</label><input id="ted_hr" class="in" type="number" min="0" max="40" value="${T[6]??0}"${dis}></div><div class="f"><label for="ted_d">Entrega (dd/mm hh:mm)</label><input id="ted_d" class="in" value="${e(T[7]||'')}"${dis}></div>
        <div class="f full"><label for="ted_s">Historia de usuario</label><select id="ted_s" class="in"${dis}>${stories.map(s=>`<option value="${s[0]}"${s[0]===T[2]?' selected':''}>${s[0]} · ${e(s[1].replace(/^Como [^,]+, quiero /,'').replace(/ para .*/,''))}</option>`).join('')}</select></div>
        <div class="f full"><label for="ted_c">Comentario de avance</label><textarea id="ted_c" class="in" placeholder="¿Qué avanzaste o qué falta?"${dis}></textarea></div>
        ${(()=>{const h=HIST.find(x=>x[2]===T[0]);return h?`<div class="f full"><span class="hint">Último cambio: ${e(h[1])} · ${h[0]}</span></div>`:''})()}
        <div id="ted_conf" class="ted-confirm" style="display:none"><b>¿Eliminar ${T[0]}? No se puede deshacer.</b><button type="button" class="btn sm" id="ted_no">Cancelar</button><button type="button" class="btn sm ted-del" id="ted_yes">Sí, eliminar</button></div>
      </div>
      <footer>${!locked&&view==='a'?'<button type="button" class="btn ted-del" id="ted_d">Eliminar</button>':''}<span class="sp"></span><button type="button" class="btn" data-x>${locked?'Cerrar':'Cancelar'}</button>${locked?'':'<button type="submit" class="btn pri">Guardar cambios</button>'}</footer></form>`;
    box.classList.add('open');
    box.querySelectorAll('[data-x]').forEach(x=>x.onclick=close);
    box.querySelectorAll('.ted-states button').forEach(b=>b.onclick=()=>box.querySelectorAll('.ted-states button').forEach(x=>x.setAttribute('aria-pressed',x===b)));
    const d=box.querySelector('#ted_d');if(d)d.onclick=()=>{box.querySelector('#ted_conf').style.display='flex'};
    const no=box.querySelector('#ted_no');if(no)no.onclick=()=>{box.querySelector('#ted_conf').style.display='none'};
    const yes=box.querySelector('#ted_yes');if(yes)yes.onclick=()=>{const i=TASKS.findIndex(x=>x[0]===id);TASKS.splice(i,1);box.classList.remove('open');openId=null;rerender(null,id+' eliminada del tablero')};
    box.querySelector('form').onsubmit=ev=>{ev.preventDefault();if(locked)return close();
      const t=box.querySelector('#ted_t').value.trim(),h=+box.querySelector('#ted_h').value;let bad=false;
      box.querySelector('#ted_te').style.display=t?'none':'block';box.querySelector('#ted_t').classList.toggle('err',!t);if(!t)bad=true;
      const okH=h>=1&&h<=16;box.querySelector('#ted_he').style.display=okH?'none':'block';box.querySelector('#ted_h').classList.toggle('err',!okH);if(!okH)bad=true;
      if(bad)return;
      const s=box.querySelector('.ted-states [aria-pressed="true"]').dataset.s,prev=T[5];
      T[1]=t;T[4]=h;T[5]=s;T[6]=+box.querySelector('#ted_hr').value||0;T[7]=box.querySelector('#ted_d').value.trim()||T[7];
      HIST.unshift([new Date().toLocaleDateString('es-CR',{day:'2-digit',month:'2-digit'})+' '+new Date().toLocaleTimeString('es-CR',{hour:'2-digit',minute:'2-digit'}),SESSION.nombre||'Usuario',id,prev!==s?'movió la tarea a “'+s+'”':'actualizó la tarea']);T[2]=box.querySelector('#ted_s').value;if(view==='a')T[3]=box.querySelector('#ted_r').value;
      box.classList.remove('open');openId=null;
      rerender(id,prev!==s?`${id} guardada y movida a “${s}”`:`${id}: cambios guardados`)};
    setTimeout(()=>{const f=box.querySelector(locked?'.ted-x':'#ted_t');f&&f.focus()},60);
  }
  document.getElementById('root').addEventListener('click',ev=>{const c=ev.target.closest('.tk[data-id]');if(!c||cur!=='hu08')return;ev.stopPropagation();open(c.dataset.id)});
  document.getElementById('root').addEventListener('keydown',ev=>{if((ev.key==='Enter'||ev.key===' ')&&ev.target.matches&&ev.target.matches('.tk[data-id]')&&cur==='hu08'){ev.preventDefault();open(ev.target.dataset.id)}});
  document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&box.classList.contains('open'))close()});
})();
window.toast=toast;
/* ===== Puente para los scripts de cada página (js/pages/*.page.js) =====
   Permiten cambiar los datos de ejemplo por los de la API y redibujar:
     Kadencia.data.USERS.length = 0; Kadencia.data.USERS.push(...); Kadencia.render(); */
window.Kadencia={
  data:{USERS,PROJS,STORIES,SPRS,TASKS,IMPS,RETRO,HIST,PEOPLE},
  // HU-02: estado de usuarios y acciones que define usuarios.page.js
  usuarios:{get state(){return USR},set(st){USR=st},get actions(){return USR_ACTIONS},set actions(a){USR_ACTIONS=a}},
  // HU-03: estado de proyectos y acciones que define proyectos.page.js
  proyectos:{get state(){return PRJ},set(st){PRJ=st},get actions(){return PRJ_ACTIONS},set actions(a){PRJ_ACTIONS=a}},
  // HU-04: estado del Product Backlog y acciones que define backlog.page.js
  backlog:{get state(){return BL},set(st){BL=st},get actions(){return BL_ACTIONS},set actions(a){BL_ACTIONS=a}},
  // HU-06: estado de la planificación y acciones que define sprint-planning.page.js
  plan:{get state(){return PLAN},set(st){PLAN=st},get actions(){return PLAN_ACTIONS},set actions(a){PLAN_ACTIONS=a}},
  // HU-05: estado de los Sprints y acciones que define sprints.page.js
  sprints:{get state(){return SPR},set(st){SPR=st},get actions(){return SPR_ACTIONS},set actions(a){SPR_ACTIONS=a}},
  // HU-07: estado de las tareas y acciones que define tareas.page.js
  tareas:{get state(){return TAR},set(st){TAR=st},get actions(){return TAR_ACTIONS},set actions(a){TAR_ACTIONS=a}},
  // HU-08: estado del tablero y acciones que define kanban.page.js
  kanban:{get state(){return KB},set(st){KB={...KB,...st}},get actions(){return KB_ACTIONS},set actions(a){KB_ACTIONS=a}},
  // HU-11: estado de la retrospectiva y acciones que define retrospectiva.page.js
  retro:{get state(){return RT},set(st){RT=st},get actions(){return RT_ACTIONS},set actions(a){RT_ACTIONS=a}},
  // HU-13: estado de la Daily Scrum y acciones que define daily.page.js
  daily:{get state(){return DLY},set(st){DLY=st},get actions(){return DLY_ACTIONS},set actions(a){DLY_ACTIONS=a}},
  // HU-09: estado de los impedimentos y acciones que define impedimentos.page.js (set mezcla los cambios con el estado actual)
  impedimentos:{get state(){return IMP},set(p){IMP={...IMP,...p}},get actions(){return IMP_ACTIONS},set actions(a){IMP_ACTIONS=a}},
  // HU-10: estado del dashboard y acciones que define dashboard.page.js
  dashboard:{get state(){return DASH},set(p){DASH={...DASH,...p}},get actions(){return DASH_ACTIONS},set actions(a){DASH_ACTIONS=a}},
  // HU-16: estado del Planning Poker y acciones que define poker.page.js (set mezcla los cambios con el estado actual)
  poker:{get state(){return POK},set(p){POK={...POK,...p}},get actions(){return POK_ACTIONS},set actions(a){POK_ACTIONS=a}},
  render:()=>{window._quiet=true;render();window._quiet=false},
  toast,initials,session:SESSION,page:cur,view,isDemo:IS_DEMO
};
render();
})();
