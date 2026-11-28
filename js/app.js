/* VITALIA 1.4.1 · Aplicación (interfaz, almacenamiento y avisos). Usa js/nucleo.js. */
'use strict';

/* =========================================================
   ALMACENAMIENTO LOCAL (IndexedDB, con respaldo en memoria)
   ========================================================= */
var Store = {
  db:null, persistente:false, mem:{kv:new Map(), ev:[]},
  abrir: async function(){
    try {
      if (!('indexedDB' in window)) throw new Error('sin IndexedDB');
      this.db = await new Promise(function(res, rej){
        var r = indexedDB.open('vitalia', 1);
        r.onupgradeneeded = function(){
          var db = r.result;
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          if (!db.objectStoreNames.contains('eventos')) db.createObjectStore('eventos', {autoIncrement:true});
        };
        r.onsuccess = function(){ res(r.result); };
        r.onerror = function(){ rej(r.error); };
        r.onblocked = function(){ rej(new Error('bloqueada')); };
      });
      this.persistente = true;
    } catch (e) { this.db = null; this.persistente = false; }
  },
  _tx: function(store, modo, fn){
    var db = this.db;
    return new Promise(function(res, rej){
      var tx = db.transaction(store, modo); var out;
      var r = fn(tx.objectStore(store));
      if (r) r.onsuccess = function(){ out = r.result; };
      tx.oncomplete = function(){ res(out); };
      tx.onerror = function(){ rej(tx.error); };
      tx.onabort = function(){ rej(tx.error); };
    });
  },
  get: async function(k){
    if (!this.db) return this.mem.kv.get(k);
    try { return await this._tx('kv','readonly', function(st){ return st.get(k); }); }
    catch (e) { return this.mem.kv.get(k); }
  },
  set: async function(k, v){
    this.mem.kv.set(k, v);
    if (!this.db) return;
    try { await this._tx('kv','readwrite', function(st){ return st.put(v, k); }); }
    catch (e) { this.persistente = false; }
  },
  evento: async function(e){
    this.mem.ev.push(e);
    if (!this.db) return;
    try { await this._tx('eventos','readwrite', function(st){ return st.add(e); }); } catch (err) {}
  },
  contarEventos: async function(){
    if (!this.db) return this.mem.ev.length;
    try { return await this._tx('eventos','readonly', function(st){ return st.count(); }); }
    catch (e) { return this.mem.ev.length; }
  },
  exportar: async function(){
    var kv = {}, eventos = [];
    if (!this.db) {
      this.mem.kv.forEach(function(v, k){ kv[k] = v; }); eventos = this.mem.ev.slice();
    } else {
      var db = this.db;
      await new Promise(function(res, rej){
        var tx = db.transaction('kv','readonly'); var c = tx.objectStore('kv').openCursor();
        c.onsuccess = function(){ var cur = c.result; if (cur) { kv[cur.key] = cur.value; cur.continue(); } };
        tx.oncomplete = res; tx.onerror = function(){ rej(tx.error); };
      });
      eventos = await this._tx('eventos','readonly', function(st){ return st.getAll(); });
    }
    return {app:'VITALIA', version:VERSION, exportado:new Date().toISOString(), kv:kv, eventos:eventos || []};
  },
  importar: async function(datos){
    await this.borrarTodo();
    var self = this;
    var claves = Object.keys(datos.kv);
    for (var k = 0; k < claves.length; k++) await self.set(claves[k], datos.kv[claves[k]]);
    if (!this.db) { this.mem.ev = (datos.eventos || []).slice(); return; }
    await this._tx('eventos','readwrite', function(st){ (datos.eventos || []).forEach(function(e){ st.add(e); }); return null; });
  },
  borrarTodo: async function(){
    this.mem = {kv:new Map(), ev:[]};
    if (!this.db) return;
    await this._tx('kv','readwrite', function(st){ return st.clear(); });
    await this._tx('eventos','readwrite', function(st){ return st.clear(); });
  }
};

/* =========================================================
   APP ANDROID (Capacitor): avisos con la app cerrada, botón Atrás
   y respaldo por el menú de compartir. En el navegador no hace nada.
   ========================================================= */
var Nativo = {
  activo: !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform() && window.capacitorExports),
  P:{}, firma:null, timer:null, permiso:'prompt', exactas:null, cola:[], listo:false, programados:0,
  plugin: function(n){ if (!this.P[n]) this.P[n] = window.capacitorExports.registerPlugin(n); return this.P[n]; },
  iniciar: async function(){
    if (!this.activo) return;
    var self = this, LN = this.plugin('LocalNotifications'), App = this.plugin('App');
    try { await LN.createChannel({id:'vitalia', name:'Recordatorios de VITALIA', description:'Actividades del día y ayuno', importance:4, visibility:1, vibration:true}); } catch (e) {}
    try {
      await LN.registerActionTypes({types:Object.keys(TIPOS).map(function(k){
        return {id:'act-'+k, actions:[{id:'completada', title:TIPOS[k].hecho}, {id:'posponer15', title:'Posponer 15 min'}]};
      })});
    } catch (e) {}
    try {
      LN.addListener('localNotificationActionPerformed', function(a){
        self.cola.push({accion:a.actionId, extra:(a.notification && a.notification.extra) || {}}); self.procesarCola();
      });
      App.addListener('backButton', function(){
        if (S.hoja) { S.hoja = null; render(); }
        else if (S.onboarding && S.onboarding.paso > 0) { S.onboarding.paso--; S.onboarding.error = null; render(); }
        else if (!S.onboarding && S.tab !== 'hoy') { S.tab = 'hoy'; S.ayunoFlujo = null; render(); window.scrollTo(0,0); }
        else App.exitApp();
      });
      App.addListener('appStateChange', function(st){ if (st.isActive) { tick(); self.firma = null; self.reprogramar(); } });
    } catch (e) {}
    await this.leerPermisos();
  },
  leerPermisos: async function(){
    var LN = this.plugin('LocalNotifications');
    try { this.permiso = (await LN.checkPermissions()).display; } catch (e) { this.permiso = 'denied'; }
    try { this.exactas = (await LN.checkExactNotificationSetting()).exact_alarm; } catch (e) { this.exactas = null; }
  },
  pedirPermiso: async function(){
    try { this.permiso = (await this.plugin('LocalNotifications').requestPermissions()).display; } catch (e) { this.permiso = 'denied'; }
    return this.permiso === 'granted';
  },
  pedirExactas: async function(){
    try { this.exactas = (await this.plugin('LocalNotifications').changeExactNotificationSetting()).exact_alarm; } catch (e) {}
    this.firma = null; this.reprogramar();
  },
  /* Botones de la notificación: «Ya lo hice» y «Posponer 15 min». */
  procesarCola: async function(){
    if (!this.listo) return;
    while (this.cola.length) {
      var c = this.cola.shift(), ex = c.extra;
      if (ex.tipo === 'actividad' && S.dia && ex.fecha === S.dia.fecha && (c.accion === 'completada' || c.accion === 'posponer15')) {
        var it = S.dia.items.find(function(i){ return i.id === ex.instId; }) || S.dia.items.find(function(i){ return i.plantillaId === ex.plantillaId; });
        if (it) { await accionExterna(it.id, c.accion); continue; }
      }
      if (!S.onboarding) { S.tab = ex.tipo === 'revision' ? 'semana' : 'hoy'; render(); }
    }
  },
  reprogramar: function(){
    if (!this.activo || !this.listo || !S.dia || !S.prefs) return;
    var self = this; clearTimeout(this.timer);
    this.timer = setTimeout(function(){ self._reprogramar(); }, 600);
  },
  _reprogramar: async function(){
    var LN = this.plugin('LocalNotifications');
    var firma = JSON.stringify([S.prefs, S.dia.fecha, S.dia.items.map(function(i){ return [i.id, i.estado, i.horaActual]; }),
      S.plantillas, S.ayuno, (S.ayunos || []).slice(-3), S.revisiones, this.permiso, this.exactas]);
    if (firma === this.firma) return;
    this.firma = firma;
    try {
      var pend = await LN.getPending();
      if (pend.notifications && pend.notifications.length) await LN.cancel({notifications:pend.notifications.map(function(n){ return {id:n.id}; })});
      this.programados = 0;
      if (!S.prefs.notificaciones || this.permiso !== 'granted') return;
      var plan = Programador.planificar({fecha:S.dia.fecha, items:S.dia.items, plantillas:S.plantillas, ahoraMs:Date.now(), prefs:S.prefs, ayuno:S.ayuno, ayunos:S.ayunos,
        revision:S.perfil && S.perfil.creado <= sumarDias(S.dia.fecha, -6) ? {vistas:S.revisiones} : null});
      if (!plan.length) return;
      var exacta = this.exactas === 'granted';
      await LN.schedule({notifications:plan.map(function(n, k){
        var o = {id:k+1, title:n.titulo, body:n.cuerpo, channelId:'vitalia', smallIcon:'ic_stat_vitalia', iconColor:'#2F6B4F',
          schedule:{at:new Date(n.at), allowWhileIdle:true}, isExactNotification:exacta,
          extra:{tipo:n.tipo, fecha:n.fecha, plantillaId:n.plantillaId || null, instId:n.instId || null}};
        if (n.tipo === 'actividad') o.actionTypeId = 'act-'+(TIPOS[n.tipoAct] ? n.tipoAct : 'personal');
        return o;
      })});
      this.programados = plan.length;
    } catch (e) { this.firma = null; }
  }
};

/* =========================================================
   ESTADO
   ========================================================= */
var S = {
  perfil:null, plantillas:[], pesos:[], prefs:null, descartadas:{},
  dia:null, historial:[], diario:{}, diarios:[], sugerencias:[],
  tab:'hoy', abierto:null, posponerDe:null, horaDe:null,
  onboarding:null, edicion:null, toast:null, totalEventos:0,
  confirmarBorrado:false, recienCreado:false, reloj:null, diarioAbierto:false,
  importPendiente:null, descargas:null, avisoPermiso:null,
  ayuno:{activo:false}, ayunos:[], ayunoFlujo:null, ayunoAccion:null, ayunoSnooze:0, confirmarPausa:false,
  comidas:[], recientesProp:[], hoja:null, ultimaPropuesta:{}, metaEditar:false, metaNueva:false,
  comidasDias:{}, reto:null, retosHist:[], retoTerminado:null, eligiendoReto:false, logros:{}, logroNuevo:null,
  revisiones:{}, revisionPendiente:false, racha:null, alertas:[], anilloDetalle:false, contadorComidas:0,
  heroClave:null, recienHecho:null, celebrar:false, celebradas:{}, primerHero:true, rachaPrev:null
};
function yaCelebrado(clave){ if (S.celebradas[clave]) return true; S.celebradas[clave] = 1; Store.set('celebradas', S.celebradas); S.celebrar = true; return false; }
function msHoy(hhmm){ return msDe(S.dia ? S.dia.fecha : diaKey(), hhmm); }
function estadoAyuno(){
  var e = Ayuno.estado(S.ayuno, S.ayunos, Date.now(), diaKey(), ahoraDia());
  e.pospuesto = e.modo === 'listo' && Date.now() < S.ayunoSnooze;
  return e;
}
async function guardarAyunos(){ S.ayunos = S.ayunos.slice(-90); await Store.set('ayunos', S.ayunos); }
function tendenciaActual(){ var t = Tendencia.calcular(S.pesos); return t.length ? t[t.length-1].tendencia : (S.perfil ? S.perfil.peso : null); }
function planActual(){ return S.perfil ? Nutricion.plan(Object.assign({}, S.perfil, {pesoTendencia:tendenciaActual()})) : null; }
/* Con antecedente de trastorno de la conducta alimentaria no se muestran números de comida. */
function puedeContar(){ return !(S.perfil && S.perfil.seguridad && S.perfil.seguridad.tca); }
function conMetas(){ var pl = planActual(); return puedeContar() && pl && pl.modo !== 'supervisado'; }
function modoComida(){ return (S.perfil && S.perfil.modoComida) || 'calorias'; }
function consumidoHoy(){ return Comer.delDia(S.comidas); }
var $ = function(s){ return document.querySelector(s); };
var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };

function momento(){ var h = new Date().getHours(); return (h >= 5 && h < 12) ? 'manana' : (h >= 12 && h < 18) ? 'tarde' : 'noche'; }
function saludo(){ var m = momento(); return m === 'manana' ? 'Buenos días' : m === 'tarde' ? 'Buenas tardes' : 'Buenas noches'; }
function tipo(i){ return TIPOS[i.tipo] || TIPOS.personal; }
function pregunta(i){ return tipo(i).q || ('¿Hiciste esto: '+i.nombre.toLowerCase()+'?'); }
function minuscula(s){ return s.charAt(0).toLowerCase()+s.slice(1); }

async function registrar(i, de, a, origen){
  S.totalEventos++;
  await Store.evento({ts:Date.now(), fecha:i.fecha, instId:i.id, plantillaId:i.plantillaId, tipo:i.tipo,
    de:de, a:a, origen:origen, horaProgramada:i.horaProgramada, horaActual:i.horaActual, horaReal:i.horaReal});
}
async function guardarDia(){ await Store.set('dia:'+S.dia.fecha, S.dia.items); }

/* =========================================================
   CICLO DEL DÍA
   ========================================================= */
async function prepararDia(){
  var hoy = diaKey();
  var ultimo = await Store.get('ultimoDia');
  if (ultimo && ultimo !== hoy) {
    var previa = await Store.get('dia:'+ultimo);
    if (previa) {
      var c = Agenda.cerrarDia(previa);
      for (var k = 0; k < c.length; k++) await registrar(c[k].i, c[k].de, 'no_confirmada', 'sistema');
      await Store.set('dia:'+ultimo, previa);
    }
  }
  var items = await Store.get('dia:'+hoy);
  if (!items) {
    var desde = (S.perfil.creado === hoy) ? ahoraDia() - 30 : null;
    items = Agenda.generar(S.plantillas, hoy, desde);
    await Store.set('dia:'+hoy, items);
  }
  S.dia = {fecha:hoy, items:items};
  await Store.set('ultimoDia', hoy);

  S.historial = []; S.diarios = []; S.comidasDias = {};
  for (var d = 1; d <= 60; d++) {
    var f = sumarDias(hoy, -d);
    var it = await Store.get('dia:'+f); if (it) S.historial.push({fecha:f, items:it});
    if (d <= 14) { var di = await Store.get('diario:'+f); if (di) S.diarios.push({fecha:f, d:di}); }
    if (d <= 8) S.comidasDias[f] = await Store.get('comidas:'+f) || [];
  }
  S.diario = await Store.get('diario:'+hoy) || {};
  S.comidas = await Store.get('comidas:'+hoy) || [];
  S.recientesProp = [];
  for (var r = 1; r <= 3; r++) { (S.comidasDias[sumarDias(hoy, -r)] || []).forEach(function(c){ if (c.origen) S.recientesProp.push(c.origen); }); }
  if (S.contadorComidas === 0) { var nC = S.comidas.length; Object.keys(S.comidasDias).forEach(function(k){ nC += S.comidasDias[k].length; }); if (nC) { S.contadorComidas = nC; Store.set('contadorComidas', nC); } }
  calcularSugerencias();
  await tick(false);
}
/* Una sugerencia a la vez y, una vez respondida, ninguna más ese día. Primero las de horario. */
function calcularSugerencias(){
  S.sugerencias = Aprendizaje.sugerencias(S.historial, S.plantillas, S.descartadas, S.dia.fecha)
    .sort(function(a, b){ return (a.tipo === 'horario' ? 0 : 1) - (b.tipo === 'horario' ? 0 : 1); });
  if (S.ayuno && S.ayuno.activo) {
    var d = S.descartadas.ayuno;
    if (!d || diasEntre(d, S.dia.fecha) >= Aprendizaje.REGLAS.pausaDias) {
      var e = Ayuno.evaluarNivel(S.ayunos, S.diarios, S.ayuno, S.dia.fecha);
      if (e) S.sugerencias.unshift(e);
    }
  }
}

async function tick(renderizar){
  if (!S.dia || S.onboarding) return;
  if (S.dia.fecha !== diaKey()) { await prepararDia(); render(); return; }
  var ahora = ahoraDia(), cambio = false;
  var c = Agenda.vencer(S.dia.items, ahora);
  for (var k = 0; k < c.length; k++) { await registrar(c[k].i, c[k].de, 'pendiente', 'sistema'); cambio = true; }
  var avisosHoy = S.dia.items.reduce(function(s, i){ return s + (i.avisos || 0); }, 0);
  var pend = Agenda.ordenar(S.dia.items).filter(function(i){ return i.estado === 'pendiente'; });
  for (var j = 0; j < pend.length; j++) {
    if (Recordatorios.debeAvisar(pend[j], ahora, S.prefs, avisosHoy)) {
      Recordatorios.marcar(pend[j], ahora); avisosHoy++; cambio = true;
      notificar(pend[j]);
    }
  }
  // Ayuno: cierre de los que nadie confirmó y avisos de inicio y de ventana abierta
  if (Ayuno.vencer(S.ayunos, Date.now()).length) { await guardarAyunos(); cambio = true; }
  var ea = estadoAyuno();
  if (ea.modo === 'listo' && !ea.sesion.avisoListo) {
    ea.sesion.avisoListo = true; await guardarAyunos(); cambio = true;
    notificarTexto('Tu ventana de comida está abierta', 'Ayuno de '+fmtDur(ea.prog.transcurrido)+' completo. Rompe el ayuno con proteína y verduras.', 'ayuno');
  }
  if (ea.modo === 'iniciar' && S.ayuno.avisoInicio !== S.dia.fecha) {
    S.ayuno.avisoInicio = S.dia.fecha; await Store.set('ayuno', S.ayuno); cambio = true;
    notificarTexto('¿Terminaste tu última comida?', 'Tu ayuno '+S.ayuno.nivel+' empieza al cerrar tu ventana. Confírmalo en VITALIA.', 'ayuno');
  }
  if (S.tab === 'hoy' && (ea.modo === 'en_curso' || ea.modo === 'listo')) cambio = true;
  if (cambio) {
    await guardarDia();
    if (renderizar !== false && !S.horaDe && !S.posponerDe && !document.activeElement.matches('input,textarea,select')) render();
  }
  var n = pend.length + (ea.modo === 'iniciar' || (ea.modo === 'listo' && !ea.pospuesto) ? 1 : 0);
  document.title = n ? '('+n+') VITALIA' : 'VITALIA';
}
function iniciarReloj(){
  if (S.reloj) return;
  S.reloj = setInterval(function(){ tick(); }, 30000);
  document.addEventListener('visibilitychange', function(){ if (!document.hidden) tick(); });
}

/* =========================================================
   AVISOS DEL SISTEMA
   ========================================================= */
function permisoNotif(){ return ('Notification' in window) ? Notification.permission : 'no-disponible'; }
async function notificar(i){
  if (Nativo.activo) return;
  if (!S.prefs.notificaciones || permisoNotif() !== 'granted' || document.visibilityState === 'visible') return;
  var t = tipo(i);
  var opciones = {body:i.nombre+', programado para las '+fmtHora(i.horaActual), tag:i.id, renotify:true,
    icon:'iconos/icono-192.png', data:{id:i.id},
    actions:[{action:'completada', title:t.hecho}, {action:'posponer15', title:'Posponer 15 min'}]};
  try {
    var reg = ('serviceWorker' in navigator) ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) { await reg.showNotification(pregunta(i), opciones); return; }
    delete opciones.actions;
    var n = new Notification(pregunta(i), opciones);
    n.onclick = function(){ window.focus(); n.close(); };
  } catch (e) {}
}
async function notificarTexto(titulo, cuerpo, tag){
  if (Nativo.activo) return;
  if (!S.prefs.notificaciones || permisoNotif() !== 'granted' || document.visibilityState === 'visible') return;
  var o = {body:cuerpo, tag:tag, renotify:true, icon:'iconos/icono-192.png', data:{}};
  try {
    var reg = ('serviceWorker' in navigator) ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) { await reg.showNotification(titulo, o); return; }
    var n = new Notification(titulo, o); n.onclick = function(){ window.focus(); n.close(); };
  } catch (e) {}
}
async function accionExterna(id, acc){
  if (!S.dia) return;
  S.tab = 'hoy';
  if (acc === 'completada') await accion(id, 'completada');
  else if (acc === 'posponer15') await accion(id, 'pospuesta', {min:15});
  else render();
}
async function activarNotificaciones(activar){
  if (!activar) { S.prefs.notificaciones = false; await Store.set('prefs', S.prefs); S.avisoPermiso = null; render(); return; }
  if (Nativo.activo) {
    if (await Nativo.pedirPermiso()) { S.prefs.notificaciones = true; S.avisoPermiso = null; await Store.set('prefs', S.prefs); }
    else { S.prefs.notificaciones = false; S.avisoPermiso = 'Android tiene bloqueados los avisos de VITALIA. Actívalos en Ajustes, Aplicaciones, VITALIA, Notificaciones, y vuelve a encenderlos aquí.'; }
    Nativo.firma = null; render(); return;
  }
  if (!('Notification' in window)) { S.avisoPermiso = 'Este navegador no permite avisos del sistema.'; render(); return; }
  var p = Notification.permission;
  if (p === 'default') { try { p = await Notification.requestPermission(); } catch (e) { p = 'denied'; } }
  if (p === 'granted') { S.prefs.notificaciones = true; S.avisoPermiso = null; await Store.set('prefs', S.prefs); }
  else { S.prefs.notificaciones = false; S.avisoPermiso = 'El navegador bloqueó los avisos. Puedes permitirlos en la configuración del sitio y volver a activarlos aquí.'; }
  render();
}

