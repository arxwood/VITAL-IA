/* VITALIA 1.0 · Núcleo
   Motor nutricional, motor de comportamiento (agenda, aprendizaje,
   recordatorios) y seguimiento. Sin interfaz ni almacenamiento:
   todo se comprueba con pruebas/nucleo.test.js. */
'use strict';
var VERSION = '1.3.0';

/* ---------- Utilidades ---------- */
var pad = function(n){ return String(n).padStart(2,'0'); };
var hoyKey = function(d){ d = d || new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); };
var fechaDeKey = function(k){ var p = k.split('-').map(Number); return new Date(p[0], p[1]-1, p[2], 12); };
var sumarDias = function(k, n){ var d = fechaDeKey(k); d.setDate(d.getDate()+n); return hoyKey(d); };
var diasEntre = function(a, b){ return Math.round((fechaDeKey(b) - fechaDeKey(a))/86400000); };
var aMin = function(hhmm){ var p = String(hhmm).split(':').map(Number); return p[0]*60+p[1]; };
var deMin = function(m){ m = Math.max(0, Math.min(1439, Math.round(m))); return pad(Math.floor(m/60))+':'+pad(m%60); };
var ahoraMin = function(){ var d = new Date(); return d.getHours()*60+d.getMinutes(); };
var redondear5 = function(m){ return Math.round(m/5)*5; };
/* El día de VITALIA va de 4:00 a. m. a 4:00 a. m.: lo que pasa de madrugada
   (acostarse a las 12:30, una cena tardía) cuenta como parte del día anterior. */
var CORTE_DIA = 240;
var ordenMin = function(hhmm){ return (aMin(hhmm) - CORTE_DIA + 1440) % 1440; };
var desdeOrden = function(m){ m = Math.max(0, Math.min(1439, Math.round(m))); return deMin((m + CORTE_DIA) % 1440); };
var diaKey = function(d){ d = d || new Date(); return hoyKey(new Date(d.getTime() - CORTE_DIA*60000)); };
var ahoraDia = function(){ return ordenMin(deMin(ahoraMin())); };
var fmtHora = function(hhmm){ var p = String(hhmm).split(':').map(Number); var h = p[0], m = p[1]; var suf = h < 12 ? 'a.\u00a0m.' : 'p.\u00a0m.'; var h12 = h % 12 === 0 ? 12 : h % 12; return h12+':'+pad(m)+'\u00a0'+suf; };
var fmtNum = function(n, dec){ dec = dec || 0; return Number(n).toLocaleString('es-CO', {minimumFractionDigits:dec, maximumFractionDigits:dec}); };
var num = function(v){ var n = parseFloat(String(v == null ? '' : v).replace(',','.')); return isNaN(n) ? NaN : n; };
var uid = function(){ return Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4); };
/* Cierra una frase con punto, salvo que ya termine en uno (por ejemplo «a. m.»). */
var frase = function(s){ return /[.!?]$/.test(s) ? s : s+'.'; };
var mediana = function(a){ if (!a.length) return NaN; var s = a.slice().sort(function(x,y){ return x-y; }); var m = Math.floor(s.length/2); return s.length % 2 ? s[m] : (s[m-1]+s[m])/2; };
var DIAS_CORTOS = ['D','L','M','X','J','V','S'];
var DIAS_LARGOS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
var TODOS_LOS_DIAS = [0,1,2,3,4,5,6];

/* ---------- Motor nutricional ---------- */
var FACTORES = {
  sedentario: {f:1.2,   t:'Sedentario', d:'Pasas casi todo el día sentado y casi no haces ejercicio.'},
  ligero:     {f:1.375, t:'Ligero',     d:'Caminas a diario o entrenas de 1 a 3 días por semana.'},
  moderado:   {f:1.55,  t:'Moderado',   d:'Entrenas de 3 a 5 días por semana.'},
  activo:     {f:1.725, t:'Activo',     d:'Entrenas fuerte 6 o 7 días por semana.'},
  muy_activo: {f:1.9,   t:'Muy activo', d:'Tienes un trabajo físico pesado o entrenas dos veces al día.'}
};