/* =========================================================
   ACCIONES SOBRE ACTIVIDADES
   ========================================================= */
async function accion(id, a, opciones){
  var i = S.dia.items.find(function(x){ return x.id === id; });
  if (!i) return;
  var antes = Object.assign({}, i); var de = i.estado;
  if (!Agenda.aplicar(i, a, opciones, ahoraDia())) return;
  await registrar(i, de, a, 'usuario');
  await guardarDia();
  S.abierto = null; S.posponerDe = null; S.horaDe = null;
  if (a === 'completada') { S.recienHecho = i.id; vibrar(12); } else vibrar(8);
  // Comer termina el ayuno: confirmar una comida es confirmar que se rompió.
  var extra = '', antesAy = null, sa = Ayuno.enCurso(S.ayunos);
  if (sa && COMIDAS.indexOf(i.tipo) !== -1 && (a === 'completada' || a === 'en_curso')) {
    antesAy = JSON.stringify(S.ayunos);
    if (Ayuno.cerrar(sa, msHoy(a === 'completada' ? i.horaReal : i.inicio))) {
      await guardarAyunos();
      extra = ' Ayuno de '+fmtDur(sa.fin - sa.inicio)+(sa.estado === 'completado' ? ', completo.' : '.');
      if (sa.estado === 'completado') S.celebrar = true;
    } else antesAy = null;
  }
  mostrarToast(mensajeTras(i, a)+extra, antes, antesAy);
  if (a === 'completada' && COMIDAS.indexOf(i.tipo) !== -1 && puedeContar() && S.perfil.preguntarComida !== false && !opciones_sinHoja(opciones)
      && !S.comidas.some(function(c){ return c.instId === i.id; })) abrirHoja({modo:'menu', instId:i.id, momento:i.tipo});
  render();
}
function opciones_sinHoja(o){ return !!(o && o.sinHoja); }
function mensajeTras(i, a){
  if (a === 'completada') return frase('Anotado: '+minuscula(i.nombre)+' a las '+fmtHora(i.horaReal));
  if (a === 'pospuesta') return frase('Te vuelvo a preguntar a las '+fmtHora(i.horaActual));
  if (a === 'en_curso') return 'Avísame cuando termines.';
  return 'Anotado. Seguimos con lo siguiente.';
}
async function deshacer(){
  var t = S.toast; if (!t) return;
  if (t.antesAyunos) { S.ayunos = JSON.parse(t.antesAyunos); await guardarAyunos(); }
  if (!t.antes) { ocultarToast(); render(); return; }
  var idx = S.dia.items.findIndex(function(x){ return x.id === t.antes.id; });
  if (idx === -1) return;
  var actual = S.dia.items[idx];
  S.dia.items[idx] = t.antes;
  await registrar(t.antes, actual.estado, t.antes.estado, 'deshacer');
  await guardarDia();
  ocultarToast(); render();
}
var toastTimer = null;
function mostrarToast(texto, antes, antesAyunos){
  S.toast = {texto:texto, antes:antes || null, antesAyunos:antesAyunos || null};
  clearTimeout(toastTimer);
  toastTimer = setTimeout(ocultarToast, 6000);
}
function ocultarToast(){ S.toast = null; clearTimeout(toastTimer); renderToast(); }
function renderToast(){
  var z = $('#toast-zona');
  if (!S.toast) { z.innerHTML = ''; return; }
  z.innerHTML = '<div class="toast" role="status"><span>'+esc(S.toast.texto)+'</span>'+
    (S.toast.antes || S.toast.antesAyunos ? '<button data-a="deshacer">Deshacer</button>' : '')+'</div>';
}

/* =========================================================
   VISTAS: HOY
   ========================================================= */
function bannerHTML(){
  if (Store.persistente) return '';
  return '<p class="aviso">Este navegador no permite guardar datos aquí, así que lo que registres se perderá al cerrar la página. Prueba en otro navegador o fuera del modo privado.</p>';
}
function accionesHTML(i, ctx){
  var t = tipo(i);
  if (S.posponerDe === i.id) {
    return '<div class="acciones"><p class="sub">¿Cuánto lo pospongo?</p><div class="chips">'+
      [15,30,60].map(function(m){ return '<button class="btn btn-sec" data-a="posponer" data-id="'+i.id+'" data-min="'+m+'">'+(m === 60 ? '1 hora' : m+' min')+'</button>'; }).join('')+
      '</div><div class="links"><button class="btn-text" data-a="cancelar">Cancelar</button></div></div>';
  }
  if (S.horaDe === i.id) {
    return '<div class="acciones"><label class="sub" for="hora-'+ctx+'-'+i.id+'">¿A qué hora lo hiciste?</label>'+
      '<input type="time" id="hora-'+ctx+'-'+i.id+'" value="'+deMin(ahoraMin())+'">'+
      '<div class="btn-row"><button class="btn btn-main" data-a="hora-guardar" data-id="'+i.id+'" data-ctx="'+ctx+'">Guardar</button>'+
      '<button class="btn btn-sec" data-a="cancelar">Cancelar</button></div></div>';
  }
  if (i.estado === 'en_curso') {
    return '<div class="acciones"><button class="btn btn-main" data-a="hacer" data-id="'+i.id+'" data-e="completada">'+esc(t.fin)+'</button>'+
      '<button class="btn btn-sec" data-a="hacer" data-id="'+i.id+'" data-e="no_realizada">No pude hacerlo</button></div>';
  }
  return '<div class="acciones">'+
    '<button class="btn btn-main" data-a="hacer" data-id="'+i.id+'" data-e="completada">'+esc(t.hecho)+'</button>'+
    '<div class="btn-row"><button class="btn btn-sec" data-a="hacer" data-id="'+i.id+'" data-e="en_curso">'+esc(t.curso)+'</button>'+
    '<button class="btn btn-sec" data-a="posponer-abrir" data-id="'+i.id+'">Posponer</button></div>'+
    '<div class="links"><button class="btn-text" data-a="hora-abrir" data-id="'+i.id+'">Lo hice a otra hora</button>'+
    (COMIDAS.indexOf(i.tipo) !== -1 ? '<button class="btn-text" data-a="sugerir" data-m="'+i.tipo+'">¿Qué como?</button>' : '')+
    '<button class="btn-text" data-a="hacer" data-id="'+i.id+'" data-e="no_realizada">'+esc(t.no)+'</button></div></div>';
}
function heroHTML(){
  var items = Agenda.ordenar(S.dia.items);
  var enCurso = items.find(function(i){ return i.estado === 'en_curso'; });
  var pend = items.filter(function(i){ return i.estado === 'pendiente'; });
  var c = '';
  if (enCurso) {
    c = '<p class="meta">'+esc(enCurso.nombre)+': empezaste a las '+fmtHora(enCurso.inicio || enCurso.horaActual)+'</p>'+
        '<h1 class="q">¿Ya terminaste?</h1>'+accionesHTML(enCurso, 'hero');
  } else if (pend.length) {
    // Lo más reciente es lo que importa ahora; lo anterior sigue en «Tu día».
    var i = pend[pend.length-1];
    var pos = i.pospuestas ? ' (pospuesto '+(i.pospuestas === 1 ? 'una vez' : i.pospuestas+' veces')+')' : '';
    c = '<p class="meta">'+esc(i.nombre)+', programado para las '+fmtHora(i.horaActual)+pos+'</p>'+
        '<h1 class="q">'+esc(pregunta(i))+'</h1>'+guiaHTML(i)+accionesHTML(i, 'hero');
    if (pend.length > 1) c += '<p class="mas">Tienes '+(pend.length-1)+(pend.length === 2 ? ' actividad más' : ' actividades más')+' por confirmar más abajo, en tu día.</p>';
  } else if (ayunoEnHero()) {
    c = ayunoCuerpo(estadoAyuno(), true);
  } else {
    var sig = items.find(function(i){ return i.estado === 'programada' || i.estado === 'pospuesta'; });
    if (sig) {
      c = '<h1 class="q">Todo al día.</h1><p class="sig">'+frase('Lo siguiente: '+esc(minuscula(sig.nombre))+' a las '+fmtHora(sig.horaActual))+'</p>';
    } else if (items.length) {
      var h = items.filter(function(i){ return i.estado === 'completada'; }).length;
      c = '<h1 class="q">Por hoy no queda nada pendiente.</h1><p class="sig">Registraste '+h+' de '+items.length+' actividades como hechas. Mañana seguimos.</p>';
    } else if (S.plantillas.length) {
      c = '<h1 class="q">Hoy no tienes nada programado.</h1><p class="sig">Si quieres, agrega algo para hoy en Agenda.</p>';
    } else {
      c = '<h1 class="q">Tu día está libre.</h1><p class="sig">Agrega actividades en Agenda y aparecerán aquí.</p>';
    }
  }
  var clave = (enCurso ? 'c'+enCurso.id : pend.length ? 'p'+pend[pend.length-1].id+(S.posponerDe || S.horaDe ? 'x' : '') : ayunoEnHero() ? 'a'+estadoAyuno().modo : 't'+items.length);
  var entra = S.heroClave !== null && S.heroClave !== clave; S.heroClave = clave;
  var aparece = S.primerHero; S.primerHero = false;
  return '<section class="ahora" data-momento="'+momento()+'">'+paisajeSVG(momento()).replace('class="paisaje"', 'class="paisaje'+(aparece ? ' aparece' : '')+'"')+
    '<div class="contenido'+(entra ? ' entra' : '')+'">'+c+'</div></section>';
}
function guiaHTML(i){
  var rompe = !!Ayuno.enCurso(S.ayunos);
  var t = Guia.instruccion(i, S.dia.items, conMetas() ? planActual() : null, rompe, conMetas() ? consumidoHoy() : null);
  if (!conMetas()) t = Guia.consejo(i, rompe);
  return t ? '<p class="guia">'+esc(t)+'</p>' : '';
}
function ayunoEnHero(){
  if (S.dia.items.some(function(i){ return i.estado === 'en_curso' || i.estado === 'pendiente'; })) return false;
  var e = estadoAyuno();
  return e.modo === 'iniciar' || e.modo === 'en_curso' || (e.modo === 'listo' && !e.pospuesto);
}
function ultimaComidaHoy(){
  var h = null;
  S.dia.items.forEach(function(i){ if (COMIDAS.indexOf(i.tipo) !== -1 && i.estado === 'completada' && i.horaReal && (!h || ordenMin(i.horaReal) > ordenMin(h))) h = i.horaReal; });
  return h && ahoraDia() - ordenMin(h) <= 240 && ordenMin(h) <= ahoraDia() ? h : null;
}
function relojAyuno(se, p){
  return '<div class="reloj-ayuno" role="progressbar" aria-label="Avance del ayuno" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(p.pct*100)+'">'+
    '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" class="pista"/>'+
    '<circle cx="60" cy="60" r="52" pathLength="100" class="lleno" transform="rotate(-90 60 60)" '+Anim.trazo('ayuno-reloj', p.pct*100, true)+'/></svg>'+
    '<div class="centro"><b>'+fmtDur(p.transcurrido)+'</b><span>de '+se.objetivoH+' h</span></div></div>';
}
function ayunoCuerpo(e, enHero){
  var niv = S.ayuno.nivel, A = S.ayunoAccion, out = '';
  var guia = Ayuno.guia(e), g = guia ? '<p class="guia">'+esc(guia)+'</p>' : '';
  var seg = '<p class="nota-seg">'+esc(Ayuno.SEGURIDAD)+'</p>';
  var horaInput = function(label, accion){
    return '<div class="acciones"><label class="sub" for="ayuno-hora">'+label+'</label><input type="time" id="ayuno-hora" value="'+deMin(ahoraMin())+'">'+
      '<div class="btn-row"><button class="btn btn-main" data-a="'+accion+'">Guardar</button><button class="btn btn-sec" data-a="ayuno-cancelar">Cancelar</button></div></div>';
  };
  if (e.modo === 'iniciar') {
    var ult = ultimaComidaHoy();
    out = '<p class="meta">Ayuno '+niv+'. Tu ventana de comida cerró a las '+fmtHora(e.ventana.fin)+'</p><h2 class="q">¿Terminaste tu última comida?</h2>'+g+
      (A === 'hora-inicio' ? horaInput('¿A qué hora terminaste de comer?', 'ayuno-hora-inicio') :
        '<div class="acciones">'+(ult ? '<button class="btn btn-main" data-a="ayuno-iniciar" data-hora="'+ult+'">Sí, ayuno desde las '+fmtHora(ult)+'</button>'
                                      : '<button class="btn btn-main" data-a="ayuno-iniciar">Sí, empiezo ahora</button>')+
        '<button class="btn btn-sec" data-a="ayuno-accion" data-v="hora-inicio">Terminé a otra hora</button>'+
        '<div class="links"><button class="btn-text" data-a="ayuno-omitir">Hoy no hago ayuno</button></div></div>');
  } else if (e.modo === 'en_curso' || e.modo === 'listo') {
    var se = e.sesion, p = e.prog, listo = e.modo === 'listo';
    var ayer = diaKey(new Date(se.inicio)) !== diaKey() ? ' de ayer' : '';
    out = '<p class="meta">Ayuno '+se.nivel+', desde las '+fmtHora(hhmmDeMs(se.inicio))+ayer+'</p>'+
      (enHero ? '<h2 class="q">'+(listo ? 'Tu ventana está abierta.' : 'Ayuno en curso.')+'</h2>'+relojAyuno(se, p)
              : '<h2 class="q">'+(listo ? 'Tu ventana está abierta.' : 'Llevas '+fmtDur(p.transcurrido)+'.')+'</h2>'+
                '<div class="barra-ayuno" role="progressbar" aria-label="Avance del ayuno" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(p.pct*100)+'"><i '+Anim.ancho('ayuno-barra', p.pct*100)+'></i></div>')+
      '<p class="sig">'+(listo ? frase('Llevas '+fmtDur(p.transcurrido)+' de ayuno; tu meta eran '+se.objetivoH+' h')
                              : frase('Termina a las '+fmtHora(hhmmDeMs(p.finPrevisto))+'; faltan '+fmtDur(p.restante)))+'</p>'+g;
    if (A === 'hora-fin') out += horaInput('¿A qué hora comiste?', 'ayuno-hora-fin');
    else if (A === 'romper') out += '<div class="acciones"><p class="sub">¿Vas a comer ahora? Llevas '+fmtDur(p.transcurrido)+'.</p>'+
      '<div class="btn-row"><button class="btn btn-main" data-a="ayuno-cerrar">Sí, voy a comer</button><button class="btn btn-sec" data-a="ayuno-cancelar">Sigo en ayuno</button></div></div>';
    else if (listo) out += '<div class="acciones"><button class="btn btn-main" data-a="ayuno-cerrar">Ya comí</button>'+
      '<button class="btn btn-sec" data-a="ayuno-accion" data-v="hora-fin">Comí a otra hora</button>'+
      (e.pospuesto ? '' : '<div class="links"><button class="btn-text" data-a="ayuno-snooze">Sigo un rato más</button></div>')+'</div>';
    else out += '<div class="acciones"><button class="btn btn-sec" data-a="ayuno-accion" data-v="romper">Romper el ayuno ahora</button></div>';
    out += seg;
  } else if (e.modo === 'ventana') {
    var prev = e.anterior && e.anterior.fin && (Date.now() - e.anterior.fin < 20*HORA_MS) ? e.anterior : null;
    out = '<p class="meta">Ayuno '+niv+'</p><h2 class="q">Ventana de comida: '+fmtHora(e.ventana.inicio)+' a '+fmtHora(e.ventana.fin)+'</h2>'+
      (prev ? '<p class="sig">'+frase('Último ayuno: '+fmtDur(prev.fin - prev.inicio)+(prev.estado === 'completado' ? ', completo' : ''))+'</p>' : '')+
      (e.deHoy && e.deHoy.estado === 'omitido' ? '<p class="sig">Hoy decidiste no hacer ayuno.</p>' : '')+
      '<div class="links"><button class="btn-text" data-a="ayuno-iniciar">Ya terminé de comer por hoy: empezar el ayuno</button></div>';
  }
  return out;
}
function ayunoTarjetaHTML(){
  if (!S.ayuno.activo || ayunoEnHero()) return '';
  return '<section class="ayuno-card" aria-label="Ayuno">'+ayunoCuerpo(estadoAyuno())+'</section>';
}
function sugerenciaHTML(){
  if (S.descartadas.__respondidaEl === S.dia.fecha) return '';
  var s = S.sugerencias[0]; if (!s) return '';
  if (s.tipo === 'ayuno-subir' || s.tipo === 'ayuno-bajar') {
    var v = Ayuno.ventana({nivel:s.a, fin:S.ayuno.fin}), txt;
    if (s.tipo === 'ayuno-subir') txt = 'Completaste '+s.completos+' de tus últimos '+s.total+' ayunos '+s.de+' sin hambre fuerte. ¿Quieres pasar a '+s.a+'? '+frase('Tu ventana de comida sería de '+fmtHora(v.inicio)+' a '+fmtHora(v.fin));
    else {
      var partes = [];
      if (s.rotos >= Ayuno.REGLAS.maxRotosBajar) partes.push(s.rotos+' de '+s.total+' terminaron antes de tiempo');
      if (s.hambre >= Ayuno.REGLAS.hambreAltaBajar) partes.push('anotaste mucha hambre '+s.hambre+' días');
      txt = 'Esta semana el ayuno '+s.de+' te costó: '+partes.join(' y ')+'. Es normal. ¿Volvemos a '+s.a+' por un tiempo?';
    }
    return '<section class="sugerencia" aria-label="Sugerencia"><p class="sub">Tu ayuno</p><p>'+esc(txt)+'</p>'+
      '<div class="acciones"><button class="btn btn-main" data-a="sug-ayuno" data-nivel="'+s.a+'">'+(s.tipo === 'ayuno-subir' ? 'Sí, probar '+s.a : 'Sí, volver a '+s.a)+'</button>'+
      '<div class="links"><button class="btn-text" data-a="sug-descartar" data-id="ayuno">Seguir en '+s.de+'</button></div></div></section>';
  }
  if (s.tipo === 'ayuno-pausa') {
    return '<section class="sugerencia" aria-label="Sugerencia"><p class="sub">Tu ayuno</p>'+
      '<p>El ayuno no te está resultando cómodo, y está bien: no le sirve a todo el mundo. Tu plan de calorías funciona igual sin él. ¿Lo pausamos?</p>'+
      '<div class="acciones"><button class="btn btn-main" data-a="ayuno-ir-pausa">Pausar el ayuno</button>'+
      '<div class="links"><button class="btn-text" data-a="sug-descartar" data-id="ayuno">Seguir intentando</button></div></div></section>';
  }
  if (s.tipo === 'horario') {
    return '<section class="sugerencia" aria-label="Sugerencia"><p class="sub">Tu horario real</p>'+
      '<p>'+frase('En tus últimos '+s.muestras+' registros, '+esc(minuscula(s.nombre))+' fue hacia las '+fmtHora(s.nueva))+
      ' ¿Lo paso de las '+fmtHora(s.actual)+' a las '+fmtHora(s.nueva)+'?</p>'+
      '<div class="acciones"><button class="btn btn-main" data-a="sug-aceptar" data-id="'+s.plantillaId+'" data-hora="'+s.nueva+'">Sí, cambiar la hora</button>'+
      '<div class="links"><button class="btn-text" data-a="sug-descartar" data-id="'+s.plantillaId+'">Dejarlo como está</button></div></div></section>';
  }
  return '<section class="sugerencia" aria-label="Sugerencia"><p class="sub">Para ajustar</p>'+
    '<p>En '+s.fallidas+' de los últimos '+s.de+' días, '+esc(minuscula(s.nombre))+' quedó sin hacer o sin responder. A veces es la hora o el día lo que no encaja. ¿Quieres ajustarla?</p>'+
    '<div class="acciones"><button class="btn btn-main" data-a="tab" data-tab="agenda">Cambiar hora o días</button>'+
    '<div class="links"><button class="btn-text" data-a="sug-descartar" data-id="'+s.plantillaId+'">Dejarla así</button></div></div></section>';
}
function estadoTexto(i){
  switch (i.estado) {
    case 'completada': return 'Hecho a las '+fmtHora(i.horaReal);
    case 'pospuesta': return 'Pospuesto; era a las '+fmtHora(i.horaProgramada);
    case 'pendiente': return 'Por confirmar';
    case 'en_curso': return 'En curso';
    case 'no_realizada': return 'Hoy no';
    case 'no_confirmada': return 'Sin confirmar';
    default: return 'Programado';
  }
}
function diaHTML(){
  var items = Agenda.ordenar(S.dia.items);
  if (!items.length) return '';
  return '<h2 class="sec">Tu día</h2><ol class="dia">'+items.map(function(i){
    var fin = FINALES.has(i.estado);
    var abierto = S.abierto === i.id && !fin;
    var horaVis = (i.estado === 'completada' && i.horaReal) ? i.horaReal : i.horaActual;
    return '<li class="fila e-'+i.estado+(S.recienHecho === i.id ? ' pop' : '')+'"><span class="hora">'+fmtHora(horaVis)+'</span><span class="punto" aria-hidden="true">'+icono(i.estado === 'completada' ? 'check' : i.tipo)+'</span><div>'+
      '<button class="fila-btn" data-a="abrir" data-id="'+i.id+'" aria-expanded="'+abierto+'"'+(fin ? ' disabled' : '')+'>'+
      '<span class="nombre">'+esc(i.nombre)+'</span><span class="estado">'+estadoTexto(i)+'</span></button>'+
      (abierto ? accionesHTML(i, 'fila') : '')+'</div></li>';
  }).join('')+'</ol>';
}
var ESCALAS = [
  {k:'animo',    t:'¿Cómo está tu ánimo?',        o:['Bajo','Regular','Bien','Muy bien']},
  {k:'energia',  t:'¿Cómo está tu energía?',      o:['Baja','Media','Alta']},
  {k:'hambre',   t:'¿Cómo ha estado tu hambre?',  o:['Poca','Normal','Mucha']},
  {k:'descanso', t:'¿Cómo dormiste anoche?',      o:['Mal','Regular','Bien']}
];
function diarioHTML(){
  var d = S.diario || {};
  var hecho = ESCALAS.some(function(e){ return d[e.k]; }) || d.nota;
  return '<details class="diario" id="diario"'+(S.diarioAbierto ? ' open' : '')+'><summary>Diario de hoy</summary>'+
    '<p class="ayuda" style="margin-bottom:16px">Opcional. Toca lo que aplique; se guarda solo.</p>'+
    ESCALAS.map(function(e){
      return '<fieldset class="escala"><legend>'+e.t+'</legend><div class="segmentos">'+e.o.map(function(o){
        return '<button data-a="diario" data-k="'+e.k+'" data-v="'+o+'" aria-pressed="'+(d[e.k] === o)+'">'+o+'</button>';
      }).join('')+'</div></fieldset>';
    }).join('')+
    '<div class="campo"><label for="diario-nota">Algo para recordar de hoy</label>'+
    '<textarea id="diario-nota" data-diario-nota placeholder="Un logro, una dificultad, cómo te sentiste…">'+esc(d.nota || '')+'</textarea>'+
    '<p class="estado-guardado" id="diario-estado">'+(hecho ? 'Guardado.' : '')+'</p></div></details>';
}

/* =========================================================
   VISTAS: PROGRESO
   ========================================================= */
function graficaPeso(serie){
  var datos = serie.slice(-60);
  if (datos.length < 2) return '';
  var W = 340, H = 170, ml = 38, mr = 10, mt = 10, mb = 24;
  var f0 = datos[0].fecha, fN = datos[datos.length-1].fecha, span = Math.max(1, diasEntre(f0, fN));
  var vals = []; datos.forEach(function(d){ vals.push(d.peso, d.tendencia); });
  var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  if (max - min < 2) { var c = (max+min)/2; min = c - 1; max = c + 1; }
  min -= 0.3; max += 0.3;
  var x = function(f){ return ml + diasEntre(f0, f)/span*(W-ml-mr); };
  var y = function(v){ return mt + (max-v)/(max-min)*(H-mt-mb); };
  var g = '';
  [max-0.3, (max+min)/2, min+0.3].forEach(function(v){
    g += '<line class="eje" x1="'+ml+'" x2="'+(W-mr)+'" y1="'+y(v).toFixed(1)+'" y2="'+y(v).toFixed(1)+'"/>'+
         '<text x="'+(ml-6)+'" y="'+(y(v)+4).toFixed(1)+'" text-anchor="end">'+fmtNum(v,1)+'</text>';
  });
  var fc = function(f){ return esc(fechaDeKey(f).toLocaleDateString('es-CO',{day:'numeric',month:'short'})); };
  g += '<text x="'+ml+'" y="'+(H-6)+'">'+fc(f0)+'</text><text x="'+(W-mr)+'" y="'+(H-6)+'" text-anchor="end">'+fc(fN)+'</text>';
  g += datos.map(function(d){ return '<circle class="punto-peso" cx="'+x(d.fecha).toFixed(1)+'" cy="'+y(d.peso).toFixed(1)+'" r="3"/>'; }).join('');
  g += '<path class="linea-tend" d="'+datos.map(function(d, k){ return (k ? 'L' : 'M')+x(d.fecha).toFixed(1)+' '+y(d.tendencia).toFixed(1); }).join(' ')+'"/>';
  return '<p class="leyenda-graf"><span><i></i>Tendencia</span><span><i class="p"></i>Pesajes</span></p>'+
    '<svg class="grafica" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Gráfica de peso y tendencia">'+g+'</svg>';
}
function semanaHTML(){
  var hoy = S.dia.fecha, cols = '', tot = 0, hechas = 0;
  for (var k = 6; k >= 0; k--) {
    var f = sumarDias(hoy, -k);
    var items = k === 0 ? S.dia.items : ((S.historial.find(function(d){ return d.fecha === f; }) || {}).items || []);
    var r = resumenDia(items); tot += r.total; hechas += r.hechas;
    var pct = r.total ? r.hechas/r.total*100 : 0;
    cols += '<div class="col"><div class="tubo" title="'+r.hechas+' de '+r.total+'"><i style="height:'+pct.toFixed(0)+'%"></i></div>'+
      '<span class="'+(k === 0 ? 'hoy' : '')+'">'+DIAS_CORTOS[fechaDeKey(f).getDay()]+'</span></div>';
  }
  return '<div class="semana" role="img" aria-label="Actividades hechas por día">'+cols+'</div>'+
    '<p class="ayuda">'+(tot ? 'En los últimos 7 días registraste como hechas '+hechas+' de '+tot+' actividades.' : 'Aún no hay actividades registradas.')+'</p>';
}
function ayunosProgresoHTML(){
  var lista = S.ayunos.filter(function(x){ return x.estado !== 'en_curso'; }).slice(-7).reverse();
  if (!S.ayuno.activo && !lista.length) return '';
  var et = {completado:'Completo', roto:'Terminado antes', no_confirmado:'Sin confirmar', omitido:'No hubo ayuno'};
  var hechos = lista.filter(function(x){ return x.estado === 'completado' || x.estado === 'roto'; });
  var comp = hechos.filter(function(x){ return x.estado === 'completado'; }).length;
  return '<section class="bloque"><h3>Ayunos</h3>'+
    (lista.length ? '<p class="ayuda">'+(hechos.length ? 'De tus últimos '+hechos.length+' ayunos, completaste '+comp+'.' : 'Aún no hay ayunos terminados.')+'</p>'+
      '<ul class="lista-pesos">'+lista.map(function(x){
        return '<li><span>'+esc(fechaDeKey(x.fecha).toLocaleDateString('es-CO',{weekday:'short',day:'numeric',month:'short'}))+' · '+x.nivel+'</span><b>'+
          (x.fin ? fmtDur(x.fin - x.inicio)+', ' : '')+et[x.estado].toLowerCase()+'</b></li>'; }).join('')+'</ul>'
     : '<p class="ayuda">Cuando completes tu primer ayuno, verás aquí cómo te va.</p>')+'</section>';
}
function progresoHTML(){
  var serie = Tendencia.calcular(S.pesos);
  var ult = serie[serie.length-1];
  var cambio = Tendencia.cambio(serie, 28);
  var txtCambio = cambio
    ? (Math.abs(cambio.valor) < 0.2 ? 'Tu tendencia está estable en las últimas '+Math.max(1, Math.round(cambio.dias/7))+' semanas.'
       : 'En las últimas '+Math.max(1, Math.round(cambio.dias/7))+' semanas tu tendencia '+(cambio.valor < 0 ? 'bajó ' : 'subió ')+fmtNum(Math.abs(cambio.valor),1)+' kg.')
    : 'Con dos semanas de pesajes te mostraré cómo va tu tendencia. Un solo día no dice mucho.';
  var diarios = S.diarios.slice(0, 5);
  return '<h1 class="titulo">Tu progreso</h1>'+
    '<section class="bloque" style="margin-top:12px"><h3>Peso</h3>'+
    (ult ? '<p class="cifra">'+fmtNum(ult.tendencia,1)+' kg</p><p class="ayuda">Tendencia actual. '+txtCambio+'</p>' : '<div class="vacio">'+icono('balanza')+'<p class="ayuda">Registra tu peso para empezar a ver tu tendencia.</p></div>')+
    (S.perfil.meta && S.perfil.meta.estado === 'activa' ? '<p class="ayuda" style="margin-top:10px">Meta actual: '+fmtNum(S.perfil.meta.peso,1)+' kg. Llevas '+Math.round(Metas.progreso(S.perfil.meta, ult ? ult.tendencia : S.perfil.peso)*100)+' % del camino.</p>'+
      '<div class="barra"><i '+Anim.ancho('meta-prog', Metas.progreso(S.perfil.meta, ult ? ult.tendencia : S.perfil.peso)*100)+'></i></div>' : '')+
    graficaPeso(serie)+
    '<div class="campo" style="margin-top:16px"><label for="nuevo-peso">Peso de hoy (kg)</label>'+
    '<input id="nuevo-peso" inputmode="decimal" autocomplete="off" placeholder="'+fmtNum(S.perfil.peso,1)+'"></div>'+
    '<p class="ayuda">Para comparar mejor, pésate en condiciones parecidas, por ejemplo al levantarte.</p>'+
    '<p class="error" id="peso-error" role="alert"></p>'+
    '<button class="btn btn-primary btn-wide" data-a="peso-guardar">Guardar peso</button></section>'+
    ayunosProgresoHTML()+
    '<section class="bloque"><h3>Hábitos de la semana</h3>'+semanaHTML()+(S.perfil.creado <= sumarDias(S.dia.fecha, -6) ? '<button class="btn btn-ghost btn-wide" style="margin-top:12px" data-a="tab" data-tab="semana">Ver el resumen de la semana</button>' : '')+'</section>'+
    logrosHTML()+
    '<section class="bloque"><h3>Diario</h3>'+
    (diarios.length ? '<ul class="registro-diario">'+diarios.map(function(x){
      var partes = ESCALAS.filter(function(e){ return x.d[e.k]; }).map(function(e){ return e.k === 'animo' ? 'ánimo '+x.d[e.k].toLowerCase() : e.k === 'energia' ? 'energía '+x.d[e.k].toLowerCase() : e.k === 'hambre' ? 'hambre '+x.d[e.k].toLowerCase() : 'dormiste '+x.d[e.k].toLowerCase(); });
      return '<li><b>'+esc(fechaDeKey(x.fecha).toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'short'}))+'</b>'+
        esc(partes.join(', '))+(x.d.nota ? (partes.length ? '. ' : '')+esc(x.d.nota) : '')+'</li>';
    }).join('')+'</ul>' : '<p class="ayuda">Cuando uses el diario de Hoy, verás aquí tus últimos días.</p>')+
    '</section>';
}

/* =========================================================
   VISTAS: PLAN, AGENDA, PERFIL
   ========================================================= */
function planHTML(){
  var p = S.perfil, r = planActual();
  var out = '<h1 class="titulo">Tu plan de energía</h1>';
  if (S.recienCreado) out += '<p class="intro">Listo. Estos son tus números de partida; tu agenda del día ya está armada.</p>';
  r.avisos.forEach(function(a){ out += '<p class="aviso">'+esc(a)+'</p>'; });
  var getR = Math.round(r.get);
  if (r.modo === 'supervisado') {
    out += '<div class="meta-kcal"><span class="num">'+fmtNum(Math.round(r.get/10)*10)+'</span><span class="u">kcal al día</span></div>'+
           '<p>Es lo que tu cuerpo gasta aproximadamente en un día. No es una meta para bajar de peso.</p>';
  } else {
    var sub = r.modo === 'bajar' && r.deficit > 0
      ? 'Unas '+fmtNum(Math.round(r.deficit))+' kcal menos que tu gasto estimado de '+fmtNum(getR)+' kcal. Un ritmo moderado, pensado para sostenerse.'
      : (r.mantenimiento ? 'Igual a tu gasto estimado: estás en tu fase de mantenimiento.' : 'Igual a tu gasto estimado: la idea es mantener tu peso.');
    out += '<div class="meta-kcal"><span class="num">'+fmtNum(r.objetivo)+'</span><span class="u">kcal al día</span></div><p>'+sub+'</p>';
    if (r.ajuste) out += '<p class="ayuda">Incluye un ajuste de '+(r.ajuste > 0 ? '+' : '−')+Math.abs(r.ajuste)+' kcal acordado en tu revisión semanal, según tu tendencia. <button class="btn-text" data-a="ajuste-reset">Quitar el ajuste</button></p>';
    var kcal = [r.proteina*4, r.grasa*9, r.carbos*4], tot = kcal[0]+kcal[1]+kcal[2] || 1;
    var filas = [['Proteína', r.proteina, kcal[0]], ['Grasas', r.grasa, kcal[1]], ['Carbohidratos', r.carbos, kcal[2]]];
    out += '<ul class="macros">'+filas.map(function(f){
      return '<li><div class="fila-m"><b>'+f[0]+'</b><span>'+fmtNum(f[1])+' g</span></div><div class="barra"><i style="width:'+(f[2]/tot*100).toFixed(1)+'%"></i></div></li>';
    }).join('')+'</ul>';
  }
  var sexoTxt = p.sexo === 'h' ? '+ 5' : '− 161';
  var factorTxt = String(r.factor).replace('.', ',');
  out += '<details><summary>Cómo se calcula</summary><ol class="pasos">'+
    '<li><b>Metabolismo basal</b>, con la ecuación de Mifflin-St Jeor:<span class="formula">10 × '+fmtNum(p.peso,1)+' kg + 6,25 × '+fmtNum(p.estatura)+' cm − 5 × '+p.edad+' años '+sexoTxt+' = '+fmtNum(Math.round(r.tmb))+' kcal</span></li>'+
    '<li><b>Gasto diario</b>, según tu actividad ('+FACTORES[p.actividad].t.toLowerCase()+'):<span class="formula">'+fmtNum(Math.round(r.tmb))+' × '+factorTxt+' = '+fmtNum(getR)+' kcal</span></li>';
  if (r.modo === 'bajar') {
    out += '<li><b>Meta diaria</b>: 20 % menos que tu gasto, sin pasar de 500 kcal de diferencia ni bajar de '+fmtNum(r.piso)+' kcal.<span class="formula">'+fmtNum(getR)+' − '+fmtNum(Math.round(r.deficit))+' ≈ '+fmtNum(r.objetivo)+' kcal</span></li>';
  }
  if (r.modo !== 'supervisado') {
    out += '<li><b>Proteína</b>: 1,6 g por kilo de tu peso de referencia, que es el menor entre tu peso actual y el peso con IMC 25 para tu estatura.<span class="formula">1,6 × '+fmtNum(r.pesoRef,1)+' kg ≈ '+fmtNum(r.proteina)+' g</span></li>'+
           '<li><b>Grasas</b>: 30 % de las calorías, a 9 kcal por gramo. <b>Carbohidratos</b>: el resto, a 4 kcal por gramo.</li>';
  }
  out += '</ol><p class="nota">Tu IMC actual es '+fmtNum(r.imc,1)+'.</p></details>'+
    '<p class="nota">Son estimaciones orientativas y no reemplazan una evaluación médica o nutricional. El plan usa tu último peso registrado; los cambios de un solo día no lo vuelven a calcular de forma brusca porque la meta solo se mueve unas pocas kilocalorías por kilo.</p>';
  out += metaPlanHTML() + comidaPlanHTML();
  out += '<section class="bloque"><h3>Ayuno intermitente</h3>';
  if (S.ayuno.activo) {
    var va = Ayuno.ventana(S.ayuno);
    out += '<p>Nivel '+S.ayuno.nivel+'. '+frase('Comes de '+fmtHora(va.inicio)+' a '+fmtHora(va.fin))+' La meta de calorías es la misma; el ayuno solo reduce las horas en las que comes.</p>'+
      '<button class="btn btn-ghost btn-wide" data-a="tab" data-tab="ayuno">Ajustar mi ayuno</button>';
  } else if (Ayuno.elegible(p).ok) {
    out += '<p class="ayuda" style="margin-bottom:12px">Opcional. Comer dentro de una ventana de horas ayuda a muchas personas a cumplir su meta de calorías. VITALIA te guía en cada momento.</p>'+
      '<button class="btn btn-ghost btn-wide" data-a="tab" data-tab="ayuno">Conocer el ayuno</button>';
  } else {
    out += '<p class="ayuda">Por lo que indicaste en tu evaluación, VITALIA no te propone ayuno. Si te interesa, consúltalo con tu médico o nutricionista.</p>';
  }
  out += '</section>';
  if (S.recienCreado) out += '<button class="btn btn-primary btn-wide" data-a="tab" data-tab="hoy">Ir a mi día</button>';
  return out;
}
function ayunoVistaHTML(){
  var f = S.ayunoFlujo, out = '';
  if (S.ayuno.activo && !f) {
    var va = Ayuno.ventana(S.ayuno), nv = NIVELES_AYUNO[S.ayuno.nivel];
    out = '<h1 class="titulo">Tu ayuno</h1><p class="intro">Nivel '+nv.t+'. '+nv.d+'</p>'+
      '<dl class="datos"><dt>Ventana de comida</dt><dd>'+fmtHora(va.inicio)+' a '+fmtHora(va.fin)+'</dd><dt>Desde</dt><dd>'+esc(fechaDeKey(S.ayuno.desde).toLocaleDateString('es-CO',{day:'numeric',month:'long'}))+'</dd></dl>'+
      '<button class="btn btn-primary btn-wide" data-a="af-editar">Cambiar nivel u horario</button>';
    if (S.confirmarPausa) {
      out += '<section class="bloque"><p class="aviso">Al pausar, VITALIA deja de guiarte con el ayuno'+(S.ayuno.respaldoPlantillas ? ' y vuelve a poner tus comidas como estaban antes de activarlo' : '')+'. Puedes activarlo de nuevo cuando quieras.</p>'+
        '<div class="pie"><button class="btn btn-ghost" data-a="ayuno-pausa-no">Cancelar</button><button class="btn btn-primary" data-a="ayuno-pausa-si">Pausar el ayuno</button></div></section>';
    } else out += '<div class="pie"><button class="btn btn-ghost solo" data-a="ayuno-pausa">Pausar el ayuno</button></div>';
    return out;
  }
  if (!f) f = S.ayunoFlujo = {paso:'info', nivel:'12:12', fin:finSugerido(), cond:{}};
  var el = Ayuno.elegible(S.perfil);
  var volver = '<button class="btn btn-ghost" data-a="af-salir">Volver</button>';
  if (f.paso === 'info') {
    out = '<h1 class="titulo">Ayuno intermitente</h1>'+
      '<p>Consiste en comer dentro de una ventana de horas y no comer el resto del día. La mayor parte del ayuno ocurre mientras duermes.</p>'+
      '<p>Funciona porque ayuda a comer menos, no por un efecto especial: los estudios muestran que, con las mismas calorías, se baja de peso de forma parecida con o sin ayuno. Por eso tu meta diaria no cambia; el ayuno es una forma de cumplirla más fácil.</p>'+
      '<p>VITALIA te dirá cuándo empieza y termina tu ayuno, qué puedes tomar mientras tanto, con qué romperlo, y ajustará el nivel según cómo te vaya.</p>';
    if (!el.ok) out += '<p class="aviso">Por lo que indicaste en tu evaluación, el ayuno necesita acompañamiento de tu médico o nutricionista, así que VITALIA no lo activa.</p><div class="pie">'+volver+'</div>';
    else out += '<div class="pie">'+volver+'<button class="btn btn-primary" data-a="af-paso" data-paso="chequeo">Continuar</button></div>';
  } else if (f.paso === 'chequeo') {
    out = '<h1 class="titulo">Antes de empezar</h1><p class="intro">Marca lo que aplique en tu caso. Si marcas algo, el ayuno debe hacerse con acompañamiento médico.</p>'+
      Ayuno.CONDICIONES.map(function(c){ return '<label class="opcion"><input type="checkbox" data-af-cond="'+c.k+'"'+(f.cond[c.k] ? ' checked' : '')+'><div><b>'+c.t+'</b></div></label>'; }).join('')+
      '<div class="pie"><button class="btn btn-ghost" data-a="af-paso" data-paso="info">Atrás</button><button class="btn btn-primary" data-a="af-chequeo">Continuar</button></div>';
  } else if (f.paso === 'bloqueado') {
    out = '<h1 class="titulo">Mejor con acompañamiento</h1><p class="aviso">Con lo que marcaste, ayunar puede bajarte el azúcar o interferir con tu tratamiento. Consúltalo con tu médico antes de intentarlo. Tu plan de calorías sigue funcionando igual sin ayuno.</p><div class="pie">'+volver+'</div>';
  } else if (f.paso === 'nivel') {
    var vn = Ayuno.ventana(f);
    out = '<h1 class="titulo">Tu nivel y tu horario</h1><p class="intro">Empieza por 12:12 aunque te sientas capaz de más: VITALIA te propondrá subir cuando estés lista o listo.</p>'+
      ORDEN_AYUNO.map(function(k){ var n = NIVELES_AYUNO[k];
        return '<label class="opcion"><input type="radio" name="af-nivel" data-af-nivel="'+k+'"'+(f.nivel === k ? ' checked' : '')+'><div><b>'+n.t+(k === '12:12' ? ' (recomendado para empezar)' : '')+'</b><span>'+n.d+'</span></div></label>'; }).join('')+
      '<div class="campo" style="margin-top:18px"><label for="af-fin">¿A qué hora terminas normalmente tu última comida?</label><input type="time" id="af-fin" data-af-fin value="'+f.fin+'">'+
      '<p class="ayuda" id="af-ventana">'+(Ayuno.finValido(f.fin) ? frase('Tu ventana de comida sería de '+fmtHora(vn.inicio)+' a '+fmtHora(vn.fin)) : 'Elige una hora entre la 1:00 p. m. y las 11:00 p. m.')+'</p></div>'+
      '<p class="error" id="af-error" role="alert"></p>'+
      '<div class="pie"><button class="btn btn-ghost" data-a="'+(S.ayuno.activo ? 'af-salir' : 'af-paso')+'" data-paso="chequeo">'+(S.ayuno.activo ? 'Cancelar' : 'Atrás')+'</button><button class="btn btn-primary" data-a="af-vista">Ver cómo queda mi día</button></div>';
  } else if (f.paso === 'vista') {
    var base = S.ayuno.activo && S.ayuno.respaldoPlantillas ? S.ayuno.respaldoPlantillas : S.plantillas;
    var r = Ayuno.ajustarComidas(base, f);
    out = '<h1 class="titulo">Así quedaría tu día</h1><p class="intro">Ayuno '+f.nivel+'. Comes de '+fmtHora(r.ventana.inicio)+' a '+fmtHora(r.ventana.fin)+' y ayunas el resto del día.</p>'+
      (r.cambios.length ? '<ul class="cambios">'+r.cambios.map(function(c){
        return '<li>'+(c.accion === 'quitar' ? '<b>'+esc(c.nombre)+'</b> se quita (quedaba muy cerca de otra comida dentro de la ventana)' : '<b>'+esc(c.nombre)+'</b> pasa de las '+fmtHora(c.de)+' a las '+fmtHora(c.a))+'</li>'; }).join('')+'</ul>'
        : '<p>Tus comidas ya caben en la ventana: no hay que mover nada.</p>')+
      '<p class="ayuda">Los vasos de agua y el resto de actividades se mantienen. Podrás cambiar cualquier hora en Agenda.</p>'+
      '<div class="pie"><button class="btn btn-ghost" data-a="af-paso" data-paso="nivel">Atrás</button><button class="btn btn-primary" data-a="af-activar">'+(S.ayuno.activo ? 'Guardar cambios' : 'Activar el ayuno')+'</button></div>';
  }
  return out;
}
function finSugerido(){
  var cena = S.plantillas.filter(function(p){ return p.tipo === 'cena'; }).sort(function(a,b){ return aMin(b.hora) - aMin(a.hora); })[0];
  var m = cena ? aMin(cena.hora) + 45 : aMin('19:30');
  m = Math.round(m/15)*15;
  return deMin(Math.min(aMin(Ayuno.REGLAS.finMax), Math.max(aMin(Ayuno.REGLAS.finMin), m)));
}
async function activarAyuno(){
  var f = S.ayunoFlujo, previo = S.ayuno;
  var respaldo = (previo.activo && previo.respaldoPlantillas) ? previo.respaldoPlantillas : JSON.parse(JSON.stringify(S.plantillas));
  var cfg = {activo:true, nivel:f.nivel, fin:f.fin, desde:(previo.activo && previo.desde) || diaKey(), respaldoPlantillas:respaldo, avisoInicio:previo.avisoInicio || null};
  var r = Ayuno.ajustarComidas(respaldo, cfg);
  // Conserva las actividades que no son comidas y que se agregaron después de activar el ayuno
  var idsResp = new Set(respaldo.map(function(p){ return p.id; }));
  var extras = S.plantillas.filter(function(p){ return !idsResp.has(p.id); });
  S.plantillas = r.plantillas.concat(extras).sort(function(a,b){ return ordenMin(a.hora) - ordenMin(b.hora); });
  await Store.set('plantillas', S.plantillas);
  S.ayuno = cfg; await Store.set('ayuno', S.ayuno);
  S.dia.items = Agenda.sincronizar(S.dia.items, S.plantillas, S.dia.fecha, ahoraDia() - 30);
  await guardarDia(); calcularSugerencias();
  S.ayunoFlujo = null; S.tab = 'hoy';
  mostrarToast(frase((previo.activo ? 'Ayuno actualizado' : 'Ayuno activado')+'. Comes de '+fmtHora(r.ventana.inicio)+' a '+fmtHora(r.ventana.fin)));
  render(); window.scrollTo(0,0);
}
async function pausarAyuno(){
  var sa = Ayuno.enCurso(S.ayunos);
  if (sa) { Ayuno.cerrar(sa, Date.now()); await guardarAyunos(); }
  if (S.ayuno.respaldoPlantillas) {
    var idsResp = new Set(S.ayuno.respaldoPlantillas.map(function(p){ return p.id; }));
    var idsAntes = new Set(S.plantillas.map(function(p){ return p.id; }));
    var extras = S.plantillas.filter(function(p){ return !idsResp.has(p.id) && COMIDAS.indexOf(p.tipo) === -1; });
    S.plantillas = S.ayuno.respaldoPlantillas.concat(extras).sort(function(a,b){ return ordenMin(a.hora) - ordenMin(b.hora); });
    await Store.set('plantillas', S.plantillas);
    S.dia.items = Agenda.sincronizar(S.dia.items, S.plantillas, S.dia.fecha, ahoraDia() - 30);
    await guardarDia();
  }
  S.ayuno = {activo:false}; await Store.set('ayuno', S.ayuno);
  S.confirmarPausa = false; calcularSugerencias(); S.tab = 'hoy';
  mostrarToast('Ayuno en pausa. Tu plan de calorías sigue igual.'); render(); window.scrollTo(0,0);
}
function agendaHTML(){
  var opts = function(sel){ return Object.keys(TIPOS).map(function(k){ return '<option value="'+k+'"'+(k === sel ? ' selected' : '')+'>'+TIPOS[k].n+'</option>'; }).join(''); };
  var filas = S.edicion.slice().sort(function(a,b){ return ordenMin(a.hora) - ordenMin(b.hora); });
  var orden = [1,2,3,4,5,6,0];
  return '<h1 class="titulo">Tu agenda</h1><p class="intro">Los cambios se aplican desde hoy a lo que todavía no ha llegado a su hora.</p>'+
    filas.map(function(pl){
      var dias = pl.dias || TODOS_LOS_DIAS;
      return '<div class="ag-fila"><select data-ag="tipo" data-id="'+pl.id+'" aria-label="Tipo de actividad">'+opts(pl.tipo)+'</select>'+
        '<input type="time" data-ag="hora" data-id="'+pl.id+'" value="'+pl.hora+'" aria-label="Hora">'+
        '<input class="nom" type="text" data-ag="nombre" data-id="'+pl.id+'" value="'+esc(pl.nombre)+'" aria-label="Nombre">'+
        '<div class="dias-sem" role="group" aria-label="Días">'+orden.map(function(d){
          return '<button data-a="ag-dia" data-id="'+pl.id+'" data-d="'+d+'" aria-pressed="'+(dias.indexOf(d) !== -1)+'" aria-label="'+DIAS_LARGOS[d]+'">'+DIAS_CORTOS[d]+'</button>';
        }).join('')+'</div>'+
        '<button class="btn-text quitar peligro" data-a="ag-quitar" data-id="'+pl.id+'">Quitar</button></div>';
    }).join('')+
    '<p class="error" id="ag-error" role="alert"></p>'+
    '<div class="pie"><button class="btn btn-ghost" data-a="ag-add">Añadir actividad</button><button class="btn btn-primary" data-a="ag-guardar">Guardar cambios</button></div>';
}
function perfilHTML(){
  var p = S.perfil, pr = S.prefs;
  var sel = function(k, ops){ return '<select data-pref="'+k+'" aria-label="'+k+'">'+ops.map(function(o){ return '<option value="'+o[0]+'"'+(pr[k] === o[0] ? ' selected' : '')+'>'+o[1]+'</option>'; }).join('')+'</select>'; };
  var permiso = permisoNotif();
  var imp = S.importPendiente;
  return '<h1 class="titulo">Tu perfil</h1><dl class="datos">'+
    (p.nombre ? '<dt>Nombre</dt><dd>'+esc(p.nombre)+'</dd>' : '')+
    '<dt>Edad</dt><dd>'+p.edad+' años</dd><dt>Estatura</dt><dd>'+fmtNum(p.estatura)+' cm</dd>'+
    '<dt>Peso actual</dt><dd>'+fmtNum(p.peso,1)+' kg</dd><dt>Peso objetivo</dt><dd>'+fmtNum(p.pesoObjetivo,1)+' kg</dd>'+
    '<dt>Actividad</dt><dd>'+FACTORES[p.actividad].t+'</dd></dl>'+
    '<button class="btn btn-ghost btn-wide" data-a="editar-perfil">Editar mis datos</button>'+

    '<section class="bloque"><h3>Recordatorios</h3>'+
    (Nativo.activo
      ? '<div class="ajuste"><label class="interruptor"><input type="checkbox" data-a-cambio="notif"'+(pr.notificaciones && Nativo.permiso === 'granted' ? ' checked' : '')+'> Avisos en el teléfono</label></div>'+
        (pr.notificaciones && Nativo.permiso === 'granted' ? '<div class="ajuste"><span>Avisos a la hora exacta</span>'+
          (Nativo.exactas === 'granted' ? '<b>Permitidos</b>' : '<button class="btn btn-ghost" style="min-height:40px;padding:8px 16px" data-a="nativo-exactas">Permitir</button>')+'</div>'+
          (Nativo.exactas === 'granted' ? '' : '<p class="ayuda" style="margin-top:8px">Sin este permiso, Android puede retrasar algunos avisos unos minutos.</p>') : '')
      : '<div class="ajuste"><label class="interruptor"><input type="checkbox" data-a-cambio="notif"'+(pr.notificaciones && permiso === 'granted' ? ' checked' : '')+(permiso === 'no-disponible' ? ' disabled' : '')+'> Avisos del sistema</label></div>')+
    (S.avisoPermiso ? '<p class="aviso" style="margin-top:12px">'+esc(S.avisoPermiso)+'</p>' : '')+
    '<div class="ajuste"><span>Volver a preguntar a los</span>'+sel('intervalo', [[15,'15 min'],[30,'30 min'],[60,'60 min']])+'</div>'+
    '<div class="ajuste"><span>Repeticiones por actividad</span>'+sel('reavisos', [[0,'Ninguna'],[1,'Una'],[2,'Dos']])+'</div>'+
    '<div class="ajuste"><span>Máximo de avisos al día</span>'+sel('maxDia', [[6,'6'],[12,'12'],[20,'20']])+'</div>'+
    '<p class="ayuda" style="margin-top:10px">'+(Nativo.activo
      ? 'Los avisos llegan aunque VITALIA esté cerrada'+(Nativo.programados ? '; ahora hay '+Nativo.programados+' programados para hoy y los próximos dos días' : '')+'. Puedes responder desde la misma notificación.'
      : 'Los avisos llegan mientras VITALIA esté abierta o en segundo plano. Con la app de Android llegan aunque esté cerrada.')+'</p></section>'+

    '<section class="bloque"><h3>Respaldo</h3>'+
    '<p class="ayuda">Tus datos se guardan solo en este dispositivo'+(Store.persistente ? '' : ' (ahora mismo, ni eso: este navegador no los conserva)')+'. Descarga un respaldo de vez en cuando o úsalo para pasar tus datos a otro dispositivo. Llevas '+S.totalEventos+' respuestas registradas.</p>'+
    (imp ? '<p class="aviso" style="margin-top:12px">Este respaldo es del '+esc(new Date(imp.exportado).toLocaleDateString('es-CO',{day:'numeric',month:'long',year:'numeric'}))+'. Importarlo reemplaza todos los datos que tienes ahora en este dispositivo.</p>'+
      '<div class="pie"><button class="btn btn-ghost" data-a="imp-cancelar">Cancelar</button><button class="btn btn-primary" data-a="imp-confirmar">Reemplazar mis datos</button></div>'
     : '<div class="pie"><button class="btn btn-ghost" data-a="importar">Importar</button><button class="btn btn-primary" data-a="exportar">'+(Nativo.activo ? 'Guardar respaldo' : 'Descargar respaldo')+'</button></div>')+
    '<input type="file" id="archivo-importar" accept="application/json,.json" hidden></section>'+

    '<section class="bloque"><h3>Borrar datos</h3><p class="ayuda" style="margin-bottom:12px">Elimina tu perfil, agenda, registros y diario de este dispositivo.</p>'+
    '<button class="btn btn-ghost btn-wide peligro" data-a="borrar" style="box-shadow:inset 0 0 0 2px currentColor">'+
    (S.confirmarBorrado ? 'Toca otra vez para borrar todo' : 'Borrar todos mis datos')+'</button></section>'+
    '<p class="version">VITALIA '+VERSION+(Nativo.activo ? ' para Android' : '')+'</p>';
}