var Nutricion = {
  /* Mifflin MD, St Jeor ST, et al. Am J Clin Nutr. 1990;51(2):241-7 */
  tmb: function(p){ return 10*p.peso + 6.25*p.estatura - 5*p.edad + (p.sexo === 'h' ? 5 : -161); },
  imc: function(peso, estatura){ var m = estatura/100; return peso/(m*m); },
  pesoParaImc: function(imc, estatura){ var m = estatura/100; return imc*m*m; },
  REGLAS: {deficitPct:0.20, deficitMax:500, pisoMujer:1200, pisoHombre:1500, proteinaGKg:1.6, grasaPct:0.30, imcRefProteina:25, imcMin:18.5},
  plan: function(p){
    var R = this.REGLAS;
    var tmb = this.tmb(p);
    var factor = FACTORES[p.actividad].f;
    var get = tmb*factor;
    var imc = this.imc(p.peso, p.estatura);
    var piso = p.sexo === 'h' ? R.pisoHombre : R.pisoMujer;
    var s = p.seguridad || {};
    var supervisado = !!(s.embarazo || s.lactancia || s.tca || s.medica);
    var avisos = [];
    var modo, objetivo, deficit = 0, mantenimiento = false, metaAlcanzada = false;

    if (supervisado) {
      modo = 'supervisado'; objetivo = get;
      avisos.push('Por lo que indicaste en la evaluación, VITALIA no te propone un déficit calórico. Abajo verás solo una estimación de tu gasto diario. Define tu objetivo de peso con tu médico o nutricionista.');
    } else if (imc < R.imcMin) {
      modo = 'mantener'; objetivo = get;
      avisos.push('Tu IMC actual está por debajo de 18,5, así que VITALIA no propone bajar de peso. Si te preocupa tu peso, conviene revisarlo con un profesional.');
    } else if (p.meta && p.meta.estado === 'mantenimiento') {
      modo = 'mantener'; objetivo = get; mantenimiento = true;
    } else if ((p.pesoTendencia || p.peso) <= (p.meta && p.meta.estado === 'activa' ? p.meta.peso : p.pesoObjetivo)) {
      modo = 'mantener'; objetivo = get; metaAlcanzada = !!(p.meta && p.meta.estado === 'activa');
    } else {
      modo = 'bajar';
      if (get <= piso) {
        objetivo = get; deficit = 0;
        avisos.push('Tu gasto estimado ya está cerca del mínimo que VITALIA usa sin supervisión profesional, así que no te propone comer menos. Sumar actividad física es la vía más segura; un profesional puede orientarte mejor.');
      } else {
        deficit = Math.min(get*R.deficitPct, R.deficitMax);
        objetivo = get - deficit;
        if (objetivo < piso) {
          objetivo = piso; deficit = get - piso;
          avisos.push('Tu meta se ajustó a '+fmtNum(piso)+' kcal, el mínimo que VITALIA usa sin supervisión profesional.');
        }
      }
    }
    var pesoMinSano = this.pesoParaImc(R.imcMin, p.estatura);
    if (p.pesoObjetivo < pesoMinSano) {
      avisos.push('El peso objetivo que indicaste queda por debajo de un IMC de 18,5 (unos '+fmtNum(pesoMinSano,1)+' kg para tu estatura). Te recomiendo revisarlo con un profesional.');
    }
    objetivo = Math.round(objetivo/10)*10;
    var pesoRef = Math.min(p.peso, this.pesoParaImc(R.imcRefProteina, p.estatura));
    var proteina = Math.round(R.proteinaGKg*pesoRef);
    var grasa = Math.round(objetivo*R.grasaPct/9);
    var carbos = Math.max(0, Math.round((objetivo - proteina*4 - grasa*9)/4));
    return {tmb:tmb, factor:factor, get:get, imc:imc, piso:piso, modo:modo, deficit:deficit, objetivo:objetivo,
            pesoRef:pesoRef, proteina:proteina, grasa:grasa, carbos:carbos, avisos:avisos, mantenimiento:mantenimiento, metaAlcanzada:metaAlcanzada};
  }
};

/* ---------- Seguimiento de peso ----------
   Tendencia con media móvil exponencial que tiene en cuenta los días
   entre registros, para que un solo pesaje cuente poco. */
var Tendencia = {
  ALFA_DIARIO: 0.1,
  calcular: function(pesos){
    var orden = pesos.slice().sort(function(a,b){ return a.fecha < b.fecha ? -1 : 1; });
    var out = [], t = null, prev = null, self = this;
    orden.forEach(function(x){
      if (t === null) t = x.peso;
      else {
        var dias = Math.max(1, diasEntre(prev, x.fecha));
        var alfa = 1 - Math.pow(1 - self.ALFA_DIARIO, dias);
        t = t + alfa*(x.peso - t);
      }
      prev = x.fecha;
      out.push({fecha:x.fecha, peso:x.peso, tendencia:t});
    });
    return out;
  },
  /* Cambio de la tendencia en los últimos `dias`. Exige 14 días de
     historia y 4 registros para no concluir nada de un solo día. */
  cambio: function(serie, dias){
    if (serie.length < 4) return null;
    var ultimo = serie[serie.length-1];
    if (diasEntre(serie[0].fecha, ultimo.fecha) < 14) return null;
    var limite = sumarDias(ultimo.fecha, -dias);
    var base = null;
    for (var k = serie.length-1; k >= 0; k--) { if (serie[k].fecha <= limite) { base = serie[k]; break; } }
    if (!base) base = serie[0];
    return {desde:base.fecha, valor:ultimo.tendencia - base.tendencia, dias:diasEntre(base.fecha, ultimo.fecha)};
  }
};

/* ---------- Motor de comportamiento: agenda ---------- */
var TIPOS = {
  desayuno:    {n:'Desayuno',     q:'¿Ya desayunaste?',                hecho:'Ya desayuné',    curso:'Voy a desayunar',    no:'Hoy no desayuno', fin:'Terminé de desayunar'},
  almuerzo:    {n:'Almuerzo',     q:'¿Ya almorzaste?',                 hecho:'Ya almorcé',     curso:'Voy a almorzar',     no:'Hoy no almuerzo', fin:'Terminé de almorzar'},
  cena:        {n:'Cena',         q:'¿Ya cenaste?',                    hecho:'Ya cené',        curso:'Voy a cenar',        no:'Hoy no ceno',     fin:'Terminé de cenar'},
  merienda:    {n:'Merienda',     q:'¿Tomaste tu merienda?',           hecho:'Ya la tomé',     curso:'Voy a tomarla',      no:'Hoy no',          fin:'Ya la terminé'},
  hidratacion: {n:'Vaso de agua', q:'¿Tomaste un vaso de agua?',       hecho:'Sí, ya lo tomé', curso:'Voy por él',         no:'Ahora no',        fin:'Listo'},
  caminata:    {n:'Caminata',     q:'¿Saliste a caminar?',             hecho:'Ya caminé',      curso:'Voy a salir',        no:'Hoy no camino',   fin:'Terminé la caminata'},
  ejercicio:   {n:'Ejercicio',    q:'¿Hiciste tu rutina de ejercicio?', hecho:'Ya entrené',    curso:'Voy a empezar',      no:'Hoy no entreno',  fin:'Terminé la rutina'},
  descanso:    {n:'Ir a dormir',  q:'¿Ya te vas a descansar?',         hecho:'Ya me acosté',   curso:'Me estoy alistando', no:'Hoy no',          fin:'Ya me acosté'},
  personal:    {n:'Actividad',    q:null,                              hecho:'Ya lo hice',     curso:'Lo empiezo ahora',   no:'Hoy no',          fin:'Terminé'}
};
var FINALES = new Set(['completada','no_realizada','no_confirmada']);
var TRANS = {
  programada: ['en_curso','completada','pospuesta','no_realizada'],
  pendiente:  ['en_curso','completada','pospuesta','no_realizada'],
  pospuesta:  ['en_curso','completada','pospuesta','no_realizada'],
  en_curso:   ['completada','no_realizada']
};