/* =========================================================
   1.3 · COMER: tarjeta del día, hoja de registro y «¿Qué como ahora?»
   ========================================================= */
var NOMBRE_MOMENTO = {desayuno:'desayuno', almuerzo:'almuerzo', cena:'cena', merienda:'merienda'};
function esteMomento(m){ return (m === 'cena' || m === 'merienda' ? 'esta ' : 'este ')+NOMBRE_MOMENTO[m]; }
function enElMomento(m){ return (m === 'cena' || m === 'merienda' ? 'en la ' : 'en el ')+NOMBRE_MOMENTO[m]; }
function momentoActual(){
  var it = Agenda.ordenar(S.dia.items).filter(function(i){ return COMIDAS.indexOf(i.tipo) !== -1; });
  var activa = it.filter(function(i){ return i.estado === 'en_curso' || i.estado === 'pendiente'; }).pop();
  if (activa) return activa.tipo;
  var m = ahoraDia() + CORTE_DIA;
  return m < 630 ? 'desayuno' : m < 900 ? 'almuerzo' : m < 1080 ? 'merienda' : 'cena';
}
function itemDeMomento(momento){
  var it = Agenda.ordenar(S.dia.items).filter(function(i){ return i.tipo === momento; });
  return it.find(function(i){ return i.estado === 'en_curso' || i.estado === 'pendiente'; }) ||
         it.find(function(i){ return i.estado === 'programada' || i.estado === 'pospuesta'; }) ||
         it.find(function(i){ return i.estado === 'completada' && !S.comidas.some(function(c){ return c.instId === i.id; }); }) || null;
}
/* Meta de una comida: lo que falta del día repartido entre las comidas que quedan. */
function metaMomento(momento){
  var pl = planActual(); if (!pl) return null;
  var base = pl.modo === 'supervisado' ? Object.assign({}, pl, {modo:'mantener'}) : pl;
  var item = itemDeMomento(momento) || {tipo:momento, estado:'programada'};
  var items = S.dia.items.indexOf(item) === -1 ? S.dia.items.concat([item]) : S.dia.items;
  var m = Guia.metaComida(item, items, base, consumidoHoy());
  if (!m) return null;
  if (m.kcal === 0 && consumidoHoy().kcal === 0) m = {kcal:Math.round(base.objetivo*Guia.PESOS[momento]/3.7/10)*10, proteina:Math.round(base.proteina*Guia.PESOS[momento]/3.7/5)*5};
  return m;
}
function textoMano(m){
  var r = function(x){ return fraccion(Math.round(x*2)/2); };
  return r(m.proteina)+' de proteína (palmas), '+r(m.carbo)+' de carbohidratos (puños), '+r(m.verdura)+' de verduras (manos) y '+r(m.grasa)+' de grasa (pulgares)';
}
function comidaHTML(){
  if (!S.perfil) return '';
  var out = '<section class="comida-card" aria-label="Comida de hoy"><h2 class="sec">Comida de hoy</h2>';
  var t = consumidoHoy(), pl = planActual();
  if (conMetas() && modoComida() === 'calorias') {
    var pctK = Math.min(1, t.kcal/pl.objetivo), pctP = Math.min(1, t.p/pl.proteina);
    out += '<div class="medidor"><div class="fila-m"><span>Calorías</span><b>'+fmtNum(Math.round(t.kcal/10)*10)+' de '+fmtNum(pl.objetivo)+'</b></div><div class="barra"><i '+Anim.ancho('kcal', pctK*100)+'></i></div></div>'+
           '<div class="medidor"><div class="fila-m"><span>Proteína</span><b>'+Math.round(t.p)+' de '+pl.proteina+' g</b></div><div class="barra"><i '+Anim.ancho('prot', pctP*100)+'></i></div></div>';
    if (!S.comidas.length) out += '<p class="ayuda">Anota lo que comes y te diré cuánto te falta para cada comida.</p>';
  } else if (conMetas() && modoComida() === 'mano') {
    var nComidas = Math.max(1, S.dia.items.filter(function(i){ return ['desayuno','almuerzo','cena'].indexOf(i.tipo) !== -1; }).length);
    var obj = Comer.manoDelDia(S.perfil, nComidas, pl.modo), lleva = {proteina:0, carbo:0, verdura:0, grasa:0};
    S.comidas.forEach(function(c){ var m = c.modo === 'mano' ? c.mano : Comer.aMano(Comer.totales(c.items)); Object.keys(lleva).forEach(function(k){ lleva[k] += m[k]; }); });
    var et = {proteina:['Proteína','palmas'], carbo:['Carbohidratos','puños'], verdura:['Verduras','manos'], grasa:['Grasas','pulgares']};
    out += '<div class="manos">'+Object.keys(et).map(function(k){
      return '<div class="mano-chip"><span>'+et[k][0]+'</span><b>'+fraccion(Math.round(lleva[k]*2)/2)+' de '+fraccion(obj[k])+'</b><small>'+et[k][1]+'</small></div>';
    }).join('')+'</div>';
  } else {
    out += '<div class="plato-guia">'+platoSVG(PLATO_IDEAL, 96)+'<div><p class="ayuda" style="margin:0 0 6px">Arma tus platos así:</p>'+leyendaPlato()+'</div></div>';
  }
  out += '<div class="pie" style="margin-top:14px"><button class="btn btn-primary solo" data-a="sugerir">¿Qué como ahora?</button></div>';
  if (puedeContar()) {
    if (S.comidas.length) out += '<ul class="registros">'+S.comidas.map(function(c){
      var tt = Comer.totalRegistro(c);
      return '<li><span><b>'+esc(c.nombre)+'</b><small>'+esc(NOMBRE_MOMENTO[c.momento] || '')+(conMetas() ? ', unas '+fmtNum(Math.round(tt.kcal/10)*10)+' kcal' : '')+'</small></span>'+
        '<button class="btn-text" data-a="comida-quitar" data-id="'+c.id+'">Quitar</button></li>'; }).join('')+'</ul>';
    out += '<div class="links"><button class="btn-text" data-a="anotar">Anotar algo que comí</button></div>';
  }
  return out+'</section>';
}

/* ---------- Hoja inferior ---------- */
function abrirHoja(h){ S.hoja = Object.assign({modo:'menu', momento:momentoActual(), items:[], mano:{proteina:0, carbo:0, verdura:0, grasa:0}, busca:''}, h); }
function renderHoja(){
  var z = $('#hoja-zona'); if (!z) return;
  document.body.classList.toggle('con-hoja', !!S.hoja);
  if (!S.hoja) { z.innerHTML = ''; return; }
  z.innerHTML = '<div class="hoja-fondo" data-a="hoja-cerrar"></div><section class="hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-titulo"><div class="hoja-asa" aria-hidden="true"></div>'+hojaHTML()+'</section>';
}
function chipsMomento(){
  return '<div class="segmentos" role="group" aria-label="Comida">'+COMIDAS.map(function(m){
    return '<button data-a="hoja-momento" data-m="'+m+'" aria-pressed="'+(S.hoja.momento === m)+'">'+NOMBRE_MOMENTO[m].charAt(0).toUpperCase()+NOMBRE_MOMENTO[m].slice(1)+'</button>'; }).join('')+'</div>';
}
function lineaTotales(items){
  if (!conMetas()) return '';
  var t = Comer.totales(items);
  if (modoComida() === 'mano') return '<p class="ayuda">Equivale a unas '+textoMano(Comer.aMano(t))+'.</p>';
  return '<p class="total-plato">Unas <b>'+fmtNum(Math.round(t.kcal/10)*10)+' kcal</b> y <b>'+Math.round(t.p)+' g</b> de proteína</p>';
}
function pasoDe(id){ return ALIMENTOS[id] && ALIMENTOS[id].k >= 240 ? 0.25 : 0.5; }
function hojaHTML(){
  var h = S.hoja, mom = NOMBRE_MOMENTO[h.momento], excl = Comer.excluidas(S.perfil.excluir);
  var cerrar = '<button class="btn-text hoja-x" data-a="hoja-cerrar">Cerrar</button>';
  if (h.modo === 'menu') {
    var prop = S.ultimaPropuesta[h.momento];
    return '<h2 class="hoja-t" id="hoja-titulo">¿Qué comiste'+(h.instId ? ' '+enElMomento(h.momento) : '')+'?</h2>'+(h.instId ? '' : chipsMomento())+
      '<div class="opciones-hoja">'+
      (prop ? '<button class="opcion-grande destacada" data-a="registrar-propuesta"><b>Lo que te sugerí</b><span>'+esc(prop.n)+'</span></button>' : '')+
      '<button class="opcion-grande" data-a="hoja-modo" data-modo="platos"><b>Un plato típico</b><span>Corrientazo, pericos, ajiaco… y ajustas lo que trajo</span></button>'+
      '<button class="opcion-grande" data-a="hoja-modo" data-modo="armar"><b>Armar mi plato</b><span>Busca cada alimento y elige la porción</span></button>'+
      '<button class="opcion-grande" data-a="hoja-modo" data-modo="mano"><b>Con mis manos</b><span>Palmas de proteína, puños de carbohidrato, manos de verdura</span></button>'+
      '</div><div class="links"><button class="btn-text" data-a="hoja-cerrar">Ahora no</button></div>';
  }
  if (h.modo === 'platos') {
    var lista = PLATOS.filter(function(p){ return p.m.indexOf(h.momento) !== -1; }).concat(PLATOS.filter(function(p){ return p.m.indexOf(h.momento) === -1; }));
    return '<h2 class="hoja-t" id="hoja-titulo">Plato típico</h2>'+cerrar+'<ul class="lista-hoja">'+lista.map(function(p){
      var t = Comer.totales(p.comp.map(function(c){ return {a:c[0], n:c[1]}; }));
      return '<li><button data-a="hoja-plato" data-id="'+p.id+'"><b>'+esc(p.n)+'</b>'+(conMetas() && modoComida() === 'calorias' ? '<span>unas '+fmtNum(Math.round(t.kcal/10)*10)+' kcal</span>' : '')+'</button></li>'; }).join('')+'</ul>'+
      '<div class="links"><button class="btn-text" data-a="hoja-modo" data-modo="menu">Atrás</button></div>';
  }
  if (h.modo === 'armar') {
    return '<h2 class="hoja-t" id="hoja-titulo">'+esc(h.nombre || 'Mi plato')+'</h2>'+cerrar+
      (h.items.length ? platoRegistroHTML(h.items)+'<ul class="lista-plato">'+h.items.map(function(x, k){
        return '<li><span>'+esc(Comer.porcion(x.a, x.n))+'</span><div class="paso-n">'+
          '<button data-a="hoja-n" data-i="'+k+'" data-d="-1" aria-label="Menos">−</button><button data-a="hoja-n" data-i="'+k+'" data-d="1" aria-label="Más">+</button></div></li>'; }).join('')+'</ul>'+lineaTotales(h.items)
        : '<p class="ayuda">Busca y toca cada alimento que comiste.</p>')+
      '<div class="campo" style="margin-top:12px"><label for="hoja-buscar">Agregar alimento</label><input id="hoja-buscar" data-hoja-buscar type="search" autocomplete="off" placeholder="Ej.: arroz, huevo, plátano" value="'+esc(h.busca)+'"></div>'+
      '<ul class="lista-hoja resultados" id="hoja-resultados">'+resultadosHTML(h.busca, excl)+'</ul>'+
      '<div class="pie"><button class="btn btn-ghost" data-a="hoja-modo" data-modo="'+(h.origen ? 'platos' : 'menu')+'">Atrás</button><button class="btn btn-primary" data-a="hoja-guardar"'+(h.items.length ? '' : ' disabled')+'>Guardar</button></div>';
  }
  if (h.modo === 'mano') {
    var et = {proteina:['Proteína','palmas','Carne, pollo, pescado, huevo, queso, fríjol'], carbo:['Carbohidratos','puños','Arroz, papa, yuca, plátano, arepa, pan, fruta'], verdura:['Verduras','manos abiertas','Ensalada, verduras cocidas, sopa de verduras'], grasa:['Grasas','pulgares','Aceite, aguacate, mantequilla, maní, fritos']};
    return '<h2 class="hoja-t" id="hoja-titulo">Con mis manos</h2>'+cerrar+'<p class="ayuda">Cuenta tus porciones con tu propia mano: es una medida que siempre llevas contigo.</p>'+
      Object.keys(et).map(function(k){
        return '<div class="mano-fila"><div><b>'+et[k][0]+'</b><small>'+et[k][2]+'</small></div><div class="paso-n">'+
          '<button data-a="hoja-mano" data-k="'+k+'" data-d="-0.5" aria-label="Menos">−</button><output>'+fraccion(h.mano[k])+' <small>'+et[k][1]+'</small></output>'+
          '<button data-a="hoja-mano" data-k="'+k+'" data-d="0.5" aria-label="Más">+</button></div></div>'; }).join('')+
      '<div class="pie"><button class="btn btn-ghost" data-a="hoja-modo" data-modo="menu">Atrás</button><button class="btn btn-primary" data-a="hoja-guardar-mano">Guardar</button></div>';
  }
  if (h.modo === 'sugerir') {
    var meta = metaMomento(h.momento);
    var r = Comer.sugerir({momento:h.momento, meta:meta ? {kcal:meta.kcal, proteina:meta.proteina} : {kcal:500, proteina:30}, excluir:excl, recientes:S.recientesProp});
    var out = '<h2 class="hoja-t" id="hoja-titulo">¿Qué como ahora?</h2>'+cerrar+chipsMomento();
    if (r.ligero) return out+'<p style="margin-top:16px">Ya cubriste casi toda tu meta de hoy. Si tienes hambre, prefiere verduras, una fruta o una bebida caliente sin azúcar. Escuchar el hambre también es parte del plan.</p>';
    if (conMetas() && meta) out += '<p class="ayuda" style="margin-top:12px">'+(modoComida() === 'mano'
      ? 'Para '+esteMomento(h.momento)+': unas '+textoMano(Comer.manoPorComida(S.perfil.sexo))+'.'
      : frase('Para '+esteMomento(h.momento)+' te quedan unas '+fmtNum(meta.kcal)+' kcal y '+meta.proteina+' g de proteína'))+'</p>';
    S.hoja.opciones = r.opciones;
    return out+'<div class="propuestas">'+r.opciones.map(function(o, k){
      return '<article class="propuesta">'+platoSVG(partesPlato(Comer.aMano(o.t)), 64)+'<h3>'+esc(o.n)+(o.costo === 'bajo' ? ' <span class="etiqueta">Económico</span>' : '')+'</h3><ul>'+
        o.items.map(function(x){ return '<li>'+esc(Comer.porcion(x.a, x.n))+'</li>'; }).join('')+'</ul>'+
        (conMetas() && modoComida() === 'calorias' ? '<p class="ayuda">Unas '+fmtNum(Math.round(o.t.kcal/10)*10)+' kcal y '+Math.round(o.t.p)+' g de proteína.</p>' : '')+
        '<div class="btn-row"><button class="btn btn-ghost" data-a="prop-elegir" data-k="'+k+'">Voy a comer esto</button>'+
        (puedeContar() ? '<button class="btn btn-primary" data-a="prop-comida" data-k="'+k+'">Ya me lo comí</button>' : '')+'</div></article>'; }).join('')+'</div>';
  }
  return '';
}
function platoRegistroHTML(items){
  var pt = partesPlato(Comer.aMano(Comer.totales(items)));
  if (!pt) return '';
  return '<div class="plato-guia">'+platoSVG(pt, 92)+'<div><p class="consejo-plato">'+esc(consejoPlato(pt))+'</p>'+leyendaPlato()+'</div></div>';
}
function resultadosHTML(q, excl){
  return Comer.buscar(q, excl).slice(0, q ? 30 : 12).map(function(id){
    var a = ALIMENTOS[id];
    return '<li><button data-a="hoja-add" data-id="'+id+'"><b>'+esc(a.n.charAt(0).toUpperCase()+a.n.slice(1))+'</b><span>'+esc(fraccion(1)+' '+a.u)+(conMetas() && modoComida() === 'calorias' ? ', '+a.k+' kcal' : '')+'</span></button></li>';
  }).join('') || '<li class="ayuda">No encontré ese alimento. Prueba con otro nombre o elige el más parecido.</li>';
}
async function guardarComidas(){ await Store.set('comidas:'+S.dia.fecha, S.comidas); }
async function registrarComida(r){
  var it = r.instId ? S.dia.items.find(function(i){ return i.id === r.instId; }) : itemDeMomento(r.momento);
  var reg = Object.assign({id:uid(), hora:(it && it.horaReal) || desdeOrden(ahoraDia()), instId:it ? it.id : null}, r);
  if (it && !r.instId && it.estado !== 'completada') reg.instId = it.id;
  S.comidas.push(reg); await guardarComidas();
  S.contadorComidas = (S.contadorComidas || 0) + 1; Store.set('contadorComidas', S.contadorComidas);
  var t = Comer.totalRegistro(reg);
  mostrarToast(frase('Anotado: '+minuscula(reg.nombre)+(conMetas() ? ', unas '+fmtNum(Math.round(t.kcal/10)*10)+' kcal' : '')));
  return reg;
}

/* ---------- Metas por etapas ---------- */
function aplicaMeta(d){
  var pe = num(d.peso), ob = num(d.pesoObjetivo), est = num(d.estatura), s = d.seguridad || {};
  return ob < pe && !(s.embarazo || s.lactancia || s.tca || s.medica) && Nutricion.imc(pe, est) >= 18.5 && Metas.opciones(pe, ob, est).length > 0;
}
function metaTarjetaHTML(){
  var p = S.perfil, m = p && p.meta; if (!m) return '';
  var pl = planActual(), hoy = S.dia.fecha;
  var card = function(sub, txt, botones){ return '<section class="sugerencia celebra" aria-label="Tu meta"><p class="sub">'+icono('medalla')+sub+'</p><p>'+txt+'</p><div class="acciones">'+botones+'</div></section>'; };
  if (m.estado === 'activa' && pl.metaAlcanzada) {
    yaCelebrado('meta-'+m.desde+'-'+m.peso);
    var esFinal = m.peso <= p.pesoObjetivo + 0.01;
    return card(esFinal ? 'Llegaste a tu meta' : 'Primera meta lograda',
      (esFinal ? '¡Llegaste a '+fmtNum(m.peso,1)+' kg, tu meta final! Ahora lo importante es mantenerlo: VITALIA ajusta tu plan para eso.'
               : '¡Tu tendencia llegó a '+fmtNum(m.peso,1)+' kg! Te recomiendo mantener este peso 4 semanas antes de seguir: ayuda a que el cambio se sostenga y a que el hambre no se dispare.'),
      esFinal ? '<button class="btn btn-main" data-a="meta-final">Mantener mi peso</button>'
              : '<button class="btn btn-main" data-a="meta-mantener">Mantener 4 semanas</button><div class="links"><button class="btn-text" data-a="meta-siguiente">Seguir con la siguiente meta</button></div>');
  }
  if (m.estado === 'mantenimiento' && m.mantenerHasta && hoy >= m.mantenerHasta) {
    var sig = Metas.opciones(tendenciaActual(), p.pesoObjetivo, p.estatura)[0];
    if (sig) return card('Fase de mantenimiento terminada', frase('Mantuviste tu peso 4 semanas. ¿Seguimos con la siguiente meta: '+fmtNum(sig.peso,1)+' kg?'),
      '<button class="btn btn-main" data-a="meta-siguiente">Sí, siguiente meta</button><div class="links"><button class="btn-text" data-a="meta-mantener">Mantener 4 semanas más</button></div>');
  }
  if (S.metaNueva && !S.descartadas.metaInfo) {
    return card('Nuevo: metas por etapas', frase('Tu primera meta ahora es '+fmtNum(m.peso,1)+' kg, un '+fmtNum(Math.round((1 - m.peso/m.inicio)*1000)/10,1)+' % de tu peso. Bajar entre 5 y 10 % ya mejora la salud y es más alcanzable; al lograrla fijamos la siguiente'),
      '<button class="btn btn-main" data-a="meta-info-ok">Entendido</button><div class="links"><button class="btn-text" data-a="tab" data-tab="plan">Cambiar mi meta</button></div>');
  }
  return '';
}
function metaPlanHTML(){
  var p = S.perfil, m = p.meta;
  var out = '<section class="bloque"><h3>Tu meta de peso</h3>';
  if (!m) {
    if (aplicaMeta({peso:p.peso, pesoObjetivo:p.pesoObjetivo, estatura:p.estatura, seguridad:p.seguridad}))
      out += '<p class="ayuda" style="margin-bottom:12px">Fija una primera meta intermedia: es más alcanzable y ya trae beneficios.</p><button class="btn btn-ghost btn-wide" data-a="meta-editar">Fijar mi primera meta</button>';
    else out += '<p class="ayuda">Meta final: '+fmtNum(p.pesoObjetivo,1)+' kg.</p>';
  } else {
    var pr = Metas.progreso(m, tendenciaActual());
    var estado = m.estado === 'mantenimiento' ? 'Fase de mantenimiento hasta el '+esc(fechaDeKey(m.mantenerHasta).toLocaleDateString('es-CO',{day:'numeric',month:'long'}))+'.'
               : m.estado === 'final' ? 'Meta final lograda: ahora el objetivo es mantenerla.' : 'Llevas '+Math.round(pr*100)+' % del camino.';
    out += '<p><b>'+(m.estado === 'final' ? 'Mantener ' : 'Meta actual: ')+fmtNum(m.peso,1)+' kg</b>. Meta final: '+fmtNum(p.pesoObjetivo,1)+' kg.</p>'+
      '<div class="barra" style="margin:8px 0"><i '+Anim.ancho('meta-plan', m.estado === 'activa' ? pr*100 : 100)+'></i></div><p class="ayuda">'+estado+'</p>'+
      '<div class="links"><button class="btn-text" data-a="meta-editar">Cambiar mi meta</button></div>';
  }
  if (S.metaEditar) {
    var ops = Metas.opciones(tendenciaActual(), p.pesoObjetivo, p.estatura);
    out += ops.length ? '<div class="opciones-meta">'+ops.map(function(o, k){
      return '<button class="opcion-grande" data-a="meta-elegir" data-peso="'+o.peso+'"><b>'+fmtNum(o.peso,1)+' kg</b><span>Bajar '+fmtNum(o.pct,1)+' %'+(k === 0 ? ', recomendado' : '')+'</span></button>'; }).join('')+'</div>'
      : '<p class="ayuda">Ya estás en tu meta final o muy cerca de ella.</p>';
  }
  return out+'</section>';
}
function comidaPlanHTML(){
  var p = S.perfil;
  if (!puedeContar()) return '<section class="bloque"><h3>Tus comidas</h3><p class="ayuda">Por lo que indicaste en tu evaluación, VITALIA no cuenta calorías ni porciones; te guía con la forma de armar el plato.</p></section>';
  var ex = p.excluir || [];
  return '<section class="bloque"><h3>Tus comidas</h3><p class="leyenda">¿Cómo quieres llevar la cuenta?</p>'+
    '<label class="opcion"><input type="radio" name="modo-comida" data-pref-comida="calorias"'+(modoComida() === 'calorias' ? ' checked' : '')+'><div><b>Calorías y proteína</b><span>Números aproximados de cada comida.</span></div></label>'+
    '<label class="opcion"><input type="radio" name="modo-comida" data-pref-comida="mano"'+(modoComida() === 'mano' ? ' checked' : '')+'><div><b>Método de la mano</b><span>Porciones con tu mano, sin números. '+
      (p.sexo === 'h' ? 'Por comida: 2 palmas de proteína, 2 puños de carbohidrato, 2 manos de verdura y 2 pulgares de grasa.' : 'Por comida: 1 palma de proteína, 1 puño de carbohidrato, 1 mano de verdura y 1 pulgar de grasa.')+'</span></div></label>'+
    '<label class="opcion"><input type="checkbox" data-pref-preguntar'+(p.preguntarComida !== false ? ' checked' : '')+'><div><b>Preguntarme qué comí</b><span>Al confirmar una comida. Siempre puedes decir «Ahora no».</span></div></label>'+
    '<p class="leyenda" style="margin-top:18px">Lo que no comes</p>'+
    Object.keys(Comer.NOMBRES_EXCLUSION).map(function(k){
      return '<label class="opcion"><input type="checkbox" data-pref-excluir="'+k+'"'+(ex.indexOf(k) !== -1 ? ' checked' : '')+'><div><b>'+Comer.NOMBRES_EXCLUSION[k]+'</b></div></label>'; }).join('')+
    '<p class="nota">Los valores de los alimentos son aproximados, basados en tablas de composición como la del ICBF.</p></section>';
}
async function guardarPerfil(){ await Store.set('perfil', S.perfil); }

/* =========================================================
   1.4 · COACH SEMANAL: anillo, racha, alertas, revisión, retos y logros
   ========================================================= */