var Agenda = {
  aplicaHoy: function(pl, fecha){ var dias = pl.dias || TODOS_LOS_DIAS; return dias.indexOf(fechaDeKey(fecha).getDay()) !== -1; },
  nueva: function(pl, fecha){
    return {id:uid(), plantillaId:pl.id, tipo:pl.tipo, nombre:pl.nombre, fecha:fecha,
            horaProgramada:pl.hora, horaActual:pl.hora, estado:'programada',
            horaReal:null, inicio:null, pospuestas:0, avisos:0, ultimoAviso:null};
  },
  /* desde (minutos): lo anterior no se crea; se usa el día en que se empieza. */
  generar: function(plantillas, fecha, desde){
    var self = this;
    return plantillas
      .filter(function(pl){ return self.aplicaHoy(pl, fecha) && (desde == null || ordenMin(pl.hora) >= desde); })
      .map(function(pl){ return self.nueva(pl, fecha); });
  },
  /* Al llegar su hora una actividad pasa a «por confirmar». Nunca a «hecha». */
  vencer: function(items, ahora){
    var cambios = [];
    items.forEach(function(i){
      if ((i.estado === 'programada' || i.estado === 'pospuesta') && ordenMin(i.horaActual) <= ahora) {
        cambios.push({i:i, de:i.estado}); i.estado = 'pendiente';
      }
    });
    return cambios;
  },
  /* Al terminar el día, lo que nadie confirmó queda «sin confirmar». */
  cerrarDia: function(items){
    var cambios = [];
    items.forEach(function(i){ if (!FINALES.has(i.estado)) { cambios.push({i:i, de:i.estado}); i.estado = 'no_confirmada'; } });
    return cambios;
  },
  puede: function(de, a){ return (TRANS[de] || []).indexOf(a) !== -1; },
  aplicar: function(i, a, opciones, ahora){
    opciones = opciones || {};
    if (!this.puede(i.estado, a)) return false;
    if (a === 'completada') {
      var h = opciones.hora || desdeOrden(ahora);
      if (ordenMin(h) > ahora) return false;
      i.horaReal = h;
    }
    if (a === 'en_curso') i.inicio = desdeOrden(ahora);
    if (a === 'pospuesta') {
      var base = Math.max(ahora, ordenMin(i.horaActual));
      i.horaActual = desdeOrden(Math.min(1439, base + opciones.min));
      i.pospuestas += 1; i.avisos = 0; i.ultimoAviso = null;
    }
    i.estado = a;
    return true;
  },
  sincronizar: function(items, plantillas, fecha, desde){
    var self = this;
    var vigentes = plantillas.filter(function(pl){ return self.aplicaHoy(pl, fecha); });
    var ids = new Set(vigentes.map(function(p){ return p.id; }));
    var porPl = new Map(items.map(function(i){ return [i.plantillaId, i]; }));
    var out = items.filter(function(i){ return ids.has(i.plantillaId) || i.estado !== 'programada'; });
    vigentes.forEach(function(pl){
      var i = porPl.get(pl.id);
      if (i) {
        if (i.estado === 'programada') { i.tipo = pl.tipo; i.nombre = pl.nombre; i.horaProgramada = pl.hora; i.horaActual = pl.hora; }
      } else if (desde == null || ordenMin(pl.hora) >= desde) {
        out.push(self.nueva(pl, fecha));
      }
    });
    return out;
  },
  ordenar: function(items){ return items.slice().sort(function(a,b){ return ordenMin(a.horaActual) - ordenMin(b.horaActual); }); }
};

/* ---------- Recordatorios ----------
   Primer aviso al llegar la hora; luego se repite cada `intervalo`
   minutos hasta `reavisos` veces, y nunca más de `maxDia` en el día. */
var Recordatorios = {
  PREDETERMINADO: {notificaciones:false, intervalo:30, reavisos:1, maxDia:12},
  debeAvisar: function(i, ahora, prefs, avisosHoy){
    if (i.estado !== 'pendiente') return false;
    if (avisosHoy >= prefs.maxDia) return false;
    if ((i.avisos || 0) >= 1 + prefs.reavisos) return false;
    if (!i.ultimoAviso) return true;
    return ahora - ordenMin(i.ultimoAviso) >= prefs.intervalo;
  },
  marcar: function(i, ahora){ i.avisos = (i.avisos || 0) + 1; i.ultimoAviso = desdeOrden(ahora); }
};

/* ---------- Aprendizaje de comportamiento ----------
   Reglas y estadística simple sobre los días guardados. */
var Aprendizaje = {
  REGLAS: {ventanaDias:14, minMuestras:5, umbralMin:20, consistencia:0.7, ventanaDificultad:7, minDificultad:5, pausaDias:7},
  /* dias: [{fecha, items}] de días ANTERIORES a hoy. */
  sugerencias: function(dias, plantillas, descartadas, hoy){
    var R = this.REGLAS, out = [];
    descartadas = descartadas || {};
    var recientes = dias.filter(function(d){ var n = diasEntre(d.fecha, hoy); return n > 0 && n <= R.ventanaDias; });
    plantillas.forEach(function(pl){
      var d = descartadas[pl.id];
      if (d && diasEntre(d, hoy) < R.pausaDias) return;
      var ocurrencias = [];
      recientes.forEach(function(dia){ dia.items.forEach(function(i){ if (i.plantillaId === pl.id) ocurrencias.push({fecha:dia.fecha, i:i}); }); });
      ocurrencias.sort(function(a,b){ return a.fecha < b.fecha ? 1 : -1; });

      // 1. El horario real se aleja de forma consistente del programado
      var reales = ocurrencias.filter(function(o){ return o.i.estado === 'completada' && o.i.horaReal; })
                              .map(function(o){ return ordenMin(o.i.horaReal); });
      if (reales.length >= R.minMuestras) {
        var med = mediana(reales), prog = ordenMin(pl.hora), delta = med - prog;
        var mismoLado = reales.filter(function(m){ return Math.sign(m - prog) === Math.sign(delta) && Math.abs(m - prog) >= 10; }).length;
        if (Math.abs(delta) >= R.umbralMin && mismoLado/reales.length >= R.consistencia) {
          var nueva = desdeOrden(redondear5(med));
          if (nueva !== pl.hora) {
            out.push({tipo:'horario', plantillaId:pl.id, nombre:pl.nombre, actual:pl.hora, nueva:nueva, muestras:reales.length});
            return;
          }
        }
      }
      // 2. Una actividad que casi nunca se logra
      var ult = ocurrencias.slice(0, R.ventanaDificultad);
      if (ult.length >= R.ventanaDificultad) {
        var fallidas = ult.filter(function(o){ return o.i.estado === 'no_realizada' || o.i.estado === 'no_confirmada'; }).length;
        if (fallidas >= R.minDificultad) out.push({tipo:'dificultad', plantillaId:pl.id, nombre:pl.nombre, fallidas:fallidas, de:ult.length});
      }
    });
    return out;
  }
};

/* ---------- Cumplimiento (para Progreso) ---------- */
function resumenDia(items){
  var c = {total:items.length, hechas:0, noHechas:0, sinConfirmar:0};
  items.forEach(function(i){
    if (i.estado === 'completada') c.hechas++;
    else if (i.estado === 'no_realizada') c.noHechas++;
    else if (i.estado === 'no_confirmada') c.sinConfirmar++;
  });
  return c;
}

function plantillasDesde(d){
  var p = [];
  var add = function(tipo, hora, nombre){ p.push({id:uid(), tipo:tipo, nombre:nombre || TIPOS[tipo].n, hora:hora, dias:TODOS_LOS_DIAS.slice()}); };
  add('desayuno', d.horarios.desayuno);
  add('almuerzo', d.horarios.almuerzo);
  add('cena', d.horarios.cena);
  add('descanso', d.horarios.dormir);
  if (d.hidratacion) {
    add('hidratacion', deMin(aMin(d.horarios.desayuno) + 120));
    add('hidratacion', deMin(aMin(d.horarios.almuerzo) + 150));
  }
  if (d.merienda) add('merienda', d.meriendaHora);
  if (d.caminata) add('caminata', d.caminataHora, 'Caminata de '+d.caminataMin+' minutos');
  return p.sort(function(a,b){ return ordenMin(a.hora) - ordenMin(b.hora); });
}

var fmtDur = function(ms){ var m = Math.max(0, Math.round(ms/60000)); var h = Math.floor(m/60); m = m % 60; return h ? h+' h'+(m ? ' '+pad(m)+' min' : '') : m+' min'; };
var hhmmDeMs = function(ms){ var d = new Date(ms); return pad(d.getHours())+':'+pad(d.getMinutes()); };

/* ---------- Ayuno intermitente (alimentación con horario restringido) ----------
   El ayuno no cambia la meta de calorías: reduce las horas en que se come,
   lo que para muchas personas facilita cumplirla. */
var NIVELES_AYUNO = {
  '12:12': {h:12, t:'12:12', d:'12 horas de ayuno, casi todas mientras duermes. El punto de partida recomendado.'},
  '14:10': {h:14, t:'14:10', d:'14 horas de ayuno y una ventana de 10 horas para comer.'},
  '16:8':  {h:16, t:'16:8',  d:'16 horas de ayuno y una ventana de 8 horas. Solo si los niveles anteriores te resultaron cómodos.'}
};
var ORDEN_AYUNO = ['12:12','14:10','16:8'];
var COMIDAS = ['desayuno','almuerzo','merienda','cena'];
var HORA_MS = 3600000;