var NOMBRE_TIPO = {desayuno:'el desayuno', almuerzo:'el almuerzo', cena:'la cena', merienda:'la merienda', hidratacion:'el agua', caminata:'la caminata', ejercicio:'el ejercicio', descanso:'la hora de dormir', personal:'tus actividades'};
function domingoDe(f){ return sumarDias(f, -fechaDeKey(f).getDay()); }
function diaCompleto(f){
  if (f === S.dia.fecha) return {fecha:f, items:S.dia.items, comidas:S.comidas, diario:S.diario, ayunos:S.ayunos.filter(function(a){ return a.fecha === f; })};
  var h = S.historial.find(function(d){ return d.fecha === f; });
  var di = S.diarios.find(function(d){ return d.fecha === f; });
  return {fecha:f, items:h ? h.items : [], comidas:S.comidasDias[f] || [], diario:di ? di.d : {}, ayunos:S.ayunos.filter(function(a){ return a.fecha === f; })};
}
function semanaDias(){ var out = []; for (var k = 1; k <= 7; k++) out.push(diaCompleto(sumarDias(S.dia.fecha, -k))); return out; }
function calcularCoach(){
  if (!S.perfil || !S.dia) return;
  var hoy = S.dia.fecha, pl = planActual();
  S.racha = Racha.calcular(S.historial, hoy, S.dia.items, S.perfil.creado);
  S.alertas = Coach.alertas({pesos:S.pesos, dias:semanaDias(), objetivo:conMetas() ? pl.objetivo : null, hoy:hoy})
    .filter(function(a){ var d = S.descartadas['alerta-'+a.tipo]; return !d || diasEntre(d, hoy) >= 7; });
  // Reto: al terminar su semana se archiva
  if (S.reto && Retos.progreso(S.reto, porFechaReto(), hoy).terminado) {
    var pr = Retos.progreso(S.reto, porFechaReto(), hoy);
    S.retosHist.push({id:S.reto.id, inicio:S.reto.inicio, logrados:pr.logrados, meta:pr.meta, superado:pr.superado});
    S.retoTerminado = S.retosHist[S.retosHist.length-1]; S.reto = null;
    Store.set('reto', null); Store.set('retosHist', S.retosHist);
  }
  // Logros
  var agua = 0;
  for (var k = 0; k < 60; k++) { var dd = diaCompleto(sumarDias(hoy, -k)), ok = Retos.diaOk('agua', dd); if (ok === true) agua++; else if (k > 0 || ok === false) break; }
  var ctx = {racha:S.racha.dias, aguaSeguidos:agua, comidasRegistradas:S.contadorComidas || 0,
    ayunosCompletos:S.ayunos.filter(function(a){ return a.estado === 'completado'; }).length,
    retosSuperados:S.retosHist.filter(function(r){ return r.superado; }).length,
    semanasConPeso:Logros.semanasConPeso(S.pesos, hoy), metasLogradas:S.perfil.metasLogradas || 0};
  var nuevos = Logros.nuevos(ctx, S.logros);
  if (nuevos.length) { nuevos.forEach(function(id){ S.logros[id] = hoy; }); Store.set('logros', S.logros); S.logroNuevo = nuevos[nuevos.length-1]; S.celebrar = true; }
  // Revisión semanal: del domingo al martes, si ya hay una semana de uso
  var dom = domingoDe(hoy);
  S.revisionPendiente = diasEntre(dom, hoy) <= 2 && !S.revisiones[dom] && S.perfil.creado <= sumarDias(dom, -6);
}
function porFechaReto(){
  var m = {}; if (!S.reto) return m;
  for (var k = 0; k < Retos.DIAS; k++) { var f = sumarDias(S.reto.inicio, k); if (f <= S.dia.fecha) m[f] = diaCompleto(f); }
  return m;
}

/* ---------- Cabecera con anillo y racha ---------- */
var COLORES_ANILLO = {comida:'var(--accent)', agua:'var(--c-agua)', movimiento:'var(--c-mov)', descanso:'var(--c-descanso)'};
var NOMBRES_ANILLO = {comida:'Comida', agua:'Agua', movimiento:'Movimiento', descanso:'Descanso'};
function arco(cx, cy, r, a0, a1){
  var p = function(a){ var rad = (a - 90)*Math.PI/180; return (cx + r*Math.cos(rad)).toFixed(2)+' '+(cy + r*Math.sin(rad)).toFixed(2); };
  return 'M'+p(a0)+' A'+r+' '+r+' 0 '+(a1 - a0 > 180 ? 1 : 0)+' 1 '+p(a1);
}
function anilloSVG(a){
  var cats = Object.keys(COLORES_ANILLO), g = '';
  cats.forEach(function(k, i){
    var a0 = i*90 + 5, a1 = a0 + 80, c = a[k];
    g += '<path d="'+arco(32, 32, 25, a0, a1)+'" class="pista"/>';
    if (c.t) g += '<path d="'+arco(32, 32, 25, a0, a1)+'" pathLength="100" stroke="'+COLORES_ANILLO[k]+'" class="lleno" '+Anim.trazo('anillo-'+k, c.h/c.t*100, true)+'/>';
  });
  var pct = a.total.t ? Math.round(a.total.h/a.total.t*100) : 0;
  return '<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">'+g+'<text x="32" y="37" text-anchor="middle">'+pct+'%</text></svg>';
}
function cabeceraHTML(){
  var f = new Date(msDe(S.dia.fecha, '12:00')).toLocaleDateString('es-CO', {weekday:'long', day:'numeric', month:'long'});
  var nom = S.perfil.nombre ? ', '+esc(S.perfil.nombre) : '';
  var a = Anillo.calcular(S.dia.items), r = S.racha || {dias:0, comodinDisponible:true};
  var sube = S.rachaPrev !== null && r.dias > S.rachaPrev; S.rachaPrev = r.dias;
  var racha = r.dias > 0 ? '<p class="racha'+(sube ? ' sube' : '')+'">'+icono('llama', 'llama')+'<b>'+r.dias+(r.dias === 1 ? ' día' : ' días')+'</b> de racha'+(r.comodinDisponible ? '<span class="comodin">comodín disponible</span>' : '')+'</p>'
                         : '<p class="racha">Cumple hoy el 60 % de tu día para empezar una racha.</p>';
  var out = '<header class="cab cab-coach"><div><p class="hola">'+saludo()+nom+'</p><p class="fecha">'+esc(f)+'</p>'+racha+'</div>'+
    '<button class="anillo" data-a="anillo" aria-expanded="'+!!S.anilloDetalle+'" aria-label="Resumen de tu día: '+(a.total.t ? Math.round(a.total.h/a.total.t*100) : 0)+' % hecho">'+anilloSVG(a)+'</button></header>';
  if (S.anilloDetalle) out += '<ul class="anillo-detalle">'+Object.keys(COLORES_ANILLO).map(function(k){
    return '<li><i style="background:'+COLORES_ANILLO[k]+'"></i>'+NOMBRES_ANILLO[k]+'<b>'+(a[k].t ? a[k].h+' de '+a[k].t : 'nada hoy')+'</b></li>'; }).join('')+'</ul>';
  return out;
}

/* ---------- Tarjetas del coach (una a la vez) ---------- */
function tarjeta(clase, sub, texto, botones){ return '<section class="sugerencia '+clase+'" aria-label="'+esc(sub)+'"><p class="sub">'+icono(clase === 'alerta' ? 'corazon' : clase === 'celebra' ? 'medalla' : 'progreso')+sub+'</p><p>'+texto+'</p><div class="acciones">'+botones+'</div></section>'; }
function coachTarjetaHTML(){
  var al = (S.alertas || [])[0];
  if (al) {
    if (al.tipo === 'rapido') return tarjeta('alerta', 'Para cuidarte', 'Estás bajando más rápido de lo recomendado: unos '+fmtNum(Math.abs(al.kgSem),1)+' kg por semana. Bajar tan rápido suele quitar músculo y traer más hambre y cansancio. Te propongo subir tu meta 150 kcal.',
      '<button class="btn btn-main" data-a="ajuste-aplicar" data-kcal="150" data-motivo="rapido">Sí, subir 150 kcal</button><div class="links"><button class="btn-text" data-a="alerta-descartar" data-id="rapido">Ahora no</button></div>');
    if (al.tipo === 'restriccion') return tarjeta('alerta', 'Para cuidarte', 'Esta semana anotaste mucha hambre varios días y te saltaste comidas. Comer muy poco suele terminar en más hambre y en dejar el plan. Hoy intenta no saltarte comidas y que cada una tenga proteína. Si esto se repite, vale la pena hablarlo con un profesional.',
      '<button class="btn btn-main" data-a="sugerir">Ver qué comer</button><div class="links"><button class="btn-text" data-a="alerta-descartar" data-id="restriccion">Entendido</button></div>');
    if (al.tipo === 'animo') return tarjeta('alerta', 'Para cuidarte', 'Varios días de esta semana anotaste el ánimo bajo. Si te sientes así casi todos los días, vale la pena hablarlo con alguien de confianza o con un profesional de tu EPS. Cuidar tu ánimo también es parte de cuidar tu salud.',
      '<button class="btn btn-main" data-a="alerta-descartar" data-id="animo">Gracias</button>');
  }
  var mt = metaTarjetaHTML(); if (mt) return mt;
  if (S.revisionPendiente) return tarjeta('', 'Tu semana está lista', 'Mira cómo te fue, revisa tu plan y elige tu foco para la semana que empieza.',
    '<button class="btn btn-main" data-a="tab" data-tab="semana">Ver mi semana</button>');
  if (S.retoTerminado) {
    var rt = S.retoTerminado, c = Retos.CATALOGO[rt.id];
    return tarjeta('', 'Terminó tu reto', rt.superado ? '¡Superaste «'+esc(c.t)+'»: '+rt.logrados+' de 7 días!' : frase('«'+esc(c.t)+'»: lograste '+rt.logrados+' de '+rt.meta+' días. Cada día que lo hiciste cuenta'),
      '<button class="btn btn-main" data-a="reto-elegir-abrir">Elegir otro reto</button><div class="links"><button class="btn-text" data-a="reto-terminado-ok">Ahora no</button></div>');
  }
  if (S.logroNuevo) {
    var l = Logros.CATALOGO.find(function(x){ return x.id === S.logroNuevo; });
    return tarjeta('celebra', 'Nuevo logro', '<b>'+esc(l.t)+'</b>. '+esc(l.d), '<button class="btn btn-main" data-a="logro-ok">¡Bien!</button>');
  }
  return sugerenciaHTML();
}
function puntosReto(pr){
  return '<ol class="puntos" aria-label="Días del reto">'+pr.dias.map(function(d){
    var est = d.ok === true ? 'si' : d.ok === false ? 'no' : d.ok === null ? 'hoy' : 'falta';
    var nombre = DIAS_LARGOS[fechaDeKey(d.fecha).getDay()];
    return '<li class="p-'+est+'" title="'+nombre+'"><span>'+DIAS_CORTOS[fechaDeKey(d.fecha).getDay()]+'</span></li>'; }).join('')+'</ol>';
}
function retoHTML(){
  if (S.eligiendoReto) return retoEleccionHTML(true);
  if (!S.reto) return '';
  var c = Retos.CATALOGO[S.reto.id], pr = Retos.progreso(S.reto, porFechaReto(), S.dia.fecha);
  if (pr.superado) yaCelebrado('reto-'+S.reto.inicio);
  return '<section class="reto-card" aria-label="Reto de la semana"><p class="sub">'+icono('llama')+'Reto de la semana</p><h2 class="q">'+esc(c.t)+'</h2>'+puntosReto(pr)+
    '<p class="ayuda">'+(pr.superado ? '¡Superado! Llevas '+pr.logrados+' días.' : 'Llevas '+pr.logrados+' de '+pr.meta+' días. '+esc(c.d))+'</p></section>';
}
function retoEleccionHTML(conCierre){
  var sug = Retos.sugeridos({dias:semanaDias(), ayunoActivo:S.ayuno.activo, registra:puedeContar() && S.contadorComidas > 0,
    anterior:S.retosHist.length ? S.retosHist[S.retosHist.length-1].id : null});
  if (!sug.length) sug = ['diario'];
  return '<section class="reto-card"><p class="sub">Elige tu reto de la semana</p><p class="ayuda" style="margin:0 0 12px">Uno solo, durante 7 días. Los elegí donde tienes más espacio para mejorar.</p>'+
    '<div class="opciones-hoja">'+sug.map(function(id){ var c = Retos.CATALOGO[id];
      return '<button class="opcion-grande" data-a="reto-elegir" data-id="'+id+'"><b>'+esc(c.t)+'</b><span>'+esc(c.d)+' Meta: '+c.meta+' de 7 días.</span></button>'; }).join('')+'</div>'+
    (conCierre ? '<div class="links"><button class="btn-text" data-a="reto-cancelar">Esta semana sin reto</button></div>' : '')+'</section>';
}

/* ---------- Vista «Tu semana» ---------- */
function ajusteHTML(aj, pl){
  if (!aj) return '';
  var t, bot = '';
  var nuevo = function(k){ return fmtNum(pl.objetivo + k); };
  if (aj.tipo === 'bajar' && aj.motivo === 'estancado') { t = 'En las últimas 3 semanas tu tendencia casi no se movió y cumpliste bien tu agenda. Es normal: el cuerpo se adapta. Te propongo bajar tu meta 100 kcal, de '+fmtNum(pl.objetivo)+' a '+nuevo(-100)+' kcal.';
    bot = '<button class="btn btn-main" data-a="ajuste-aplicar" data-kcal="-100" data-motivo="estancado">Bajar 100 kcal</button><div class="links"><button class="btn-text" data-a="ajuste-actividad">Prefiero moverme más</button><button class="btn-text" data-a="ajuste-no">Dejarlo igual</button></div>'; }
  else if (aj.tipo === 'bajar') { t = 'En tu fase de mantenimiento la tendencia está subiendo unos '+fmtNum(aj.kgSem,1)+' kg por semana. Te propongo bajar tu meta 100 kcal, a '+nuevo(-100)+' kcal.';
    bot = '<button class="btn btn-main" data-a="ajuste-aplicar" data-kcal="-100" data-motivo="'+aj.motivo+'">Bajar 100 kcal</button><div class="links"><button class="btn-text" data-a="ajuste-no">Dejarlo igual</button></div>'; }
  else if (aj.tipo === 'subir') { t = aj.motivo === 'rapido' ? 'Estás bajando más de 1 % de tu peso por semana. Para cuidar tu músculo y tu energía, te propongo subir tu meta 150 kcal, a '+nuevo(150)+' kcal.'
      : 'En tu fase de mantenimiento la tendencia está bajando. Te propongo subir tu meta 100 kcal, a '+nuevo(100)+' kcal.';
    bot = '<button class="btn btn-main" data-a="ajuste-aplicar" data-kcal="'+aj.kcal+'" data-motivo="'+aj.motivo+'">Subir '+aj.kcal+' kcal</button><div class="links"><button class="btn-text" data-a="ajuste-no">Dejarlo igual</button></div>'; }
  else if (aj.tipo === 'adherencia') t = 'Tu tendencia está estable, pero esta semana hiciste el '+Math.round(aj.adherencia*100)+' % de lo programado. Antes de comer menos, vale la pena cumplir el plan que ya tienes: el reto de abajo puede ayudarte.';
  else if (aj.tipo === 'actividad') { t = 'Tu tendencia está estable y ya estás en el mínimo de calorías que VITALIA usa sin supervisión. En vez de comer menos, suma movimiento: 15 minutos más de caminata al día.';
    bot = '<button class="btn btn-main" data-a="ajuste-actividad">Sumar 15 minutos de caminata</button>'; }
  return '<section class="sugerencia" aria-label="Tu plan"><p class="sub">Tu plan</p><p>'+t+'</p>'+(bot ? '<div class="acciones">'+bot+'</div>' : '')+'</section>';
}
function semanaVistaHTML(){
  var hoy = S.dia.fecha, dias = semanaDias(), pl = planActual();
  var sem = Coach.semana({dias:dias, ayunos:S.ayunos, pesos:S.pesos, hoy:hoy});
  var desde = sumarDias(hoy, -7), hasta = sumarDias(hoy, -1);
  var fc = function(f){ return esc(fechaDeKey(f).toLocaleDateString('es-CO', {day:'numeric', month:'long'})); };
  var aj = Coach.ajustePlan({perfil:S.perfil, plan:pl, pesos:S.pesos, dias:dias, hoy:hoy});
  var destacado = sem.mejor ? 'Tu mejor hábito fue '+NOMBRE_TIPO[sem.mejor.tipo]+': '+sem.mejor.h+' de '+sem.mejor.t+' veces.' : 'Empezaste a construir tu rutina.';
  var cifra = function(v, l){ return '<div class="cifra-box"><b>'+v+'</b><span>'+l+'</span></div>'; };
  var out = '<h1 class="titulo">Tu semana</h1><p class="intro">Del '+fc(desde)+' al '+fc(hasta)+'.</p>'+
    '<section class="destacado"><p>'+esc(destacado)+'</p></section>'+
    '<div class="cifras">'+cifra(Math.round(sem.pct*100)+' %', 'de lo programado')+cifra(S.racha.dias, S.racha.dias === 1 ? 'día de racha' : 'días de racha')+
      (puedeContar() ? cifra(sem.diasConComidas, 'días con comidas anotadas') : cifra(sem.diasConDiario, 'días con diario'))+
      (S.ayuno.activo || sem.ayunos ? cifra(sem.ayunosCompletos+' de '+sem.ayunos, 'ayunos completos') :
       cifra(sem.cambioPeso === null ? '—' : Math.abs(sem.cambioPeso) < 0.05 ? 'Estable' : (sem.cambioPeso > 0 ? '+' : '−')+fmtNum(Math.abs(sem.cambioPeso),1)+' kg', 'tendencia de peso'))+'</div>'+
    (sem.pesajes < 2 ? '<p class="ayuda">Pésate al menos dos veces por semana para que VITALIA pueda revisar tu plan con tu tendencia.</p>' : '')+
    ajusteHTML(aj, pl)+
    (S.reto ? retoHTML() : retoEleccionHTML(false))+
    '<button class="btn btn-primary btn-wide" data-a="semana-listo">Listo</button>';
  return out;
}
function logrosHTML(){
  return '<section class="bloque"><h3>Logros</h3><ul class="logros">'+Logros.CATALOGO.map(function(l){
    var ok = !!S.logros[l.id];
    return '<li class="'+(ok ? 'ganado' : '')+'"><b>'+esc(l.t)+'</b><span>'+(ok ? 'Logrado el '+esc(fechaDeKey(S.logros[l.id]).toLocaleDateString('es-CO', {day:'numeric', month:'short'})) : esc(l.d))+'</span></li>'; }).join('')+'</ul></section>';
}
async function aplicarAjuste(kcal, motivo){
  var antes = planActual().objetivo;
  S.perfil.ajusteKcal = (S.perfil.ajusteKcal || 0) + kcal;
  S.perfil.ultimoAjuste = S.dia.fecha;
  S.perfil.ajustes = (S.perfil.ajustes || []).concat([{fecha:S.dia.fecha, kcal:kcal, motivo:motivo}]);
  await guardarPerfil();
  mostrarToast('Listo: tu meta pasa de '+fmtNum(antes)+' a '+fmtNum(planActual().objetivo)+' kcal.');
}