var Ayuno = {
  REGLAS: {toleranciaMin:15, cierreHoras:24, evaluarDias:7, minSesiones:5, minCompletosSubir:5, maxRotosBajar:3,
           hambreAltaBajar:3, hambreAltaMaxSubir:1, finMin:'13:00', finMax:'23:00', separacionComidas:120, margenCierre:30},
  /* Situaciones en las que VITALIA no propone ayuno sin acompañamiento profesional. */
  CONDICIONES: [
    {k:'diabetes',     t:'Tengo diabetes y uso insulina u otro medicamento para bajar el azúcar'},
    {k:'hipoglucemia', t:'He tenido bajones de azúcar, desmayos o mareos frecuentes'},
    {k:'medicamento',  t:'Tomo un medicamento que debo tomar con comida a horas fijas'},
    {k:'organos',      t:'Tuve una cirugía bariátrica o tengo enfermedad renal o hepática'},
    {k:'mayor',        t:'Tengo 70 años o más y he perdido peso o fuerza sin buscarlo'}
  ],
  SEGURIDAD: 'Si sientes mareo, temblor, sudor frío o debilidad fuerte, come algo de inmediato: tu bienestar va primero.',

  elegible: function(p){
    var m = [], s = p.seguridad || {};
    ['embarazo','lactancia','tca','medica'].forEach(function(k){ if (s[k]) m.push(k); });
    if (Nutricion.imc(p.peso, p.estatura) < 18.5) m.push('imc');
    if (p.edad < 18) m.push('edad');
    return {ok:m.length === 0, motivos:m};
  },
  ventana: function(cfg){ var h = NIVELES_AYUNO[cfg.nivel].h; return {inicio:deMin(aMin(cfg.fin) - (24 - h)*60), fin:cfg.fin}; },
  finValido: function(fin){ return /^\d{2}:\d{2}$/.test(fin || '') && aMin(fin) >= aMin(this.REGLAS.finMin) && aMin(fin) <= aMin(this.REGLAS.finMax); },

  /* Acomoda las comidas dentro de la ventana. Lo que queda antes se mueve a la
     apertura; lo que queda tarde, a media hora antes del cierre. Si una comida
     movida queda a menos de 2 horas de otra, se propone quitarla. */
  ajustarComidas: function(plantillas, cfg){
    var R = this.REGLAS, v = this.ventana(cfg), I = ordenMin(v.inicio), F = ordenMin(v.fin) - R.margenCierre;
    var copia = plantillas.map(function(p){ return Object.assign({}, p); });
    var comidas = copia.filter(function(p){ return COMIDAS.indexOf(p.tipo) !== -1; });
    comidas.forEach(function(p){
      var h = ordenMin(p.hora), n = h < I ? I : (h > F ? F : h);
      p._movida = n !== h; p._de = p.hora; p.hora = desdeOrden(n);
    });
    comidas.sort(function(a,b){ return ordenMin(a.hora) - ordenMin(b.hora); });
    var quitar = new Set(), kept = [];
    var comparten = function(a, b){ return (a.dias || TODOS_LOS_DIAS).some(function(d){ return (b.dias || TODOS_LOS_DIAS).indexOf(d) !== -1; }); };
    comidas.forEach(function(c){
      var last = kept[kept.length-1];
      if (last && comparten(last, c) && ordenMin(c.hora) - ordenMin(last.hora) < R.separacionComidas && (last._movida || c._movida)) {
        if (last._movida) { quitar.add(last.id); kept[kept.length-1] = c; } else quitar.add(c.id);
      } else kept.push(c);
    });
    var cambios = [];
    comidas.forEach(function(c){
      if (quitar.has(c.id)) cambios.push({id:c.id, nombre:c.nombre, accion:'quitar', de:c._de});
      else if (c._movida) cambios.push({id:c.id, nombre:c.nombre, accion:'mover', de:c._de, a:c.hora});
    });
    var nuevas = copia.filter(function(p){ return !quitar.has(p.id); })
      .map(function(p){ delete p._movida; delete p._de; return p; })
      .sort(function(a,b){ return ordenMin(a.hora) - ordenMin(b.hora); });
    return {plantillas:nuevas, cambios:cambios, ventana:v};
  },

  /* Sesiones: el ayuno empieza y termina solo cuando la persona lo confirma. */
  nueva: function(cfg, fecha, inicioMs){
    return {id:uid(), fecha:fecha, nivel:cfg.nivel, objetivoH:NIVELES_AYUNO[cfg.nivel].h, inicio:inicioMs, fin:null, estado:'en_curso', avisoListo:false};
  },
  omitida: function(cfg, fecha){ return {id:uid(), fecha:fecha, nivel:cfg.nivel, objetivoH:NIVELES_AYUNO[cfg.nivel].h, inicio:null, fin:null, estado:'omitido'}; },
  enCurso: function(ses){ for (var k = ses.length-1; k >= 0; k--) if (ses[k].estado === 'en_curso') return ses[k]; return null; },
  cerrar: function(s, finMs){
    if (!s || s.estado !== 'en_curso' || finMs < s.inicio) return false;
    s.fin = finMs;
    s.estado = (finMs - s.inicio) >= s.objetivoH*HORA_MS - this.REGLAS.toleranciaMin*60000 ? 'completado' : 'roto';
    return true;
  },
  /* Un ayuno que nadie cerró en 24 horas queda «sin confirmar», no «completo». */
  vencer: function(ses, ahoraMs){
    var R = this.REGLAS, c = [];
    ses.forEach(function(s){ if (s.estado === 'en_curso' && ahoraMs - s.inicio > R.cierreHoras*HORA_MS) { s.estado = 'no_confirmado'; c.push(s); } });
    return c;
  },
  progreso: function(s, ahoraMs){
    var obj = s.objetivoH*HORA_MS, t = Math.max(0, ahoraMs - s.inicio);
    return {transcurrido:t, restante:Math.max(0, obj - t), pct:Math.min(1, t/obj), finPrevisto:s.inicio + obj};
  },
  estado: function(cfg, ses, ahoraMs, fecha, ahoraM){
    if (!cfg || !cfg.activo) return {modo:'inactivo'};
    var s = this.enCurso(ses);
    if (s) { var p = this.progreso(s, ahoraMs); return {modo:p.pct >= 1 ? 'listo' : 'en_curso', sesion:s, prog:p}; }
    var v = this.ventana(cfg);
    var deHoy = ses.filter(function(x){ return x.fecha === fecha; }).pop() || null;
    var anterior = ses.filter(function(x){ return x.estado === 'completado' || x.estado === 'roto'; }).pop() || null;
    if (!deHoy && ahoraM >= ordenMin(v.fin)) return {modo:'iniciar', ventana:v};
    return {modo:'ventana', ventana:v, deHoy:deHoy, anterior:anterior};
  },
  guia: function(e){
    if (e.modo === 'iniciar') return 'Desde tu última comida, solo agua, café o té sin azúcar.';
    if (e.modo === 'listo') return 'Ya puedes comer. Rompe el ayuno con proteína (huevos, pollo, pescado, queso campesino, kumis o yogur natural) y verduras, y come despacio.';
    if (e.modo === 'en_curso') {
      if (e.prog.transcurrido < 2*HORA_MS) return 'Agua, café o té sin azúcar están permitidos. Nada con calorías hasta que abra tu ventana.';
      if (e.prog.restante <= 2*HORA_MS) return 'Ya casi. Decide desde ahora tu primera comida: proteína y verduras primero.';
      return 'Si aparece el hambre, suele pasar en 15 a 20 minutos. Un vaso de agua ayuda.';
    }
    return null;
  },
  /* Progresión: sube un nivel si los ayunos se completan sin hambre alta;
     baja si se rompen a menudo o el diario muestra mucha hambre. */
  evaluarNivel: function(ses, diarios, cfg, hoy){
    var R = this.REGLAS;
    var enVentana = function(f){ var n = diasEntre(f, hoy); return n > 0 && n <= R.evaluarDias; };
    var rec = ses.filter(function(s){ return s.nivel === cfg.nivel && (s.estado === 'completado' || s.estado === 'roto') && enVentana(s.fecha); });
    if (rec.length < R.minSesiones) return null;
    var comp = rec.filter(function(s){ return s.estado === 'completado'; }).length, rotos = rec.length - comp;
    var hambre = (diarios || []).filter(function(d){ return enVentana(d.fecha) && d.d && d.d.hambre === 'Mucha'; }).length;
    var idx = ORDEN_AYUNO.indexOf(cfg.nivel);
    if (rotos >= R.maxRotosBajar || hambre >= R.hambreAltaBajar) {
      if (idx > 0) return {tipo:'ayuno-bajar', de:cfg.nivel, a:ORDEN_AYUNO[idx-1], rotos:rotos, hambre:hambre, total:rec.length};
      return {tipo:'ayuno-pausa', rotos:rotos, hambre:hambre, total:rec.length};
    }
    if (comp >= R.minCompletosSubir && hambre <= R.hambreAltaMaxSubir && idx < ORDEN_AYUNO.length-1)
      return {tipo:'ayuno-subir', de:cfg.nivel, a:ORDEN_AYUNO[idx+1], completos:comp, total:rec.length};
    return null;
  }
};