/* ---------- Evaluación inicial ---------- */
function datosIniciales(){
  return {nombre:'', edad:'', sexo:'', estatura:'', peso:'', pesoObjetivo:'', actividad:'',
    horarios:{desayuno:'07:30', almuerzo:'12:30', cena:'19:00', dormir:'22:30'},
    hidratacion:true, merienda:false, meriendaHora:'16:00', caminata:true, caminataHora:'18:00', caminataMin:20,
    seguridad:{embarazo:false, lactancia:false, tca:false, medica:false}};
}
function getPath(o, path){ return path.split('.').reduce(function(a,k){ return a == null ? a : a[k]; }, o); }
function setPath(o, path, v){ var ks = path.split('.'); var last = ks.pop(); ks.reduce(function(a,k){ return a[k]; }, o)[last] = v; }
function campo(path, label, attrs, ayuda){
  var v = getPath(S.onboarding.datos, path);
  return '<div class="campo"><label for="f-'+path+'">'+label+'</label><input id="f-'+path+'" data-campo="'+path+'" value="'+esc(v)+'" '+(attrs || '')+'>'+(ayuda ? '<p class="ayuda">'+ayuda+'</p>' : '')+'</div>';
}
function radio(path, val, titulo, desc){
  var v = getPath(S.onboarding.datos, path);
  return '<label class="opcion"><input type="radio" name="'+path+'" data-campo="'+path+'" value="'+val+'"'+(v === val ? ' checked' : '')+'><div><b>'+titulo+'</b>'+(desc ? '<span>'+desc+'</span>' : '')+'</div></label>';
}
function check(path, titulo, desc){
  var v = getPath(S.onboarding.datos, path);
  return '<label class="opcion"><input type="checkbox" data-campo="'+path+'"'+(v ? ' checked' : '')+'><div><b>'+titulo+'</b>'+(desc ? '<span>'+desc+'</span>' : '')+'</div></label>';
}
var PASOS = {
  sobre: {t:'Empecemos por ti', i:'Con estos datos VITALIA calcula tu punto de partida. Puedes cambiarlos cuando quieras.',
    html:function(){ return campo('nombre','¿Cómo te llamo?','type="text" autocomplete="given-name"','Opcional.')+
      campo('edad','Edad','inputmode="numeric" autocomplete="off"')+
      '<div class="campo"><span class="leyenda">Sexo para la ecuación de metabolismo</span><p class="ayuda">La fórmula de Mifflin-St Jeor usa esta variable para estimar tu gasto.</p></div>'+
      radio('sexo','m','Mujer')+radio('sexo','h','Hombre'); },
    validar:function(d){ var e = num(d.edad);
      if (!(e > 0)) return 'Escribe tu edad en años.';
      if (e < 18) return 'VITALIA está pensada para personas adultas. Si tienes menos de 18 años, habla de tus objetivos con tu familia y un profesional de la salud.';
      if (e > 100) return 'Revisa la edad: debe estar entre 18 y 100 años.';
      if (!d.sexo) return 'Elige la opción que usará la ecuación.'; return null; }},
  medidas: {t:'Tus medidas', i:'Usa números aproximados si no los tienes exactos; podrás actualizarlos.',
    html:function(){ return '<div class="par">'+campo('estatura','Estatura (cm)','inputmode="numeric" autocomplete="off" placeholder="165"')+
      campo('peso','Peso actual (kg)','inputmode="decimal" autocomplete="off" placeholder="72,5"')+'</div>'+
      campo('pesoObjetivo','Peso objetivo (kg)','inputmode="decimal" autocomplete="off"','El peso al que te gustaría llegar con el tiempo.'); },
    validar:function(d){ var h = num(d.estatura), p = num(d.peso), o = num(d.pesoObjetivo);
      if (!(h >= 120 && h <= 230)) return 'Escribe tu estatura en centímetros, entre 120 y 230.';
      if (!(p >= 30 && p <= 300)) return 'Escribe tu peso en kilos, entre 30 y 300.';
      if (!(o >= 30 && o <= 300)) return 'Escribe tu peso objetivo en kilos, entre 30 y 300.'; return null; }},
  actividad: {t:'¿Qué tanto te mueves?', i:'Piensa en una semana normal, no en la mejor.',
    html:function(){ return Object.keys(FACTORES).map(function(k){ return radio('actividad', k, FACTORES[k].t, FACTORES[k].d); }).join(''); },
    validar:function(d){ return d.actividad ? null : 'Elige la opción que más se parezca a tu semana.'; }},
  horarios: {t:'Tu día normal', i:'Con esto armo tu agenda. Si no aciertas, VITALIA irá ajustándose a tus horarios reales.',
    html:function(){ var d = S.onboarding.datos;
      return '<div class="par">'+campo('horarios.desayuno','Desayuno','type="time"')+campo('horarios.almuerzo','Almuerzo','type="time"')+
        campo('horarios.cena','Cena','type="time"')+campo('horarios.dormir','Ir a dormir','type="time"')+'</div>'+
        check('hidratacion','Recordarme tomar agua','Dos recordatorios: a media mañana y a media tarde.')+
        check('merienda','Incluir una merienda en la tarde')+
        (d.merienda ? campo('meriendaHora','Hora de la merienda','type="time"') : '')+
        check('caminata','Incluir una caminata diaria')+
        (d.caminata ? '<div class="par">'+campo('caminataHora','Hora de la caminata','type="time"')+campo('caminataMin','Minutos','inputmode="numeric"')+'</div>' : ''); },
    validar:function(d){ var hs = [d.horarios.desayuno, d.horarios.almuerzo, d.horarios.cena, d.horarios.dormir];
      if (d.merienda) hs.push(d.meriendaHora);
      if (d.caminata) { hs.push(d.caminataHora); var m = num(d.caminataMin); if (!(m >= 5 && m <= 180)) return 'La caminata debe durar entre 5 y 180 minutos.'; }
      if (hs.some(function(h){ return !/^\d{2}:\d{2}$/.test(h || ''); })) return 'Completa todas las horas.'; return null; }},
  meta: {t:'Tu primera meta', i:'Bajar entre 5 y 10 % de tu peso ya mejora la presión, el azúcar en la sangre y el colesterol en muchas personas, y es más alcanzable. Al lograrla, fijamos la siguiente.',
    html:function(){ var d = S.onboarding.datos, ops = Metas.opciones(num(d.peso), num(d.pesoObjetivo), num(d.estatura));
      if (!d.metaPeso || !ops.some(function(o){ return String(o.peso) === String(d.metaPeso); })) d.metaPeso = String(ops[0].peso);
      return ops.map(function(o, k){ return radio('metaPeso', String(o.peso), fmtNum(o.peso,1)+' kg'+(k === 0 ? ' (recomendada)' : ''), 'Bajar '+fmtNum(o.pct,1)+' %, unos '+fmtNum(num(d.peso) - o.peso,1)+' kg.'); }).join('')+
        '<p class="ayuda">Tu meta final sigue siendo '+fmtNum(num(d.pesoObjetivo),1)+' kg.</p>'; },
    validar:function(d){ return d.metaPeso ? null : 'Elige tu primera meta.'; }},
  seguridad: {t:'Antes de calcular', i:'Algunas situaciones necesitan acompañamiento profesional. Si marcas alguna, VITALIA no te propondrá comer menos y te sugerirá definir tu objetivo con un especialista.',
    html:function(){ return check('seguridad.embarazo','Estoy en embarazo')+check('seguridad.lactancia','Estoy lactando')+
      check('seguridad.tca','Tengo o he tenido un trastorno de la conducta alimentaria','Por ejemplo anorexia, bulimia o atracones.')+
      check('seguridad.medica','Tengo una condición médica en tratamiento','Por ejemplo diabetes con medicación, enfermedad renal, cardíaca o de tiroides, o tomo medicamentos que afectan el peso.')+
      '<p class="ayuda">Esta información se guarda solo en tu dispositivo.</p>'; },
    validar:function(){ return null; }}
};
function pasosActivos(){
  var l = S.onboarding.edicion ? ['sobre','medidas','actividad','seguridad'] : ['sobre','medidas','actividad','horarios','seguridad'];
  if (aplicaMeta(S.onboarding.datos)) l.push('meta');
  return l;
}
function onboardingHTML(){
  var ob = S.onboarding, lista = pasosActivos(), clave = lista[ob.paso], P = PASOS[clave];
  var ultimo = ob.paso === lista.length - 1;
  var bienvenida = (ob.paso === 0 && !ob.edicion) ? '<div class="bienvenida ahora" data-momento="'+momento()+'">'+paisajeSVG(momento()).replace('class="paisaje"', 'class="paisaje aparece"')+
    '<div class="contenido"><p class="marca">'+icono('plan')+'VITALIA</p><p>Tu acompañante para comer mejor, moverte más y sostenerlo en el tiempo.</p></div></div>' : '';
  return bienvenida+'<p class="paso">Paso '+(ob.paso+1)+' de '+lista.length+'</p><div class="progreso" aria-hidden="true"><i style="width:'+((ob.paso+1)/lista.length*100)+'%"></i></div>'+
    '<h1 class="titulo">'+P.t+'</h1><p class="intro">'+P.i+'</p>'+P.html()+
    '<p class="error" role="alert">'+esc(ob.error || '')+'</p>'+
    '<div class="pie">'+(ob.paso > 0 ? '<button class="btn btn-ghost" data-a="ob-atras">Atrás</button>' : (ob.edicion ? '<button class="btn btn-ghost" data-a="ob-cancelar">Cancelar</button>' : ''))+
    '<button class="btn btn-primary'+(ob.paso === 0 && !ob.edicion ? ' solo' : '')+'" data-a="ob-sig">'+(ultimo ? (ob.edicion ? 'Guardar y recalcular' : 'Calcular mi plan') : 'Continuar')+'</button></div>'+
    (ob.paso === 0 && !ob.edicion ? '<p class="ayuda" style="margin-top:22px">¿Ya usabas VITALIA en otro dispositivo? <button class="btn-text" data-a="importar">Importar un respaldo</button></p><input type="file" id="archivo-importar" accept="application/json,.json" hidden>'+
      (S.importPendiente ? '<p class="aviso">Respaldo listo para importar. <button class="btn-text" data-a="imp-confirmar">Importar ahora</button></p>' : '') : '');
}
async function finalizarOnboarding(){
  var d = S.onboarding.datos, edicion = S.onboarding.edicion;
  var previo = S.perfil;
  var perfil = {nombre:d.nombre.trim(), edad:Math.round(num(d.edad)), sexo:d.sexo, estatura:num(d.estatura), peso:num(d.peso),
    pesoObjetivo:num(d.pesoObjetivo), actividad:d.actividad, seguridad:Object.assign({}, d.seguridad),
    creado:(previo && previo.creado) || diaKey(),
    excluir:(previo && previo.excluir) || [], modoComida:(previo && previo.modoComida) || 'calorias',
    preguntarComida:previo ? previo.preguntarComida : true};
  if (aplicaMeta(d)) {
    var mp = num(d.metaPeso);
    perfil.meta = (previo && previo.meta && previo.meta.peso === mp && previo.meta.estado === 'activa') ? previo.meta : Metas.nueva(perfil.peso, mp, diaKey());
  } else if (previo && previo.meta) perfil.meta = previo.meta;
  S.perfil = perfil; await Store.set('perfil', perfil);
  if (!previo || previo.peso !== perfil.peso) await guardarPeso(perfil.peso);
  if (!edicion) { S.plantillas = plantillasDesde(d); await Store.set('plantillas', S.plantillas); }
  S.onboarding = null;
  await prepararDia();
  S.recienCreado = !edicion; S.tab = 'plan';
  if (edicion) mostrarToast('Datos actualizados y plan recalculado.');
  render(); iniciarReloj(); window.scrollTo(0,0);
}
async function guardarPeso(p){
  var hoy = diaKey();
  S.pesos = S.pesos.filter(function(x){ return x.fecha !== hoy; });
  S.pesos.push({fecha:hoy, peso:p});
  await Store.set('pesos', S.pesos);
}

/* ---------- Respaldo ---------- */
async function exportar(){
  var datos = await Store.exportar();
  var texto = JSON.stringify(datos, null, 2);
  var nombre = 'vitalia-respaldo-'+hoyKey()+'.json';
  if (Nativo.activo) {
    try {
      var r = await Nativo.plugin('Filesystem').writeFile({path:nombre, data:texto, directory:'CACHE', encoding:'utf8'});
      await Nativo.plugin('Share').share({title:'Respaldo de VITALIA', files:[r.uri], dialogTitle:'Guardar o enviar el respaldo'});
    } catch (e) {
      if (!/cancel/i.test(String(e && (e.message || e.errorMessage)))) { mostrarToast('No se pudo compartir el respaldo.'); renderToast(); }
    }
    return;
  }
  var blob = new Blob([texto], {type:'application/json'});
  if (S.descargas) {
    try { await S.descargas.save({filename:nombre, data:blob}); mostrarToast('Respaldo guardado.'); }
    catch (e) { if (!e || e.code !== 'declined') mostrarToast('No se pudo guardar el respaldo desde aquí.'); }
    renderToast(); return;
  }
  var url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
  mostrarToast('Respaldo descargado: '+nombre); renderToast();
}
async function leerImportacion(archivo){
  try {
    var datos = JSON.parse(await archivo.text());
    if (!datos || datos.app !== 'VITALIA' || typeof datos.kv !== 'object' || !datos.kv.perfil) throw new Error('formato');
    S.importPendiente = datos;
  } catch (e) { S.importPendiente = null; mostrarToast('Ese archivo no es un respaldo de VITALIA.'); }
  render();
}
async function confirmarImportacion(){
  var datos = S.importPendiente; if (!datos) return;
  await Store.importar(datos);
  S.importPendiente = null; S.onboarding = null;
  await cargar();
  mostrarToast('Respaldo importado.'); S.tab = 'hoy'; render(); window.scrollTo(0,0);
}

/* =========================================================
   RENDER Y EVENTOS
   ========================================================= */
function navHTML(){
  var t = [['hoy','Hoy'],['agenda','Agenda'],['progreso','Progreso'],['plan','Plan'],['perfil','Perfil']];
  var actual = S.tab === 'ayuno' ? 'plan' : S.tab === 'semana' ? 'progreso' : S.tab;
  return '<div class="in">'+t.map(function(x){ return '<button data-a="tab" data-tab="'+x[0]+'"'+(actual === x[0] ? ' aria-current="page"' : '')+'>'+icono(x[0])+'<span>'+x[1]+'</span></button>'; }).join('')+'</div>';
}
function render(){
  var app = $('#app'), nav = $('#nav');
  if (S.onboarding) { nav.hidden = true; app.innerHTML = bannerHTML()+onboardingHTML(); renderToast(); Anim.aplicar(); return; }
  nav.hidden = false; nav.innerHTML = navHTML();
  var v = '';
  if (S.tab === 'hoy' || S.tab === 'progreso' || S.tab === 'semana') calcularCoach();
  if (S.tab === 'hoy') v = cabeceraHTML()+heroHTML()+ayunoTarjetaHTML()+coachTarjetaHTML()+retoHTML()+comidaHTML()+diaHTML()+diarioHTML();
  else if (S.tab === 'semana') v = semanaVistaHTML();
  else if (S.tab === 'ayuno') v = ayunoVistaHTML();
  else if (S.tab === 'plan') v = planHTML();
  else if (S.tab === 'agenda') v = agendaHTML();
  else if (S.tab === 'progreso') v = progresoHTML();
  else v = perfilHTML();
  app.innerHTML = bannerHTML()+v;
  renderHoja();
  renderToast();
  Anim.aplicar();
  S.recienHecho = null;
  if (S.celebrar) { S.celebrar = false; celebrar(); }
  Nativo.reprogramar();
}
async function guardarDiario(){ await Store.set('diario:'+S.dia.fecha, S.diario); }
var notaTimer = null;