/* ---------- Guía: qué hacer en cada momento ---------- */
var Guia = {
  /* Reparto de las calorías del día entre comidas (el almuerzo pesa un poco más, como es costumbre en Colombia). */
  PESOS: {desayuno:1, almuerzo:1.2, cena:1, merienda:0.5},
  /* Sin registros: reparte la meta del día. Con registros: reparte lo que falta
     entre las comidas que aún no se han hecho. */
  metaComida: function(item, items, plan, consumido){
    var P = this.PESOS;
    if (!plan || plan.modo === 'supervisado' || !P[item.tipo]) return null;
    if (consumido && consumido.kcal > 0) {
      var pend = items.filter(function(i){ return P[i.tipo] && i.estado !== 'completada' && i.estado !== 'no_realizada'; });
      if (pend.indexOf(item) === -1) pend.push(item);
      var tw = pend.reduce(function(s, i){ return s + P[i.tipo]; }, 0), fr = P[item.tipo]/tw;
      return {kcal:Math.round(Math.max(0, plan.objetivo - consumido.kcal)*fr/10)*10, proteina:Math.round(Math.max(0, plan.proteina - consumido.p)*fr/5)*5};
    }
    var comidas = items.filter(function(i){ return P[i.tipo] && i.estado !== 'no_realizada'; });
    var total = comidas.reduce(function(s, i){ return s + P[i.tipo]; }, 0) || P[item.tipo];
    var f = P[item.tipo]/total;
    return {kcal:Math.round(plan.objetivo*f/10)*10, proteina:Math.round(plan.proteina*f/5)*5};
  },
  CONSEJOS: {
    desayuno:    'Incluye proteína, como huevos, queso campesino o kumis natural, y acompáñala con fruta o una arepa pequeña.',
    almuerzo:    'Arma el plato así: la mitad verduras, un cuarto proteína y un cuarto arroz, papa, yuca, plátano o arepa.',
    cena:        'El mismo plato que al almuerzo, un poco más pequeño: la mitad verduras, un cuarto proteína y un cuarto de acompañante.',
    merienda:    'Algo con proteína: yogur o kumis natural, queso con una fruta o un huevo cocido.',
    hidratacion: 'Un vaso grande, unos 250 ml.',
    caminata:    'A un paso en el que puedas hablar pero no cantar.',
    ejercicio:   'Calienta 5 minutos suave antes de empezar y estira al terminar.',
    descanso:    'Deja las pantallas media hora antes: dormir bien ayuda a controlar el hambre del día siguiente.'
  },
  consejo: function(item, rompeAyuno){
    if (rompeAyuno && this.PESOS[item.tipo]) return 'Es tu primera comida después del ayuno: empieza por la proteína, sigue con las verduras y come despacio.';
    return this.CONSEJOS[item.tipo] || null;
  },
  instruccion: function(item, items, plan, rompeAyuno, consumido){
    var m = this.metaComida(item, items, plan, consumido), c = this.consejo(item, rompeAyuno);
    var partes = [];
    if (m) partes.push('Apunta a unas '+fmtNum(m.kcal)+' kcal con unos '+m.proteina+' g de proteína.');
    if (c) partes.push(c);
    return partes.join(' ') || null;
  }
};

/* ---------- Programador de avisos (app Android) ----------
   El teléfono no ejecuta la app cuando está cerrada, así que VITALIA deja
   programados por adelantado los avisos de hoy y de los próximos días.
   Cada vez que algo cambia, se recalculan todos. */
var preguntaDe = function(i){ var t = TIPOS[i.tipo] || TIPOS.personal; return t.q || ('¿Hiciste esto: '+i.nombre.toLowerCase()+'?'); };
var msDe = function(fecha, hhmm){
  var f = fecha.split('-').map(Number), h = hhmm.split(':').map(Number);
  var extra = aMin(hhmm) < CORTE_DIA ? 1 : 0;
  return new Date(f[0], f[1]-1, f[2] + extra, h[0], h[1], 0, 0).getTime();
};

var Programador = {
  REGLAS: {diasAdelante:2, maximo:64, margenMs:30000},
  planificar: function(o){
    // o: {fecha, items, plantillas, ahoraMs, prefs, ayuno, ayunos}
    var R = this.REGLAS, out = [], prefs = o.prefs;
    var actividad = function(base, fecha, hhmm, k){
      var at = msDe(fecha, hhmm) + k*prefs.intervalo*60000;
      return {at:at, tipo:'actividad', tipoAct:base.tipo, fecha:fecha, plantillaId:base.plantillaId || base.id, instId:base.instId || null,
        titulo:preguntaDe(base), cuerpo:k === 0 ? base.nombre+', programado para las '+fmtHora(hhmm) : 'Sigue pendiente: '+base.nombre.toLowerCase()+' ('+fmtHora(hhmm)+')'};
    };
    var porDia = {};
    var agregar = function(n){ if (n.at > o.ahoraMs + R.margenMs) { (porDia[n.fecha] = porDia[n.fecha] || []).push(n); } };
    // Hoy: lo que falta por llegar y lo que sigue pendiente de respuesta
    o.items.forEach(function(i){
      if (FINALES.has(i.estado) || i.estado === 'en_curso') return;
      var base = {tipo:i.tipo, nombre:i.nombre, plantillaId:i.plantillaId, instId:i.id};
      for (var k = 0; k <= prefs.reavisos; k++) agregar(actividad(base, o.fecha, i.horaActual, k));
    });
    // Próximos días, según las plantillas
    for (var d = 1; d <= R.diasAdelante; d++) {
      var f = sumarDias(o.fecha, d);
      o.plantillas.forEach(function(pl){
        if (!Agenda.aplicaHoy(pl, f)) return;
        for (var k = 0; k <= prefs.reavisos; k++) agregar(actividad({tipo:pl.tipo, nombre:pl.nombre, plantillaId:pl.id}, f, pl.hora, k));
      });
    }
    Object.keys(porDia).forEach(function(f){
      porDia[f].sort(function(a,b){ return a.at - b.at; }).slice(0, prefs.maxDia).forEach(function(n){ out.push(n); });
    });
    // Ayuno: inicio al cerrar la ventana y aviso de ventana abierta
    if (o.ayuno && o.ayuno.activo) {
      var ses = o.ayunos || [], enCurso = Ayuno.enCurso(ses), v = Ayuno.ventana(o.ayuno);
      if (enCurso && !enCurso.avisoListo) {
        var finP = enCurso.inicio + enCurso.objetivoH*HORA_MS;
        if (finP > o.ahoraMs + R.margenMs) out.push({at:finP, tipo:'ayuno', titulo:'Tu ventana de comida está abierta',
          cuerpo:'Completaste '+enCurso.objetivoH+' horas de ayuno. Rompe el ayuno con proteína y verduras.', fecha:hoyKey(new Date(finP))});
      }
      for (var d2 = 0; d2 <= R.diasAdelante; d2++) {
        var f2 = sumarDias(o.fecha, d2);
        if (d2 === 0 && (enCurso || ses.some(function(s){ return s.fecha === f2; }))) continue;
        var at2 = msDe(f2, v.fin);
        if (at2 > o.ahoraMs + R.margenMs) out.push({at:at2, tipo:'ayuno', titulo:'¿Terminaste tu última comida?',
          cuerpo:'Tu ventana de comida cierra ahora. Confirma en VITALIA el inicio de tu ayuno '+o.ayuno.nivel+'.', fecha:f2});
      }
    }
    return out.sort(function(a,b){ return a.at - b.at; }).slice(0, R.maximo);
  }
};


/* ---------- Metas de peso por etapas ----------
   Una primera meta del 5 al 10 % del peso es más alcanzable y ya trae beneficios
   para la salud. Al lograrla se propone mantener unas semanas o fijar la siguiente. */
var Metas = {
  PCTS: [5, 7, 10],
  MANTENER_DIAS: 28,
  opciones: function(peso, pesoObjetivo, estatura){
    var min = Math.ceil(Nutricion.pesoParaImc(18.5, estatura)*2)/2, out = [], vistos = {};
    this.PCTS.forEach(function(pct){
      var v = Math.round(peso*(1 - pct/100)*2)/2;
      v = Math.max(v, Math.ceil(pesoObjetivo*2)/2, min);
      if (v < peso && !vistos[v]) { vistos[v] = 1; out.push({pct:Math.round((1 - v/peso)*1000)/10, peso:v}); }
    });
    return out;
  },
  nueva: function(pesoInicio, pesoMeta, fecha){ return {peso:pesoMeta, inicio:pesoInicio, desde:fecha, estado:'activa'}; },
  progreso: function(meta, pesoActual){
    var total = meta.inicio - meta.peso; if (total <= 0) return 1;
    return Math.max(0, Math.min(1, (meta.inicio - pesoActual)/total));
  }
};