document.addEventListener('click', async function(e){
  var b = e.target.closest('[data-a]'); if (!b) return;
  var a = b.dataset.a, id = b.dataset.id;
  if (a !== 'borrar') S.confirmarBorrado = false;
  switch (a) {
    case 'tab':
      if (b.dataset.tab === 'agenda') S.edicion = JSON.parse(JSON.stringify(S.plantillas));
      if (b.dataset.tab !== 'plan') S.recienCreado = false;
      S.tab = b.dataset.tab; S.abierto = S.posponerDe = S.horaDe = null; S.importPendiente = null;
      S.ayunoAccion = null; S.confirmarPausa = false; S.hoja = null; S.metaEditar = false; S.eligiendoReto = false; if (b.dataset.tab === 'ayuno' && !S.ayuno.activo) S.ayunoFlujo = null;
      render(); window.scrollTo(0,0); break;
    case 'abrir': S.abierto = S.abierto === id ? null : id; S.posponerDe = S.horaDe = null; render(); break;
    case 'hacer': await accion(id, b.dataset.e); break;
    case 'posponer-abrir': S.posponerDe = id; S.horaDe = null; render(); break;
    case 'posponer': await accion(id, 'pospuesta', {min:Number(b.dataset.min)}); break;
    case 'hora-abrir': S.horaDe = id; S.posponerDe = null; render(); break;
    case 'hora-guardar': {
      var inp = document.getElementById('hora-'+b.dataset.ctx+'-'+id);
      var v = inp && inp.value;
      if (!v) return;
      if (ordenMin(v) > ahoraDia()) { mostrarToast('Esa hora todavía no ha llegado. Elige una anterior.'); renderToast(); return; }
      await accion(id, 'completada', {hora:v}); break;
    }
    case 'cancelar': S.posponerDe = S.horaDe = null; render(); break;
    case 'deshacer': await deshacer(); break;
    case 'sug-aceptar': {
      var pl = S.plantillas.find(function(x){ return x.id === id; }); if (!pl) return;
      pl.hora = b.dataset.hora; await Store.set('plantillas', S.plantillas);
      S.descartadas.__respondidaEl = S.dia.fecha; await Store.set('descartadas', S.descartadas);
      S.dia.items = Agenda.sincronizar(S.dia.items, S.plantillas, S.dia.fecha, null);
      await guardarDia(); calcularSugerencias();
      mostrarToast(frase('Listo: '+minuscula(pl.nombre)+' ahora a las '+fmtHora(pl.hora))); render(); break;
    }
    case 'sug-ayuno':
      S.ayunoFlujo = {paso:'vista', nivel:b.dataset.nivel, fin:S.ayuno.fin, cond:{}};
      S.descartadas.__respondidaEl = S.dia.fecha; await Store.set('descartadas', S.descartadas);
      S.tab = 'ayuno'; render(); window.scrollTo(0,0); break;
    case 'ayuno-ir-pausa':
      S.descartadas.__respondidaEl = S.dia.fecha; await Store.set('descartadas', S.descartadas);
      S.ayunoFlujo = null; S.confirmarPausa = true; S.tab = 'ayuno'; render(); window.scrollTo(0,0); break;
    case 'ayuno-iniciar': {
      var ms = b.dataset.hora ? msHoy(b.dataset.hora) : Date.now();
      var antesA = JSON.stringify(S.ayunos);
      var nueva = Ayuno.nueva(S.ayuno, diaKey(new Date(ms)), ms);
      S.ayunos.push(nueva); await guardarAyunos(); S.ayunoAccion = null;
      mostrarToast(frase('Ayuno iniciado. Termina a las '+fmtHora(hhmmDeMs(Ayuno.progreso(nueva, ms).finPrevisto))), null, antesA); render(); break;
    }
    case 'ayuno-omitir': {
      var antesO = JSON.stringify(S.ayunos);
      S.ayunos.push(Ayuno.omitida(S.ayuno, S.dia.fecha)); await guardarAyunos();
      mostrarToast('Anotado: hoy no hay ayuno. Mañana seguimos.', null, antesO); render(); break;
    }
    case 'ayuno-accion': S.ayunoAccion = b.dataset.v; render(); break;
    case 'ayuno-cancelar': S.ayunoAccion = null; render(); break;
    case 'ayuno-snooze': S.ayunoSnooze = Date.now() + 30*60000; render(); break;
    case 'ayuno-cerrar':
    case 'ayuno-hora-fin': {
      var sc = Ayuno.enCurso(S.ayunos); if (!sc) return;
      var fin = Date.now();
      if (a === 'ayuno-hora-fin') {
        var hv = $('#ayuno-hora').value; if (!hv) return;
        fin = msHoy(hv);
        if (fin > Date.now()) { mostrarToast('Esa hora todavía no ha llegado.'); renderToast(); return; }
        if (fin < sc.inicio) { mostrarToast('Esa hora es anterior al inicio del ayuno.'); renderToast(); return; }
      }
      var antesC = JSON.stringify(S.ayunos);
      Ayuno.cerrar(sc, fin); await guardarAyunos(); S.ayunoAccion = null;
      if (sc.estado === 'completado') S.celebrar = true;
      mostrarToast(sc.estado === 'completado' ? frase('Ayuno completo: '+fmtDur(sc.fin - sc.inicio)+'. Buen trabajo')
                                              : 'Ayuno de '+fmtDur(sc.fin - sc.inicio)+'. Anotado; mañana lo intentamos de nuevo.', null, antesC);
      render(); break;
    }
    case 'ayuno-hora-inicio': {
      var hi = $('#ayuno-hora').value; if (!hi) return;
      if (ordenMin(hi) > ahoraDia()) { mostrarToast('Esa hora todavía no ha llegado.'); renderToast(); return; }
      var antesI = JSON.stringify(S.ayunos), msI = msHoy(hi);
      var ni = Ayuno.nueva(S.ayuno, S.dia.fecha, msI); S.ayunos.push(ni); await guardarAyunos(); S.ayunoAccion = null;
      mostrarToast(frase('Ayuno iniciado. Termina a las '+fmtHora(hhmmDeMs(Ayuno.progreso(ni, msI).finPrevisto))), null, antesI); render(); break;
    }
    case 'af-paso': S.ayunoFlujo.paso = b.dataset.paso; render(); window.scrollTo(0,0); break;
    case 'af-salir': S.ayunoFlujo = null; S.tab = S.ayuno.activo ? 'ayuno' : 'plan'; render(); window.scrollTo(0,0); break;
    case 'af-chequeo': {
      var alguna = Object.keys(S.ayunoFlujo.cond).some(function(k){ return S.ayunoFlujo.cond[k]; });
      S.ayunoFlujo.paso = alguna ? 'bloqueado' : 'nivel'; render(); window.scrollTo(0,0); break;
    }
    case 'af-vista':
      if (!Ayuno.finValido(S.ayunoFlujo.fin)) { $('#af-error').textContent = 'Elige una hora de cierre entre la 1:00 p. m. y las 11:00 p. m.'; return; }
      S.ayunoFlujo.paso = 'vista'; render(); window.scrollTo(0,0); break;
    case 'af-editar': S.ayunoFlujo = {paso:'nivel', nivel:S.ayuno.nivel, fin:S.ayuno.fin, cond:{}}; render(); window.scrollTo(0,0); break;
    case 'af-activar': await activarAyuno(); break;
    case 'ayuno-pausa': S.confirmarPausa = true; render(); break;
    case 'ayuno-pausa-no': S.confirmarPausa = false; render(); break;
    case 'ayuno-pausa-si': await pausarAyuno(); break;
    case 'sug-descartar':
      S.descartadas[id] = S.dia.fecha; S.descartadas.__respondidaEl = S.dia.fecha; await Store.set('descartadas', S.descartadas);
      calcularSugerencias(); render(); break;
    case 'diario': {
      var k = b.dataset.k, val = b.dataset.v;
      S.diario[k] = S.diario[k] === val ? null : val;
      await guardarDiario(); render(); break;
    }
    case 'ob-sig': {
      var ob = S.onboarding, lista = pasosActivos();
      var err = PASOS[lista[ob.paso]].validar(ob.datos);
      if (err) { ob.error = err; render(); return; }
      ob.error = null;
      if (ob.paso === lista.length - 1) { await finalizarOnboarding(); return; }
      ob.paso++; render(); window.scrollTo(0,0); break;
    }
    case 'ob-atras': S.onboarding.paso--; S.onboarding.error = null; render(); window.scrollTo(0,0); break;
    case 'ob-cancelar': S.onboarding = null; render(); break;
    case 'editar-perfil': {
      var p = S.perfil, d = datosIniciales();
      Object.assign(d, {metaPeso:p.meta ? String(p.meta.peso) : '', nombre:p.nombre, edad:String(p.edad), sexo:p.sexo, estatura:String(p.estatura).replace('.',','),
        peso:String(p.peso).replace('.',','), pesoObjetivo:String(p.pesoObjetivo).replace('.',','), actividad:p.actividad,
        seguridad:Object.assign({}, p.seguridad)});
      S.onboarding = {paso:0, datos:d, edicion:true}; render(); window.scrollTo(0,0); break;
    }
    case 'peso-guardar': {
      var val2 = num($('#nuevo-peso').value);
      if (!(val2 >= 30 && val2 <= 300)) { $('#peso-error').textContent = 'Escribe un peso entre 30 y 300 kg.'; return; }
      S.perfil.peso = val2; await Store.set('perfil', S.perfil); await guardarPeso(val2);
      mostrarToast('Peso guardado.'); render(); break;
    }
    case 'ag-add': S.edicion.push({id:uid(), tipo:'personal', nombre:'Nueva actividad', hora:deMin(Math.ceil((ahoraMin()+60)/15)*15), dias:TODOS_LOS_DIAS.slice()}); render(); break;
    case 'ag-quitar': S.edicion = S.edicion.filter(function(x){ return x.id !== id; }); render(); break;
    case 'ag-dia': {
      var pl2 = S.edicion.find(function(x){ return x.id === id; }); if (!pl2) return;
      var dd = Number(b.dataset.d), dias = (pl2.dias || TODOS_LOS_DIAS).slice();
      var idx = dias.indexOf(dd);
      if (idx === -1) dias.push(dd); else if (dias.length > 1) dias.splice(idx, 1);
      else { $('#ag-error').textContent = 'Cada actividad necesita al menos un día. Si no la quieres, usa Quitar.'; return; }
      pl2.dias = dias.sort(); render(); break;
    }
    case 'ag-guardar': {
      if (S.edicion.some(function(x){ return !x.nombre.trim(); })) { $('#ag-error').textContent = 'Cada actividad necesita un nombre.'; return; }
      if (S.edicion.some(function(x){ return !/^\d{2}:\d{2}$/.test(x.hora); })) { $('#ag-error').textContent = 'Revisa las horas: todas deben estar completas.'; return; }
      S.plantillas = S.edicion.map(function(x){ return Object.assign({}, x, {nombre:x.nombre.trim()}); }).sort(function(a,b){ return ordenMin(a.hora) - ordenMin(b.hora); });
      await Store.set('plantillas', S.plantillas);
      S.dia.items = Agenda.sincronizar(S.dia.items, S.plantillas, S.dia.fecha, ahoraDia() - 30);
      await guardarDia(); calcularSugerencias(); await tick(false);
      S.edicion = JSON.parse(JSON.stringify(S.plantillas));
      mostrarToast('Cambios guardados.'); render(); break;
    }
    case 'exportar': await exportar(); break;
    case 'anillo': S.anilloDetalle = !S.anilloDetalle; render(); break;
    case 'alerta-descartar': S.descartadas['alerta-'+id] = S.dia.fecha; await Store.set('descartadas', S.descartadas); render(); break;
    case 'ajuste-aplicar':
      await aplicarAjuste(Number(b.dataset.kcal), b.dataset.motivo);
      if (b.dataset.motivo === 'rapido') { S.descartadas['alerta-rapido'] = S.dia.fecha; await Store.set('descartadas', S.descartadas); }
      render(); break;
    case 'ajuste-no': S.perfil.ultimoAjuste = S.dia.fecha; await guardarPerfil(); mostrarToast('Tu plan sigue igual. Lo revisamos de nuevo en 3 semanas.'); render(); break;
    case 'ajuste-actividad': {
      S.perfil.ultimoAjuste = S.dia.fecha; await guardarPerfil();
      var cam = S.plantillas.find(function(x){ return x.tipo === 'caminata'; });
      if (cam) { var mins = (cam.nombre.match(/(\d+)/) || [0, 20])[1]; cam.nombre = 'Caminata de '+(Number(mins) + 15)+' minutos'; await Store.set('plantillas', S.plantillas);
        S.dia.items = Agenda.sincronizar(S.dia.items, S.plantillas, S.dia.fecha, ahoraDia() - 30); await guardarDia(); mostrarToast(frase('Listo: tu caminata ahora es de '+(Number(mins) + 15)+' minutos')); }
      else { S.plantillas.push({id:uid(), tipo:'caminata', nombre:'Caminata de 15 minutos', hora:'18:00', dias:TODOS_LOS_DIAS.slice()}); await Store.set('plantillas', S.plantillas);
        S.dia.items = Agenda.sincronizar(S.dia.items, S.plantillas, S.dia.fecha, ahoraDia() - 30); await guardarDia(); mostrarToast('Listo: agregué una caminata de 15 minutos a las 6:00 p. m. Puedes moverla en Agenda.'); }
      render(); break;
    }
    case 'ajuste-reset': S.perfil.ajusteKcal = 0; await guardarPerfil(); mostrarToast('Quitado el ajuste.'); render(); break;
    case 'reto-elegir': {
      S.reto = Retos.nuevo(id, S.dia.fecha); await Store.set('reto', S.reto);
      S.eligiendoReto = false; S.retoTerminado = null;
      mostrarToast(frase('Reto elegido: '+Retos.CATALOGO[id].t.toLowerCase()+'. Empieza hoy')); render(); break;
    }
    case 'reto-elegir-abrir': S.retoTerminado = null; S.eligiendoReto = true; render(); break;
    case 'reto-cancelar': S.eligiendoReto = false; render(); break;
    case 'reto-terminado-ok': S.retoTerminado = null; render(); break;
    case 'logro-ok': S.logroNuevo = null; render(); break;
    case 'semana-listo': {
      var dom = domingoDe(S.dia.fecha); S.revisiones[dom] = S.dia.fecha; await Store.set('revisiones', S.revisiones);
      S.tab = 'hoy'; render(); window.scrollTo(0,0); break;
    }
    case 'sugerir': abrirHoja({modo:'sugerir', momento:b.dataset.m || momentoActual()}); render(); break;
    case 'anotar': abrirHoja({modo:'menu'}); render(); break;
    case 'hoja-cerrar': S.hoja = null; render(); break;
    case 'hoja-momento': S.hoja.momento = b.dataset.m; render(); break;
    case 'hoja-modo': S.hoja.modo = b.dataset.modo; if (b.dataset.modo === 'menu') { S.hoja.items = []; S.hoja.origen = null; S.hoja.nombre = null; } render(); break;
    case 'hoja-plato': {
      var pt = PLATOS.find(function(x){ return x.id === id; }); if (!pt) return;
      Object.assign(S.hoja, {modo:'armar', nombre:pt.n, origen:pt.id, items:pt.comp.map(function(c){ return {a:c[0], n:c[1]}; })}); render(); break;
    }
    case 'hoja-add': {
      var ya = S.hoja.items.find(function(x){ return x.a === id; });
      if (ya) ya.n += pasoDe(id); else S.hoja.items.push({a:id, n:1});
      S.hoja.busca = ''; render(); break;
    }
    case 'hoja-n': {
      var x = S.hoja.items[+b.dataset.i]; if (!x) return;
      x.n = Math.round((x.n + Number(b.dataset.d)*pasoDe(x.a))*4)/4;
      if (x.n <= 0) S.hoja.items.splice(+b.dataset.i, 1);
      render(); break;
    }
    case 'hoja-mano': { var k2 = b.dataset.k; S.hoja.mano[k2] = Math.max(0, S.hoja.mano[k2] + Number(b.dataset.d)); render(); break; }
    case 'hoja-guardar': {
      var h = S.hoja; if (!h.items.length) return;
      var nom = h.nombre || h.items.slice(0, 2).map(function(x){ var n = ALIMENTOS[x.a].n; return n.charAt(0).toUpperCase()+n.slice(1); }).join(' y ')+(h.items.length > 2 ? ' y más' : '');
      await registrarComida({momento:h.momento, instId:h.instId || null, modo:'alimentos', items:h.items, nombre:nom, origen:h.origen || null});
      S.hoja = null; render(); break;
    }
    case 'hoja-guardar-mano': {
      var mm = S.hoja.mano; if (!mm.proteina && !mm.carbo && !mm.verdura && !mm.grasa) return;
      await registrarComida({momento:S.hoja.momento, instId:S.hoja.instId || null, modo:'mano', mano:Object.assign({}, mm), nombre:'Plato medido con la mano', origen:null});
      S.hoja = null; render(); break;
    }
    case 'prop-elegir': {
      var op = S.hoja.opciones[+b.dataset.k]; S.ultimaPropuesta[S.hoja.momento] = op;
      mostrarToast('Buen plan. Cuando termines, confírmalo y lo anoto por ti.'); S.hoja = null; render(); break;
    }
    case 'prop-comida': {
      var op2 = S.hoja.opciones[+b.dataset.k], mo = S.hoja.momento, itM = itemDeMomento(mo);
      await registrarComida({momento:mo, instId:itM ? itM.id : null, modo:'alimentos', items:op2.items, nombre:op2.n, origen:op2.id});
      S.hoja = null;
      if (itM && ['pendiente','programada','pospuesta','en_curso'].indexOf(itM.estado) !== -1) await accion(itM.id, 'completada', {sinHoja:true});
      else render();
      break;
    }
    case 'registrar-propuesta': {
      var op3 = S.ultimaPropuesta[S.hoja.momento]; if (!op3) return;
      await registrarComida({momento:S.hoja.momento, instId:S.hoja.instId || null, modo:'alimentos', items:op3.items, nombre:op3.n, origen:op3.id});
      delete S.ultimaPropuesta[S.hoja.momento]; S.hoja = null; render(); break;
    }
    case 'comida-quitar':
      S.comidas = S.comidas.filter(function(c){ return c.id !== id; }); await guardarComidas(); mostrarToast('Quitado.'); render(); break;
    case 'meta-editar': S.metaEditar = !S.metaEditar; render(); break;
    case 'meta-elegir':
      S.perfil.meta = Metas.nueva(tendenciaActual(), Number(b.dataset.peso), S.dia.fecha); S.metaEditar = false; await guardarPerfil();
      mostrarToast(frase('Tu meta ahora es '+fmtNum(S.perfil.meta.peso,1)+' kg')); render(); break;
    case 'meta-mantener':
      if (planActual().metaAlcanzada) S.perfil.metasLogradas = (S.perfil.metasLogradas || 0) + 1;
      S.perfil.meta.estado = 'mantenimiento'; S.perfil.meta.mantenerHasta = sumarDias(S.dia.fecha, Metas.MANTENER_DIAS); await guardarPerfil();
      mostrarToast('Fase de mantenimiento: 4 semanas comiendo lo que gastas.'); render(); break;
    case 'meta-siguiente': {
      if (planActual().metaAlcanzada) S.perfil.metasLogradas = (S.perfil.metasLogradas || 0) + 1;
      var sg = Metas.opciones(tendenciaActual(), S.perfil.pesoObjetivo, S.perfil.estatura)[0];
      if (sg) { S.perfil.meta = Metas.nueva(tendenciaActual(), sg.peso, S.dia.fecha); mostrarToast(frase('Siguiente meta: '+fmtNum(sg.peso,1)+' kg')); }
      else { S.perfil.meta.estado = 'final'; mostrarToast('Llegaste a tu meta final.'); }
      await guardarPerfil(); render(); break;
    }
    case 'meta-final': if (planActual().metaAlcanzada) S.perfil.metasLogradas = (S.perfil.metasLogradas || 0) + 1; S.perfil.meta.estado = 'final'; await guardarPerfil(); mostrarToast('Ahora el objetivo es mantener tu peso.'); render(); break;
    case 'meta-info-ok': S.descartadas.metaInfo = true; S.metaNueva = false; await Store.set('descartadas', S.descartadas); render(); break;
    case 'nativo-exactas': await Nativo.pedirExactas(); render(); break;
    case 'importar': { var f = document.getElementById('archivo-importar'); if (f) f.click(); break; }
    case 'imp-cancelar': S.importPendiente = null; render(); break;
    case 'imp-confirmar': await confirmarImportacion(); break;
    case 'borrar':
      if (!S.confirmarBorrado) { S.confirmarBorrado = true; render(); return; }
      await Store.borrarTodo();
      if (Nativo.activo) { try { var pn = await Nativo.plugin('LocalNotifications').getPending(); if (pn.notifications.length) await Nativo.plugin('LocalNotifications').cancel({notifications:pn.notifications.map(function(n){ return {id:n.id}; })}); } catch (e) {} Nativo.firma = null; }
      Object.assign(S, {perfil:null, plantillas:[], pesos:[], dia:null, historial:[], diarios:[], diario:{}, sugerencias:[], descartadas:{},
        prefs:Object.assign({}, Recordatorios.PREDETERMINADO), tab:'hoy', ayuno:{activo:false}, ayunos:[], ayunoFlujo:null, comidas:[], hoja:null, ultimaPropuesta:{}, metaNueva:false, comidasDias:{}, reto:null, retosHist:[], retoTerminado:null, logros:{}, logroNuevo:null, revisiones:{}, contadorComidas:0, totalEventos:0, confirmarBorrado:false,
        onboarding:{paso:0, datos:datosIniciales()}});
      ocultarToast(); render(); window.scrollTo(0,0); break;
  }
});
function alCambiar(e){
  var t = e.target;
  if (t.id === 'archivo-importar' && e.type === 'change' && t.files && t.files[0]) { leerImportacion(t.files[0]); return; }
  if (t.dataset.campo && S.onboarding) {
    var path = t.dataset.campo;
    var v = t.type === 'checkbox' ? t.checked : t.value;
    setPath(S.onboarding.datos, path, v);
    if (t.type === 'checkbox' && (path === 'merienda' || path === 'caminata') && e.type === 'change') render();
  }
  if (t.dataset.ag && S.edicion) {
    var pl = S.edicion.find(function(x){ return x.id === t.dataset.id; }); if (!pl) return;
    if (t.dataset.ag === 'tipo') {
      if (e.type !== 'change') return;
      var eraDefecto = Object.keys(TIPOS).some(function(k){ return TIPOS[k].n === pl.nombre; }) || pl.nombre === 'Nueva actividad';
      pl.tipo = t.value;
      if (eraDefecto) { pl.nombre = TIPOS[t.value].n; render(); }
    } else pl[t.dataset.ag] = t.value;
  }
  if (t.dataset.afCond && S.ayunoFlujo) S.ayunoFlujo.cond[t.dataset.afCond] = t.checked;
  if (t.dataset.afNivel && S.ayunoFlujo && e.type === 'change') { S.ayunoFlujo.nivel = t.dataset.afNivel; render(); }
  if (t.hasAttribute('data-af-fin') && S.ayunoFlujo) {
    S.ayunoFlujo.fin = t.value;
    var vv = Ayuno.finValido(t.value) ? Ayuno.ventana(S.ayunoFlujo) : null, el = document.getElementById('af-ventana');
    if (el) el.textContent = vv ? frase('Tu ventana de comida sería de '+fmtHora(vv.inicio)+' a '+fmtHora(vv.fin)) : 'Elige una hora entre la 1:00 p. m. y las 11:00 p. m.';
  }
  if (t.hasAttribute('data-hoja-buscar') && S.hoja) {
    S.hoja.busca = t.value; var rz = document.getElementById('hoja-resultados');
    if (rz) rz.innerHTML = resultadosHTML(t.value, Comer.excluidas(S.perfil.excluir));
  }
  if (t.dataset.prefComida && e.type === 'change') { S.perfil.modoComida = t.dataset.prefComida; guardarPerfil(); }
  if (t.hasAttribute('data-pref-preguntar') && e.type === 'change') { S.perfil.preguntarComida = t.checked; guardarPerfil(); }
  if (t.dataset.prefExcluir && e.type === 'change') {
    var lista = (S.perfil.excluir || []).filter(function(k){ return k !== t.dataset.prefExcluir; });
    if (t.checked) lista.push(t.dataset.prefExcluir);
    S.perfil.excluir = lista; guardarPerfil();
  }
  if (t.dataset.pref && e.type === 'change') { S.prefs[t.dataset.pref] = Number(t.value); Store.set('prefs', S.prefs); Nativo.reprogramar(); }
  if (t.dataset.aCambio === 'notif' && e.type === 'change') activarNotificaciones(t.checked);
  if (t.hasAttribute('data-diario-nota')) {
    S.diario.nota = t.value;
    clearTimeout(notaTimer);
    notaTimer = setTimeout(async function(){ await guardarDiario(); var s = document.getElementById('diario-estado'); if (s) s.textContent = 'Guardado.'; }, 600);
  }
}
document.addEventListener('input', alCambiar);
document.addEventListener('change', alCambiar);
document.addEventListener('toggle', function(e){ if (e.target.id === 'diario') S.diarioAbierto = e.target.open; }, true);
document.addEventListener('keydown', function(e){
  if (e.key === 'Escape' && S.hoja) { S.hoja = null; render(); return; }
  if (e.key === 'Enter' && e.target.id === 'nuevo-peso') { e.preventDefault(); document.querySelector('[data-a="peso-guardar"]').click(); }
});

/* =========================================================
   ARRANQUE
   ========================================================= */
async function cargar(){
  S.perfil = await Store.get('perfil') || null;
  S.plantillas = (await Store.get('plantillas') || []).map(function(p){ return Object.assign({dias:TODOS_LOS_DIAS.slice()}, p); });
  S.pesos = await Store.get('pesos') || [];
  S.prefs = Object.assign({}, Recordatorios.PREDETERMINADO, await Store.get('prefs') || {});
  S.descartadas = await Store.get('descartadas') || {};
  S.ayuno = await Store.get('ayuno') || {activo:false};
  S.reto = await Store.get('reto') || null;
  S.retosHist = await Store.get('retosHist') || [];
  S.logros = await Store.get('logros') || {};
  S.revisiones = await Store.get('revisiones') || {};
  S.contadorComidas = await Store.get('contadorComidas') || 0;
  S.celebradas = await Store.get('celebradas') || {};
  S.ayunos = await Store.get('ayunos') || [];
  S.totalEventos = await Store.contarEventos();
  if (!S.perfil) { S.onboarding = {paso:0, datos:datosIniciales()}; return; }
  if (!S.perfil.meta && aplicaMeta({peso:S.perfil.peso, pesoObjetivo:S.perfil.pesoObjetivo, estatura:S.perfil.estatura, seguridad:S.perfil.seguridad})) {
    S.perfil.meta = Metas.nueva(S.perfil.peso, Metas.opciones(S.perfil.peso, S.perfil.pesoObjetivo, S.perfil.estatura)[0].peso, diaKey());
    await guardarPerfil(); S.metaNueva = true;
  }
  await prepararDia();
}
(async function iniciar(){
  await Store.abrir();
  await Nativo.iniciar();
  await cargar();
  Nativo.listo = true;
  render();
  if (S.perfil) iniciarReloj();
  await Nativo.procesarCola();

  // Acción llegada desde una notificación (?id=...&accion=...)
  var q = new URLSearchParams(location.search);
  if (q.get('id') && q.get('accion') && S.perfil) { await accionExterna(q.get('id'), q.get('accion')); history.replaceState(null, '', location.pathname); }

  if ('serviceWorker' in navigator && !window.VITALIA_PORTABLE && !Nativo.activo && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(function(){});
    navigator.serviceWorker.addEventListener('message', function(e){
      if (e.data && e.data.tipo === 'accion') accionExterna(e.data.id, e.data.accion);
    });
  }
  // Dentro de claude.ai, las descargas pasan por la capacidad «downloads».
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('downloads').then(function(d){ S.descargas = d; }).catch(function(){});
  }
})();