/* ---------- Comer: registro de comidas, método de la mano y «¿Qué como ahora?» ---------- */
var fraccion = function(n){
  var e = Math.floor(n + 1e-9), r = Math.round((n - e)*4)/4, f = {0.25:'¼', 0.5:'½', 0.75:'¾'}[r] || '';
  if (r === 1) { e += 1; f = ''; }
  return (e ? String(e) : '') + f || '0';
};
var Comer = {
  EXCLUSIONES: {vegetariano:['carne','cerdo','pescado'], sin_cerdo:['cerdo'], sin_pescado:['pescado'], sin_lacteos:['lacteo'], sin_huevo:['huevo']},
  NOMBRES_EXCLUSION: {vegetariano:'Soy vegetariana o vegetariano', sin_cerdo:'No como cerdo', sin_pescado:'No como pescado ni mariscos', sin_lacteos:'No tomo lácteos', sin_huevo:'No como huevo'},
  excluidas: function(pref){
    var self = this, s = new Set();
    (pref || []).forEach(function(k){ (self.EXCLUSIONES[k] || []).forEach(function(t){ s.add(t); }); });
    return s;
  },
  permitido: function(id, excl){ var a = ALIMENTOS[id]; return !!a && !(a.t || []).some(function(t){ return excl.has(t); }); },
  porcion: function(id, n){
    var a = ALIMENTOS[id]; if (!a) return '';
    return fraccion(n)+' '+(n > 1 ? a.up : a.u)+(a.de ? ' de '+a.n : '');
  },
  totales: function(items){
    var t = {kcal:0, p:0, c:0, g:0, v:0};
    (items || []).forEach(function(x){
      var a = ALIMENTOS[x.a]; if (!a) return;
      t.kcal += a.k*x.n; t.p += a.p*x.n; t.c += a.c*x.n; t.g += a.gr*x.n; t.v += (a.v || 0)*x.n;
    });
    return t;
  },
  /* Método de la mano: palma de proteína, puño de carbohidratos, mano abierta de verduras y pulgar de grasa. */
  MANO: {kcal:{proteina:110, carbo:110, verdura:25, grasa:100}, gramos:{proteina:22, carbo:25, grasa:9}},
  aMano: function(t){
    var G = this.MANO.gramos;
    return {proteina:t.p/G.proteina, carbo:Math.max(0, t.c - t.v*5)/G.carbo, verdura:t.v, grasa:t.g/G.grasa};
  },
  deMano: function(m){
    var K = this.MANO.kcal, G = this.MANO.gramos;
    return {kcal:m.proteina*K.proteina + m.carbo*K.carbo + m.verdura*K.verdura + m.grasa*K.grasa,
            p:m.proteina*G.proteina, c:m.carbo*G.carbo + m.verdura*5, g:m.grasa*G.grasa, v:m.verdura};
  },
  manoPorComida: function(sexo){ var b = sexo === 'h' ? 2 : 1; return {proteina:b, carbo:b, verdura:b, grasa:b}; },
  manoDelDia: function(perfil, nComidas, modo){
    var b = this.manoPorComida(perfil.sexo), t = {};
    Object.keys(b).forEach(function(k){ t[k] = b[k]*nComidas; });
    if (modo === 'bajar') t.carbo = Math.max(nComidas*0.5, t.carbo - (perfil.sexo === 'h' ? 2 : 1));
    return t;
  },
  totalRegistro: function(r){ return r.modo === 'mano' ? this.deMano(r.mano) : this.totales(r.items); },
  delDia: function(registros){
    var self = this, t = {kcal:0, p:0, c:0, g:0, v:0};
    (registros || []).forEach(function(r){ var x = self.totalRegistro(r); Object.keys(t).forEach(function(k){ t[k] += x[k]; }); });
    return t;
  },
  /* Tres propuestas que se acercan a lo que falta para esta comida. Ajusta la cantidad
     del acompañante (arroz, arepa, papa…) para acercarse a las calorías. */
  sugerir: function(o){
    // o: {momento, meta:{kcal, proteina}, excluir:Set, recientes:[ids]}
    var self = this, recientes = o.recientes || [];
    if (o.meta.kcal < 150) return {ligero:true, opciones:[]};
    var factores = [0.5, 0.75, 1, 1.25, 1.5, 2];
    var cand = PROPUESTAS.filter(function(pr){
      return pr.m.indexOf(o.momento) !== -1 && pr.comp.every(function(c){ return self.permitido(c[0], o.excluir || new Set()); });
    }).map(function(pr){
      var mejor = null;
      factores.forEach(function(f){
        var items = pr.comp.map(function(c){ return {a:c[0], n:c[2] ? Math.max(0.25, Math.round(c[1]*f*4)/4) : c[1]}; });
        var t = self.totales(items), err = Math.abs(t.kcal - o.meta.kcal)/o.meta.kcal;
        if (!mejor || err < mejor.err) mejor = {err:err, items:items, t:t};
      });
      var faltaProt = Math.max(0, o.meta.proteina*0.8 - mejor.t.p)/Math.max(1, o.meta.proteina);
      var score = Math.max(0, mejor.err - 0.1) + faltaProt*1.5 + (recientes.indexOf(pr.id) !== -1 ? 0.5 : 0) + (pr.costo === 'bajo' ? 0 : 0.05);
      return {id:pr.id, n:pr.n, costo:pr.costo, items:mejor.items, t:mejor.t, score:score};
    });
    cand.sort(function(a, b){ return a.score - b.score; });
    return {ligero:false, opciones:cand.slice(0, 3)};
  },
  buscar: function(texto, excl){
    var q = (texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    var self = this;
    return Object.keys(ALIMENTOS).filter(function(id){
      if (!self.permitido(id, excl || new Set())) return false;
      if (!q) return true;
      var n = ALIMENTOS[id].n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return n.indexOf(q) !== -1;
    }).slice(0, 40);
  }
};
